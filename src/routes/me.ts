import { Router, type NextFunction, type Request, type Response } from "express";
import { pool } from "../config/db.js";
import { requireAuth } from "../middleware/auth.js";

export const meRouter = Router();
const appointmentIdPattern = /^[1-9]\d*$/;

meRouter.get("/appointments", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  if (req.user?.rol !== "cliente") { res.status(403).json({ error: "Solo los clientes pueden consultar sus citas" }); return; }
  try {
    const result = await pool.query(`SELECT c.id, c.inicio_en, c.fin_en, c.estado,
        s.nombre AS servicio, p.nombre AS profesional, b.zona_horaria
      FROM citas c
      JOIN servicios s ON s.id = c.servicio_id
      JOIN usuarios p ON p.id = c.profesional_id
      JOIN sucursales b ON b.id = c.sucursal_id
      WHERE c.cliente_id = $1
      ORDER BY c.inicio_en DESC, c.id DESC`, [req.user.id]);
    res.json({ appointments: result.rows });
  } catch (error) { next(error); }
});

meRouter.patch("/appointments/:id/cancel", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  if (req.user?.rol !== "cliente") { res.status(403).json({ error: "Solo los clientes pueden cancelar sus citas" }); return; }
  const idText = req.params.id;
  if (typeof idText !== "string" || !appointmentIdPattern.test(idText) || !Number.isSafeInteger(Number(idText))) {
    res.status(400).json({ error: "Identificador de cita inválido" }); return;
  }
  const client = await pool.connect();
  let begun = false;
  try {
    await client.query("BEGIN"); begun = true;
    const result = await client.query<{ id: number; estado: string; inicio_en: Date }>(
      "SELECT id, estado, inicio_en FROM citas WHERE id = $1 AND cliente_id = $2 FOR UPDATE",
      [Number(idText), req.user.id],
    );
    const appointment = result.rows[0];
    if (!appointment) { await client.query("ROLLBACK"); begun = false; res.status(404).json({ error: "Cita no encontrada en tu cuenta" }); return; }
    if (!["pendiente", "confirmada"].includes(appointment.estado)) {
      await client.query("ROLLBACK"); begun = false; res.status(400).json({ error: "Solo puedes cancelar citas pendientes o confirmadas" }); return;
    }
    const updated = await client.query<{ id: number; estado: string }>(`UPDATE citas SET estado = 'cancelada'
      WHERE id = $1 AND inicio_en > NOW() + INTERVAL '2 hours'
      RETURNING id, estado`, [appointment.id]);
    if (!updated.rows[0]) {
      await client.query("ROLLBACK"); begun = false; res.status(400).json({ error: "La cancelación requiere más de 2 horas de anticipación" }); return;
    }
    await client.query(`INSERT INTO auditoria_citas (cita_id, actor_usuario_id, estado_anterior, estado_nuevo, motivo)
      VALUES ($1, $2, $3, 'cancelada', $4)`, [appointment.id, req.user.id, appointment.estado, "Cancelación solicitada por el cliente"]);
    await client.query("COMMIT"); begun = false;
    res.json({ appointment: updated.rows[0] });
  } catch (error) {
    if (begun) await client.query("ROLLBACK");
    next(error);
  } finally { client.release(); }
});
