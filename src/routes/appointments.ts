import { randomUUID } from "node:crypto";
import { Router, type Request, type Response, type NextFunction } from "express";
import { pool } from "../config/db.js";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/rbac.js";

export const appointmentsRouter = Router();
const idPattern = /^[1-9]\d*$/;
const isoPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;

type Service = { sucursal_id: number; duracion_min: number; buffer_min: number; precio_base: string; zona_horaria: string };
type Professional = { porcentaje_comision: string; activo: boolean };
type LocalTime = { day: number; minute: number; date: string };

appointmentsRouter.post("/", requireAuth, requireRole(["cliente"]), async (req: Request, res: Response, next: NextFunction) => {
  const { service_id, professional_id, start_time } = req.body ?? {};
  if (!Number.isSafeInteger(service_id) || service_id < 1 || !Number.isSafeInteger(professional_id) || professional_id < 1 || typeof start_time !== "string" || !isoPattern.test(start_time) || Number.isNaN(Date.parse(start_time))) {
    res.status(400).json({ error: "Datos de cita inválidos" }); return;
  }
  const start = new Date(start_time);
  if (start.getTime() <= Date.now() || start.getUTCSeconds() !== 0 || start.getUTCMilliseconds() !== 0) {
    res.status(400).json({ error: "La hora de inicio debe ser futura y exacta al minuto" }); return;
  }
  const client = await pool.connect();
  let begun = false;
  try {
    await client.query("BEGIN"); begun = true;
    const locked = await client.query<Professional>("SELECT porcentaje_comision, activo FROM perfiles_profesional WHERE usuario_id = $1 FOR UPDATE", [professional_id]);
    if (!locked.rows[0]?.activo) { await client.query("ROLLBACK"); begun = false; res.status(404).json({ error: "Profesional no encontrado" }); return; }
    const serviceResult = await client.query<Service>("SELECT s.sucursal_id, s.duracion_min, s.buffer_min, s.precio_base, b.zona_horaria FROM servicios s JOIN sucursales b ON b.id = s.sucursal_id WHERE s.id = $1 AND s.activo AND b.activa", [service_id]);
    const service = serviceResult.rows[0];
    if (!service) { await client.query("ROLLBACK"); begun = false; res.status(404).json({ error: "Servicio no encontrado" }); return; }
    const professional = await client.query("SELECT 1 FROM perfiles_profesional p JOIN usuarios u ON u.id = p.usuario_id WHERE p.usuario_id = $1 AND p.sucursal_id = $2 AND p.activo AND u.activo", [professional_id, service.sucursal_id]);
    if (!professional.rows[0]) { await client.query("ROLLBACK"); begun = false; res.status(404).json({ error: "Profesional no disponible para el servicio" }); return; }
    const duration = service.duracion_min + service.buffer_min;
    const end = new Date(start.getTime() + duration * 60_000);
    const local = await client.query<LocalTime>(`SELECT EXTRACT(DOW FROM ($1::timestamptz AT TIME ZONE $2))::int AS day,
      (EXTRACT(HOUR FROM ($1::timestamptz AT TIME ZONE $2)) * 60 + EXTRACT(MINUTE FROM ($1::timestamptz AT TIME ZONE $2)))::int AS minute,
      TO_CHAR($1::timestamptz AT TIME ZONE $2, 'YYYY-MM-DD') AS date`, [start.toISOString(), service.zona_horaria]);
    const wall = local.rows[0]!;
    const schedules = await client.query<{ start_min: number; end_min: number }>(`SELECT (EXTRACT(EPOCH FROM hora_inicio) / 60)::int AS start_min, (EXTRACT(EPOCH FROM hora_fin) / 60)::int AS end_min
      FROM horarios_profesional WHERE profesional_id = $1 AND dia_semana = $2`, [professional_id, wall.day]);
    const isScheduled = schedules.rows.some((schedule) => {
      const first = Number(schedule.start_min);
      const last = Number(schedule.end_min);
      return wall.minute >= first && wall.minute + duration <= last && (wall.minute - first) % duration === 0;
    });
    if (!isScheduled) { await client.query("ROLLBACK"); begun = false; res.status(409).json({ error: "Horario no disponible" }); return; }

    // El bloqueo del profesional protege también el caso sin citas previas.
    const conflicts = await client.query(`SELECT c.id FROM citas c JOIN servicios s ON s.id = c.servicio_id
      WHERE c.profesional_id = $1 AND c.estado NOT IN ('cancelada', 'no_asistio')
        AND c.inicio_en < $3::timestamptz
        AND GREATEST(c.fin_en, c.inicio_en + make_interval(mins => c.duracion_aplicada_min + s.buffer_min)) > $2::timestamptz
      FOR UPDATE OF c`, [professional_id, start.toISOString(), end.toISOString()]);
    if (conflicts.rows.length > 0) { await client.query("ROLLBACK"); begun = false; res.status(409).json({ error: "Horario ya reservado" }); return; }

    const user = await client.query<{ nombre: string; telefono: string | null }>("SELECT nombre, telefono FROM usuarios WHERE id = $1 AND activo FOR UPDATE", [req.user!.id]);
    if (!user.rows[0]) { await client.query("ROLLBACK"); begun = false; res.status(401).json({ error: "Usuario no disponible" }); return; }
    const inserted = await client.query(`INSERT INTO citas (sucursal_id, cliente_id, cliente_nombre, cliente_telefono, profesional_id, servicio_id, inicio_en, fin_en, estado, precio_aplicado, duracion_aplicada_min, comision_pct_aplicado, token_gestion)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pendiente', $9, $10, $11, $12)
      RETURNING id, sucursal_id, cliente_id, cliente_nombre, cliente_telefono, profesional_id, servicio_id, inicio_en, fin_en, estado, precio_aplicado, duracion_aplicada_min, comision_pct_aplicado, token_gestion`,
      [service.sucursal_id, req.user!.id, user.rows[0].nombre, user.rows[0].telefono, professional_id, service_id, start.toISOString(), end.toISOString(), service.precio_base, service.duracion_min, locked.rows[0].porcentaje_comision, randomUUID()]);
    await client.query("COMMIT"); begun = false;
    res.status(201).json({ appointment: inserted.rows[0] });
  } catch (error) {
    if (begun) await client.query("ROLLBACK");
    next(error);
  } finally { client.release(); }
});

appointmentsRouter.get("/:id", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  const id = req.params.id;
  if (typeof id !== "string" || !idPattern.test(id) || !Number.isSafeInteger(Number(id))) { res.status(400).json({ error: "ID inválido" }); return; }
  try {
    const result = await pool.query(`SELECT id, sucursal_id, cliente_id, cliente_nombre, cliente_telefono, profesional_id, servicio_id, inicio_en, fin_en, estado, precio_aplicado, duracion_aplicada_min, comision_pct_aplicado, token_gestion
      FROM citas WHERE id = $1 AND cliente_id = $2`, [Number(id), req.user!.id]);
    if (!result.rows[0]) { res.status(404).json({ error: "Cita no encontrada" }); return; }
    res.json({ appointment: result.rows[0] });
  } catch (error) { next(error); }
});
