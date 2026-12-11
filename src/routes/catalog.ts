import { Router, type Request, type Response, type NextFunction } from "express";
import { pool } from "../config/db.js";

export const catalogRouter = Router();

catalogRouter.get("/services", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await pool.query(`SELECT s.id, s.nombre, s.descripcion, s.duracion_min, s.buffer_min, s.precio_base, s.sucursal_id
      FROM servicios s JOIN sucursales b ON b.id = s.sucursal_id
      WHERE s.activo AND b.activa ORDER BY s.id`);
    res.json(result.rows);
  } catch (error) { next(error); }
});

catalogRouter.get("/professionals", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await pool.query(`SELECT u.id, u.nombre, p.bio, COALESCE(u.avatar_url, p.foto_url) AS foto_url, p.especialidades, p.sucursal_id
      FROM perfiles_profesional p JOIN usuarios u ON u.id = p.usuario_id
      JOIN sucursales b ON b.id = p.sucursal_id
      WHERE p.activo AND u.activo AND b.activa ORDER BY u.id`);
    res.json(result.rows);
  } catch (error) { next(error); }
});
