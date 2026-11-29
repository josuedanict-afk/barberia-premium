import type { Request, Response, NextFunction } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { pool } from "../config/db.js";

export type Role = "cliente" | "profesional" | "recepcion" | "admin";
export type AuthUser = { id: number; nombre: string; email: string; rol: Role; activo: boolean };

declare global {
  namespace Express {
    interface Request { user?: AuthUser }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const match = /^Bearer (\S+)$/i.exec(req.headers.authorization ?? "");
  if (!match) { res.status(401).json({ error: "Autenticación requerida" }); return; }
  const secret = process.env.JWT_SECRET;
  if (!secret) { res.status(500).json({ error: "Autenticación no configurada" }); return; }
  try {
    const payload = jwt.verify(match[1]!, secret, { algorithms: ["HS256"] });
    if (typeof payload === "string" || !Number.isSafeInteger(Number(payload.sub)) || !["cliente", "profesional", "recepcion", "admin"].includes((payload as JwtPayload).rol as string)) {
      res.status(401).json({ error: "Token inválido" }); return;
    }
    const result = await pool.query<AuthUser>("SELECT id, nombre, email, rol, activo FROM usuarios WHERE id = $1", [Number(payload.sub)]);
    const user = result.rows[0];
    if (!user?.activo || user.rol !== (payload as JwtPayload).rol) { res.status(401).json({ error: "Token inválido" }); return; }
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
