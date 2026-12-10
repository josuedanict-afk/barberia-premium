import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { pool } from "../config/db.js";
import { isStaffSessionToken, staffSessionHash } from "../lib/staffSession.js";

export type Role = "cliente" | "profesional" | "recepcion" | "admin";
export type AuthUser = { id: number; nombre: string; email: string | null; rol: Role; activo: boolean };

declare global {
  namespace Express {
    interface Request { user?: AuthUser; staffSessionHash?: string }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = /^Bearer[ \t]+(\S+)$/i.exec(req.get("Authorization")?.trim() ?? "")?.[1];
  if (!token) { res.status(401).json({ error: "Autenticación requerida" }); return; }
  if (isStaffSessionToken(token)) {
    try {
      const hash = staffSessionHash(token);
      const { rows } = await pool.query<AuthUser>(`SELECT u.id, u.nombre, u.email, u.rol, u.activo
        FROM sesiones_staff s JOIN usuarios u ON u.id = s.usuario_id
        WHERE s.token_hash = $1 AND u.activo AND u.rol = s.rol`, [hash]);
      if (!rows[0]) { res.status(401).json({ error: "Sesión inválida" }); return; }
      req.staffSessionHash = hash;
      req.user = rows[0];
      next();
    } catch (error) { next(error); }
    return;
  }
  const secret = process.env.JWT_SECRET;
  if (!secret) { res.status(500).json({ error: "Autenticación no configurada" }); return; }
  try {
    const payload = jwt.verify(token, secret, { algorithms: ["HS256"] });
    // El identificador del JWT debe caber en la columna INTEGER de usuarios.
    if (typeof payload === "string" || typeof payload.sub !== "string" || !/^[1-9]\d*$/.test(payload.sub) ||
        Number(payload.sub) > 2_147_483_647 || !["cliente", "profesional", "recepcion", "admin"].includes(payload.rol)) {
      res.status(401).json({ error: "Token inválido" }); return;
    }
    const result = await pool.query<AuthUser>("SELECT id, nombre, email, rol, activo FROM usuarios WHERE id = $1", [Number(payload.sub)]);
    const user = result.rows[0];
    if (!user?.activo || user.rol !== payload.rol) { res.status(401).json({ error: "Token inválido" }); return; }
    req.user = user;
    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) { res.status(401).json({ error: "Token inválido" }); return; }
    next(error);
  }
}

export function optionalAuth(req: Request, res: Response, next: NextFunction): void | Promise<void> {
  if (!req.headers.authorization) { next(); return; }
  return requireAuth(req, res, next);
}
