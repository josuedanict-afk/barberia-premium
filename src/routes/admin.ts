import { Router, type NextFunction, type Request, type Response } from "express";
import { pool } from "../config/db.js";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/rbac.js";

export const adminRouter = Router();
const transitions: Record<string, string[]> = {
  pendiente: ["confirmada", "cancelada"],
  confirmada: ["en_atencion", "cancelada", "no_asistio"],
  en_atencion: ["cancelada"],
};

adminRouter.get("/stats/today", requireAuth, requireRole(["admin", "recepcion", "profesional"]), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await pool.query<{ total_citas_hoy: number; citas_pendientes: number; ingresos_estimados: string }>(
      `SELECT COUNT(*)::int AS total_citas_hoy,
              COUNT(*) FILTER (WHERE c.estado = 'pendiente')::int AS citas_pendientes,
              COALESCE(SUM(c.precio_aplicado) FILTER (WHERE c.estado <> 'cancelada'), 0)::numeric(12,2) AS ingresos_estimados
       FROM citas c
       JOIN sucursales suc ON suc.id = c.sucursal_id
       JOIN usuarios staff ON staff.sucursal_id = c.sucursal_id
       WHERE staff.id = $1
         AND (c.inicio_en AT TIME ZONE suc.zona_horaria)::date =
             (NOW() AT TIME ZONE suc.zona_horaria)::date`,
      [req.user!.id],
    );
    res.json(result.rows[0]);
  } catch (error) { next(error); }
});

adminRouter.get("/appointments/today", requireAuth, requireRole(["admin", "recepcion", "profesional"]), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await pool.query(
      `SELECT c.id, c.cliente_nombre, c.cliente_telefono,
              s.nombre AS servicio_nombre, p.nombre AS profesional_nombre,
              c.inicio_en, c.fin_en, c.estado, c.precio_aplicado, suc.zona_horaria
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

adminRouter.post("/appointments/:id/pay", requireAuth, requireRole(["admin", "recepcion", "profesional"]), async (req: Request, res: Response, next: NextFunction) => {
  const id = Number(req.params.id);
  const { metodo_pago, propina } = req.body ?? {};
  const tipText = typeof propina === "number" ? String(propina) : "";
  if (!Number.isSafeInteger(id) || id < 1 || !["efectivo", "tarjeta", "transferencia"].includes(metodo_pago) || !/^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/.test(tipText)) {
    res.status(400).json({ error: "Datos de pago inválidos" }); return;
  }
  const [whole, fraction = ""] = tipText.split(".");
  const tipCents = BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, "0"));
  if (tipCents > 999999999999n) { res.status(400).json({ error: "Propina fuera de rango" }); return; }
  const exactTip = `${whole}.${fraction.padEnd(2, "0")}`;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const actorBranch = await client.query<{ sucursal_id: number }>("SELECT sucursal_id FROM usuarios WHERE id = $1", [req.user!.id]);
    if (!actorBranch.rows[0]?.sucursal_id) { await client.query("ROLLBACK"); res.status(403).json({ error: "Sucursal requerida" }); return; }
    await client.query("SELECT id FROM sucursales WHERE id = $1 FOR UPDATE", [actorBranch.rows[0].sucursal_id]);
    const current = await client.query<{ sucursal_id: number; estado: string; precio_aplicado: string; comision_pct_aplicado: string }>(`SELECT c.sucursal_id, c.estado, c.precio_aplicado, c.comision_pct_aplicado
      FROM citas c JOIN usuarios staff ON staff.sucursal_id = c.sucursal_id
      WHERE c.id = $1 AND staff.id = $2 FOR UPDATE OF c`, [id, req.user!.id]);
    const appointment = current.rows[0];
    if (!appointment) { await client.query("ROLLBACK"); res.status(404).json({ error: "Cita no encontrada" }); return; }
    if (appointment.estado !== "en_atencion") { await client.query("ROLLBACK"); res.status(400).json({ error: "La cita debe estar en atención para cobrar" }); return; }
    const closed = await client.query(`SELECT 1 FROM cierres_caja cc JOIN sucursales s ON s.id = cc.sucursal_id
      WHERE cc.sucursal_id = $1 AND cc.fecha_local = (NOW() AT TIME ZONE s.zona_horaria)::date`, [appointment.sucursal_id]);
    if (closed.rowCount) { await client.query("ROLLBACK"); res.status(409).json({ error: "La caja de hoy ya está cerrada" }); return; }
    const payment = await client.query<{ id: number; monto: string; propina: string; comision: string }>(`INSERT INTO pagos (cita_id, sucursal_id, monto, propina, metodo, tipo)
      VALUES ($1, $2, $3::numeric, $4::numeric, $5, 'servicio')
      RETURNING id, monto, propina, (monto * $6::numeric / 100)::numeric(12,2) AS comision`,
      [id, appointment.sucursal_id, appointment.precio_aplicado, exactTip, metodo_pago, appointment.comision_pct_aplicado]);
    await client.query("UPDATE citas SET estado = 'completada' WHERE id = $1", [id]);
    await client.query(`INSERT INTO auditoria_citas (cita_id, actor_usuario_id, estado_anterior, estado_nuevo)
      VALUES ($1, $2, 'en_atencion', 'completada')`, [id, req.user!.id]);
    await client.query("COMMIT");
    res.status(201).json({ appointment: { id, estado: "completada" }, payment: payment.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    next(error);
  } finally { client.release(); }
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
