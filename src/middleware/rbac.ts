import type { Request, Response, NextFunction } from "express";
import type { Role } from "./auth.js";

export function requireRole(roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) { res.status(401).json({ error: "Autenticación requerida" }); return; }
    if (!roles.includes(req.user.rol)) { res.status(403).json({ error: "Acceso denegado" }); return; }
    next();
  };
}
