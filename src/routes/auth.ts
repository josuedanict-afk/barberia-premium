import { Router, type Request, type Response, type NextFunction } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { randomInt } from "node:crypto";
import { pool } from "../config/db.js";
import { requireAuth, type AuthUser, type Role } from "../middleware/auth.js";
import { requireRole } from "../middleware/rbac.js";
import { emailPattern, guestTrialCode, otpContact, otpDigest } from "../lib/otp.js";
import { issueStaffSession } from "../lib/staffSession.js";

export const authRouter = Router();
const roles: Role[] = ["cliente", "profesional", "recepcion", "admin"];

authRouter.post("/send-otp", async (req: Request, res: Response, next: NextFunction) => {
  const contact = otpContact(req.body?.contacto ?? req.body?.email ?? req.body?.telefono);
  if (!contact) { res.status(400).json({ error: "Ingresa un correo o teléfono válido." }); return; }
  const secret = process.env.JWT_SECRET;
  // Sin proveedor solo se anuncia el código público de invitado, sin datos personales.
  if (!secret || process.env.NODE_ENV === "production") {
    console.log("Código de prueba para reserva de invitado:", guestTrialCode);
    res.status(200).json({ generated: true, sent: false, trial: true });
    return;
  }
  const codigo = String(randomInt(1, 1_000_000)).padStart(6, "0");
  try {
    const issued = await pool.query(`INSERT INTO otp_verificaciones (contacto, codigo, expira_en)
      VALUES ($1, $2, clock_timestamp() + INTERVAL '10 minutes')
      ON CONFLICT (contacto) DO UPDATE SET codigo = EXCLUDED.codigo, expira_en = EXCLUDED.expira_en,
        emitido_en = EXCLUDED.emitido_en, usado = FALSE, intentos = 0
      WHERE otp_verificaciones.emitido_en <= clock_timestamp() - INTERVAL '1 minute'
      RETURNING id`, [contact, otpDigest(contact, codigo, secret)]);
    if (!issued.rowCount) {
      res.status(429).set("Retry-After", "60").json({ error: "Espera un minuto antes de solicitar otro código." }); return;
    }
    console.log("CÓDIGO OTP: ", codigo);
    res.status(200).json({ generated: true, sent: false, expires_in: 600 });
  } catch (error) { next(error); }
});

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
  if (requestedRole === "profesional" && Buffer.byteLength(password, "utf8") > 72) {
    res.status(400).json({ error: "La contraseña temporal supera el límite de 72 bytes." }); return;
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
    const phoneKey = cleanPhone?.replace(/[^\d]/g, "");
    if (phoneKey) await client.query("SELECT pg_advisory_xact_lock(74008, hashtext($1))", [phoneKey]);
    await client.query("SELECT pg_advisory_xact_lock(74009, hashtext($1))", [cleanEmail]);
    const branch = requestedRole === "profesional"
      ? await client.query<{ id: number }>(`SELECT b.id FROM sucursales b JOIN usuarios u ON u.sucursal_id = b.id
          WHERE u.id = $1 AND u.activo AND u.rol = 'admin' AND b.activa FOR SHARE OF b, u`, [req.user!.id])
      : await client.query<{ id: number }>("SELECT id FROM sucursales WHERE id = 1 AND activa");
    const branchId = branch.rows[0]?.id;
    if (!branchId) { await client.query("ROLLBACK"); begun = false; res.status(503).json({ error: "No hay una sucursal activa para el registro." }); return; }
    const duplicateEmail = await client.query("SELECT 1 FROM usuarios WHERE lower(email) = $1 LIMIT 1", [cleanEmail]);
    if (duplicateEmail.rows[0]) { console.log("[auth/register] Correo duplicado; rollback"); await client.query("ROLLBACK"); begun = false; res.status(409).json({ error: "Este correo ya está registrado" }); return; }
    if (cleanPhone) {
      const duplicatePhone = await client.query("SELECT 1 FROM usuarios WHERE regexp_replace(telefono, '[^0-9]', '', 'g') = $1 LIMIT 1", [phoneKey]);
      if (duplicatePhone.rows[0]) { await client.query("ROLLBACK"); begun = false; res.status(409).json({ error: "El teléfono ya está registrado" }); return; }
    }
    phase = "hash de contraseña";
    const hash = await bcrypt.hash(password, 12);
    phase = "inserción de usuario";
    const result = await client.query<AuthUser>(`INSERT INTO usuarios (sucursal_id, nombre, telefono, email, password_hash, rol)
      VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, nombre, email, rol, activo`,
      [branchId, nombre.trim(), cleanPhone, cleanEmail, hash, requestedRole]);
    const user = result.rows[0]!;
    if (requestedRole === "cliente") {
      phase = "inserción de perfil del cliente";
      await client.query("INSERT INTO perfiles_cliente (usuario_id, consentimiento_datos) VALUES ($1, TRUE)", [user.id]);
    }
    if (requestedRole === "profesional") {
      phase = "inserción de perfil y horario profesional";
      await client.query("SELECT preparar_profesional($1, $2)", [user.id, branchId]);
    }
    phase = "firma de token";
    const token = user.rol === "cliente"
      ? jwt.sign({ rol: user.rol }, secret, { subject: String(user.id), expiresIn: "1h", algorithm: "HS256" })
      : await issueStaffSession(client, user);
    phase = "commit";
    await client.query("COMMIT"); begun = false;
    console.log("[auth/register] Registro y perfil confirmados");
    res.set("Cache-Control", "no-store").status(201).json({ user, token });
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
    const token = user.rol === "cliente"
      ? jwt.sign({ rol: user.rol }, secret, { subject: String(user.id), expiresIn: "1h", algorithm: "HS256" })
      : await issueStaffSession(pool, user);
    res.set("Cache-Control", "no-store").json({ token });
  } catch (error) { next(error); }
});

authRouter.get("/me", requireAuth, (req: Request, res: Response) => { res.json({ user: req.user }); });

authRouter.post("/staff/logout", requireAuth, requireRole(["admin", "recepcion", "profesional"]), async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (req.staffSessionHash) await pool.query("DELETE FROM sesiones_staff WHERE token_hash = $1", [req.staffSessionHash]);
    res.status(204).end();
  } catch (error) { next(error); }
});
