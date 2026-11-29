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
  try {
    const { nombre, email, password, rol } = req.body ?? {};
    if (typeof nombre !== "string" || !nombre.trim() || nombre.trim().length > 120 || typeof email !== "string" || email.length > 160 || !emailPattern.test(email) || typeof password !== "string" || password.length < 8 || !roles.includes(rol ?? "cliente")) {
      res.status(400).json({ error: "Datos de registro inválidos" }); return;
    }
    const requestedRole: Role = rol ?? "cliente";
    const hash = await bcrypt.hash(password, 12);
    const result = await pool.query<AuthUser>("INSERT INTO usuarios (nombre, email, password_hash, rol) VALUES ($1, $2, $3, $4) RETURNING id, nombre, email, rol, activo", [nombre.trim(), email.trim().toLowerCase(), hash, requestedRole]);
    res.status(201).json({ user: result.rows[0] });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") { res.status(409).json({ error: "El email ya está registrado" }); return; }
    next(error);
  }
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
