import { Router, type Request, type Response, type NextFunction } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { pool } from "../config/db.js";
import { requireAuth, type AuthUser, type Role } from "../middleware/auth.js";
import { requireRole } from "../middleware/rbac.js";

export const authRouter = Router();
const roles: Role[] = ["cliente", "profesional", "recepcion", "admin"];
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

authRouter.post("/register", (req: Request, res: Response, next: NextFunction) => {
  if (req.body?.rol && req.body.rol !== "cliente") return requireAuth(req, res, next);
  next();
}, (req: Request, res: Response, next: NextFunction) => {
  if (req.body?.rol && req.body.rol !== "cliente") return requireRole(["admin"])(req, res, next);
  next();
}, async (req: Request, res: Response, next: NextFunction) => {
  const { nombre, email, telefono, password, rol, consentimiento_datos } = req.body ?? {};
  const requestedRole: Role = rol ?? "cliente";
  const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const cleanPhone = typeof telefono === "string" ? telefono.trim() : null;
  if (typeof password !== "string" || password.length < 8 || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    res.status(400).json({ error: "La contraseña debe tener al menos 8 caracteres, una mayúscula y un número" }); return;
  }
  if (typeof nombre !== "string" || !nombre.trim() || nombre.trim().length > 120 ||
      cleanEmail.length > 160 || !emailPattern.test(cleanEmail) ||
      !roles.includes(requestedRole) ||
      (telefono !== undefined && telefono !== null && (!cleanPhone || !/^\+?[0-9 ()-]{7,30}$/.test(cleanPhone) || !/\d/.test(cleanPhone))) ||
      (requestedRole === "cliente" && consentimiento_datos !== true)) {
    res.status(400).json({ error: "Revisa tus datos y acepta la política de privacidad" }); return;
  }
  const secret = process.env.JWT_SECRET;
  if (!secret) { res.status(500).json({ error: "Autenticación no configurada" }); return; }
  const client = await pool.connect();
  let begun = false;
  let phase = "inicio";
  try {
    console.log("[auth/register] Solicitud validada; iniciando transacción");
    await client.query("BEGIN"); begun = true;
    phase = "bloqueos y duplicados";
    if (cleanPhone) await client.query("SELECT pg_advisory_xact_lock(74008, hashtext($1))", [cleanPhone]);
    await client.query("SELECT pg_advisory_xact_lock(74009, hashtext($1))", [cleanEmail]);
    const branch = await client.query("SELECT id FROM sucursales WHERE id = 1 AND activa");
    if (!branch.rows[0]) { console.warn("[auth/register] Sucursal principal no disponible"); await client.query("ROLLBACK"); begun = false; res.status(503).json({ error: "La sucursal principal no está disponible" }); return; }
    const duplicateEmail = await client.query("SELECT 1 FROM usuarios WHERE lower(email) = $1 LIMIT 1", [cleanEmail]);
    if (duplicateEmail.rows[0]) { console.log("[auth/register] Correo duplicado; rollback"); await client.query("ROLLBACK"); begun = false; res.status(409).json({ error: "Este correo ya está registrado" }); return; }
    if (cleanPhone) {
      const duplicatePhone = await client.query("SELECT 1 FROM usuarios WHERE telefono = $1 LIMIT 1", [cleanPhone]);
      if (duplicatePhone.rows[0]) { await client.query("ROLLBACK"); begun = false; res.status(409).json({ error: "El teléfono ya está registrado" }); return; }
    }
    phase = "hash de contraseña";
    const hash = await bcrypt.hash(password, 12);
    phase = "inserción de usuario";
    const result = await client.query<AuthUser>(`INSERT INTO usuarios (sucursal_id, nombre, telefono, email, password_hash, rol)
      VALUES (1, $1, $2, $3, $4, $5) RETURNING id, nombre, email, rol, activo`,
      [nombre.trim(), cleanPhone, cleanEmail, hash, requestedRole]);
    const user = result.rows[0]!;
    if (requestedRole === "cliente") {
      phase = "inserción de perfil del cliente";
      await client.query("INSERT INTO perfiles_cliente (usuario_id, consentimiento_datos) VALUES ($1, TRUE)", [user.id]);
    }
    phase = "firma de token";
    const token = jwt.sign({ rol: user.rol }, secret, { subject: String(user.id), expiresIn: "1h", algorithm: "HS256" });
    phase = "commit";
    await client.query("COMMIT"); begun = false;
    console.log("[auth/register] Registro y perfil confirmados");
    res.status(201).json({ user, token });
  } catch (error) {
    const failure = error as { name?: string; code?: string; constraint?: string; table?: string; message?: string };
    console.error("[auth/register] Fallo", { phase, name: failure?.name, code: failure?.code, constraint: failure?.constraint, table: failure?.table, message: failure?.message });
    if (begun) {
      try { await client.query("ROLLBACK"); console.log("[auth/register] Rollback completado"); }
      catch (rollbackError) { const rollback = rollbackError as { name?: string; code?: string }; console.error("[auth/register] Falló el rollback", { name: rollback?.name, code: rollback?.code }); }
    }
    if (failure?.code === "23505") {
      const duplicate = failure.constraint?.includes("email") ? "Este correo ya está registrado" : failure.constraint?.includes("telefono") ? "Este teléfono ya está registrado" : "Este correo o teléfono ya está registrado";
      res.status(409).json({ error: duplicate }); return;
    }
    next(error);
  } finally { client.release(); }
});

authRouter.post("/login", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = req.body ?? {};
    if (typeof email !== "string" || !emailPattern.test(email) || typeof password !== "string") { res.status(400).json({ error: "Credenciales inválidas" }); return; }
    const result = await pool.query<AuthUser & { password_hash: string | null }>("SELECT id, nombre, email, rol, activo, password_hash FROM usuarios WHERE email = $1", [email.trim().toLowerCase()]);
    const user = result.rows[0];
    if (!user?.activo || !user.password_hash || !(await bcrypt.compare(password, user.password_hash))) { res.status(401).json({ error: "Credenciales inválidas" }); return; }
    const secret = process.env.JWT_SECRET;
    if (!secret) { res.status(500).json({ error: "Autenticación no configurada" }); return; }
    const token = jwt.sign({ rol: user.rol }, secret, { subject: String(user.id), expiresIn: "1h", algorithm: "HS256" });
    res.json({ token });
  } catch (error) { next(error); }
});

authRouter.get("/me", requireAuth, (req: Request, res: Response) => { res.json({ user: req.user }); });
