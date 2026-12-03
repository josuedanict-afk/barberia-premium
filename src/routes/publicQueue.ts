import { Router, type NextFunction, type Request, type Response } from "express";
import { pool } from "../config/db.js";

export const publicQueueRouter = Router();

type QueueRow = {
  cliente_nombre: string;
  servicio: string;
  profesional: string;
  estado: "confirmada" | "en_atencion";
  hora_inicio: string;
};

function privateName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/u);
  return parts.length > 1 ? `${parts[0]} ${Array.from(parts.at(-1)!)[0]!.toLocaleUpperCase("es-VE")}.` : parts[0]!;
}

publicQueueRouter.get("/today", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await pool.query<QueueRow>(`SELECT c.cliente_nombre,
      s.nombre AS servicio, p.nombre AS profesional, c.estado,
      to_char(c.inicio_en AT TIME ZONE b.zona_horaria, 'HH24:MI') AS hora_inicio
      FROM citas c
      JOIN sucursales b ON b.id = c.sucursal_id
      JOIN servicios s ON s.id = c.servicio_id
      JOIN usuarios p ON p.id = c.profesional_id
      WHERE b.activa AND c.estado IN ('en_atencion', 'confirmada')
        AND (c.inicio_en AT TIME ZONE b.zona_horaria)::date = (NOW() AT TIME ZONE b.zona_horaria)::date
      ORDER BY c.inicio_en ASC, c.id ASC`);
    res.set("Cache-Control", "no-store");
    res.json(result.rows.map((row) => ({
      nombre_privado: privateName(row.cliente_nombre),
      servicio: row.servicio,
      profesional: row.profesional,
      estado: row.estado,
      hora_inicio: row.hora_inicio,
    })));
  } catch (error) { next(error); }
});
