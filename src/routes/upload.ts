import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import sharp from "sharp";
import { pool } from "../config/db.js";
import { requireAuth } from "../middleware/auth.js";

export const uploadsDirectory = resolve(import.meta.dirname, "../../public/uploads");
export const uploadRouter = Router();
const uploadAvatar = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024, files: 1, fields: 0, parts: 2 },
}).single("avatar");
const imageFormats = new Set(["jpeg", "png", "webp"]);

async function removeAvatar(url: string) {
  // Solo se eliminan archivos creados por esta ruta, dentro de uploads.
  if (!/^\/uploads\/avatar-[0-9a-f-]{36}\.webp$/.test(url)) return;
  await unlink(join(uploadsDirectory, basename(url))).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") console.error("No se pudo limpiar un avatar antiguo.", { code: error.code });
  });
}

uploadRouter.post("/avatar", requireAuth, (req: Request, res: Response, next: NextFunction) => {
  uploadAvatar(req, res, error => {
    if (!error) { next(); return; }
    if (error instanceof multer.MulterError) {
      const tooLarge = error.code === "LIMIT_FILE_SIZE";
      res.status(tooLarge ? 413 : 400).json({ error: tooLarge ? "La foto no puede superar los 4 MB." : "Envía una sola imagen en el campo avatar." });
      return;
    }
    res.status(400).json({ error: "No se pudo leer el archivo enviado." });
  });
}, async (req: Request, res: Response, next: NextFunction) => {
  if (!req.file) { res.status(400).json({ error: "Selecciona una imagen." }); return; }
  let encoded: Buffer;
  try {
    // Se comprueba el formato decodificado y se crea una imagen nueva sin metadatos.
    const image = sharp(req.file.buffer, { limitInputPixels: 24_000_000, failOn: "warning" });
    const metadata = await image.metadata();
    if (!metadata.format || !imageFormats.has(metadata.format)) {
      res.status(415).json({ error: "Solo se aceptan imágenes JPG, PNG o WebP." }); return;
    }
    encoded = await image.rotate().resize(512, 512, { fit: "cover", withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
  } catch {
    res.status(415).json({ error: "La imagen está dañada, tiene demasiados píxeles o usa un formato incompatible." }); return;
  }

  const user = req.user!;
  const file = `avatar-${randomUUID()}.webp`;
  const avatarUrl = `/uploads/${file}`;
  const connection = await pool.connect();
  let written = false;
  let commitStarted = false;
  try {
    await connection.query("BEGIN");
    const previous = await connection.query<{ avatar_url: string | null }>(
      "SELECT avatar_url FROM usuarios WHERE id = $1 AND activo AND rol = $2 FOR UPDATE", [user.id, user.rol]);
    if (!previous.rows[0]) { await connection.query("ROLLBACK"); res.status(401).json({ error: "Tu sesión terminó." }); return; }
    await mkdir(uploadsDirectory, { recursive: true });
    await writeFile(join(uploadsDirectory, file), encoded, { flag: "wx" });
    written = true;
    await connection.query("UPDATE usuarios SET avatar_url = $2 WHERE id = $1", [user.id, avatarUrl]);
    commitStarted = true;
    await connection.query("COMMIT");
    // Una carga concurrente lee la URL anterior bajo el mismo bloqueo de usuario.
    if (previous.rows[0].avatar_url) await removeAvatar(previous.rows[0].avatar_url);
    res.status(201).json({ avatar_url: avatarUrl });
  } catch (error) {
    await connection.query("ROLLBACK").catch(() => {});
    // Si la conexión se pierde durante el COMMIT, el archivo puede estar referenciado.
    if (written && !commitStarted) await removeAvatar(avatarUrl);
    next(error);
  } finally { connection.release(); }
});
