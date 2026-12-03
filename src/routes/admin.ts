import { Router, type NextFunction, type Request, type Response } from "express";
import { pool } from "../config/db.js";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/rbac.js";

export const adminRouter = Router();

adminRouter.get("/appointments/today", requireAuth, requireRole(["admin", "recepcion", "profesional"]), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await pool.query(
      `SELECT c.id, c.cliente_nombre, c.cliente_telefono,
              s.nombre AS servicio_nombre, p.nombre AS profesional_nombre,
              c.inicio_en, c.fin_en, c.estado, suc.zona_horaria
       FROM citas c
       JOIN sucursales suc ON suc.id = c.sucursal_id
       JOIN servicios s ON s.id = c.servicio_id
       JOIN usuarios p ON p.id = c.profesional_id
       JOIN usuarios staff ON staff.id = $1
       WHERE c.sucursal_id = staff.sucursal_id
         AND (c.inicio_en AT TIME ZONE suc.zona_horaria)::date =
             (NOW() AT TIME ZONE suc.zona_horaria)::date
       ORDER BY c.inicio_en ASC, c.id ASC`,
      [req.user!.id],
    );
    res.json({ appointments: result.rows });
  } catch (error) { next(error); }
});
