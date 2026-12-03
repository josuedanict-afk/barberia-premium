import { Router, type NextFunction, type Request, type Response } from "express";
import { pool } from "../config/db.js";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/rbac.js";

export const adminRouter = Router();
const transitions: Record<string, string[]> = {
  pendiente: ["confirmada", "cancelada"],
  confirmada: ["en_atencion", "cancelada", "no_asistio"],
  en_atencion: ["completada", "cancelada"],
};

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

adminRouter.patch("/appointments/:id/status", requireAuth, requireRole(["admin", "recepcion", "profesional"]), async (req: Request, res: Response, next: NextFunction) => {
  const id = Number(req.params.id);
  const { nuevo_estado, motivo } = req.body ?? {};
  if (!Number.isSafeInteger(id) || id < 1 || typeof nuevo_estado !== "string" || !["confirmada", "cancelada", "en_atencion", "completada", "no_asistio"].includes(nuevo_estado) || (motivo !== undefined && (typeof motivo !== "string" || motivo.trim().length > 1000))) {
    res.status(400).json({ error: "Datos de estado inválidos" }); return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const current = await client.query<{ estado: string }>(`SELECT c.estado FROM citas c
      JOIN usuarios staff ON staff.sucursal_id = c.sucursal_id
      WHERE c.id = $1 AND staff.id = $2 FOR UPDATE OF c`, [id, req.user!.id]);
    if (!current.rows[0]) { await client.query("ROLLBACK"); res.status(404).json({ error: "Cita no encontrada" }); return; }
    const previous = current.rows[0].estado;
    if (!transitions[previous]?.includes(nuevo_estado)) { await client.query("ROLLBACK"); res.status(400).json({ error: "Transición de estado inválida" }); return; }
    if (nuevo_estado === "cancelada" && (req.user!.rol === "profesional" || (previous === "en_atencion" && req.user!.rol !== "admin"))) {
      await client.query("ROLLBACK"); res.status(403).json({ error: "No tienes permiso para cancelar esta cita" }); return;
    }
    const reason = typeof motivo === "string" ? motivo.trim() : "";
    if (nuevo_estado === "cancelada" && previous === "en_atencion" && !reason) {
      await client.query("ROLLBACK"); res.status(400).json({ error: "La cancelación en atención requiere motivo" }); return;
    }
    await client.query("UPDATE citas SET estado = $1 WHERE id = $2", [nuevo_estado, id]);
    await client.query(`INSERT INTO auditoria_citas (cita_id, actor_usuario_id, estado_anterior, estado_nuevo, motivo)
      VALUES ($1, $2, $3, $4, $5)`, [id, req.user!.id, previous, nuevo_estado, reason || null]);
    await client.query("COMMIT");
    res.json({ appointment: { id, estado: nuevo_estado } });
  } catch (error) {
    await client.query("ROLLBACK");
    next(error);
  } finally { client.release(); }
});
