import { basename, join } from "node:path";
import { unlink } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import sharp from "sharp";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../src/index.js";
import { pool } from "../src/config/db.js";
import { uploadsDirectory } from "../src/routes/upload.js";

const users: number[] = [];
const files: string[] = [];
let customerToken: string;
let adminToken: string;
let photo: Buffer;

describe("avatares de perfil", () => {
  beforeAll(async () => {
    process.env.JWT_SECRET ??= randomBytes(32).toString("hex");
    for (const role of ["cliente", "admin"] as const) {
      const result = await pool.query<{ id: number }>(
        "INSERT INTO usuarios (nombre, rol) VALUES ('Avatar de prueba', $1) RETURNING id", [role]);
      const id = result.rows[0].id;
      users.push(id);
      const token = jwt.sign({ rol: role }, process.env.JWT_SECRET, { subject: String(id) });
      if (role === "cliente") customerToken = token;
      else adminToken = token;
    }
    photo = await sharp({ create: { width: 640, height: 800, channels: 3, background: "#c9a96e" } }).png().toBuffer();
  });

  afterAll(async () => {
    if (users.length) await pool.query("DELETE FROM usuarios WHERE id = ANY($1::int[])", [users]);
    for (const file of files) {
      await unlink(join(uploadsDirectory, basename(file))).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") throw error;
      });
    }
    await pool.end();
  });

  it("rechaza falta de sesión, contenido no decodificable y archivos grandes", async () => {
    const path = "/api/upload/avatar";
    expect((await request(app).post(path).attach("avatar", photo, "avatar.png")).status).toBe(401);
    const upload = (bytes: Buffer) => request(app).post(path).set("Authorization", `Bearer ${customerToken}`).attach("avatar", bytes, "avatar.png");
    expect((await upload(Buffer.from("Soy texto, no un PNG"))).status).toBe(415);
    expect((await upload(Buffer.alloc(4 * 1024 * 1024 + 1))).status).toBe(413);
  });

  it("guarda fotos independientes, sirve WebP y limpia el avatar anterior", async () => {
    async function upload(token: string) {
      const result = await request(app).post("/api/upload/avatar").set("Authorization", `Bearer ${token}`).attach("avatar", photo, "perfil.png");
      expect(result.status).toBe(201);
      const url = result.body.avatar_url as string;
      expect(url).toMatch(/^\/uploads\/avatar-[0-9a-f-]{36}\.webp$/);
      files.push(url);
      return url;
    }
    const first = await upload(customerToken);
    const staff = await upload(adminToken);
    const second = await upload(customerToken);
    expect(second).not.toBe(first);
    const client = await request(app).get("/api/me/profile").set("Authorization", `Bearer ${customerToken}`);
    const admin = await request(app).get("/api/admin/profile").set("Authorization", `Bearer ${adminToken}`);
    expect(client.body.profile.avatar_url).toBe(second);
    expect(admin.body.user.avatar_url).toBe(staff);
    expect((await request(app).get(first)).status).toBe(404);
    const file = await request(app).get(second);
    expect(file.status).toBe(200);
    expect(file.headers["content-type"]).toBe("image/webp");
    expect(file.headers["x-content-type-options"]).toBe("nosniff");
    expect((await sharp(file.body).metadata())).toMatchObject({ width: 512, height: 512 });
  });
});
