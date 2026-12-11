import { Router } from "express";
import { pool } from "../config/db.js";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/rbac.js";
import { cancellationDeadlineError } from "../lib/appointmentCancellation.js";

export const barberRouter = Router();
barberRouter.use(requireAuth, requireRole(["profesional"]), (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

const scope = `JOIN perfiles_profesional p ON p.usuario_id = c.profesional_id AND p.sucursal_id = c.sucursal_id
  JOIN sucursales b ON b.id = p.sucursal_id AND b.activa`;
const today = `(c.inicio_en AT TIME ZONE b.zona_horaria)::date = (NOW() AT TIME ZONE b.zona_horaria)::date`;
const profileFields = `u.nombre, u.avatar_url, p.foto_url, p.bio, p.especialidades, p.instagram_url, p.tiktok_url,
  p.estado_disponibilidad, b.zona_horaria`;
const agenda = `SELECT c.id, c.cliente_nombre, s.nombre AS servicio_nombre,
  c.inicio_en, c.fin_en, c.estado, (c.inicio_en AT TIME ZONE b.zona_horaria)::date::text AS fecha_local
  FROM citas c ${scope} JOIN servicios s ON s.id = c.servicio_id
  WHERE p.usuario_id = $1 AND p.activo`;

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

barberRouter.get("/profile", async (req, res) => {
  const { rows } = await pool.query(`SELECT ${profileFields}
    FROM perfiles_profesional p JOIN usuarios u ON u.id = p.usuario_id JOIN sucursales b ON b.id = p.sucursal_id
    WHERE p.usuario_id = $1 AND p.activo`, [req.user!.id]);
  if (!rows[0]) { res.status(404).json({ error: "No hay un perfil profesional activo para esta cuenta." }); return; }
  res.json({ profile: rows[0] });
});

function textField(value: unknown, limit: number): string | null | undefined {
  if (typeof value !== "string" || value.includes("\0") || value.length > limit) return undefined;
  return value.trim() || null;
}

function socialUrl(value: unknown, domain: string): string | null | undefined {
  const text = textField(value, 300);
  if (!text) return text;
  try {
    const url = new URL(text);
    if (url.protocol === "https:" && !url.username && !url.password && !url.port &&
        [domain, `www.${domain}`].includes(url.hostname) && url.pathname !== "/" && url.href.length <= 300) return url.href;
  } catch { /* La validación rechaza las direcciones incompletas. */ }
  return undefined;
}

barberRouter.put("/profile", async (req, res) => {
  const input = req.body ?? {};
  const bio = textField(input.bio, 2000);
  const specialties = textField(input.especialidades, 300);
  const instagram = socialUrl(input.instagram_url, "instagram.com");
  const tiktok = socialUrl(input.tiktok_url, "tiktok.com");
  if ([bio, specialties, instagram, tiktok].includes(undefined)) {
    res.status(400).json({ error: "Revisa la longitud de los textos y usa enlaces HTTPS de Instagram o TikTok." }); return;
  }
  const { rows } = await pool.query(`UPDATE perfiles_profesional p
    SET bio = $2, especialidades = $3, instagram_url = $4, tiktok_url = $5
    FROM usuarios u, sucursales b WHERE p.usuario_id = $1 AND u.id = p.usuario_id AND b.id = p.sucursal_id AND p.activo
    RETURNING ${profileFields}`, [req.user!.id, bio, specialties, instagram, tiktok]);
  if (!rows[0]) { res.status(404).json({ error: "Perfil profesional no encontrado." }); return; }
  res.json({ profile: rows[0] });
});

barberRouter.put("/status", async (req, res) => {
  const state: unknown = req.body?.estado_disponibilidad;
  if (state !== "disponible" && state !== "descanso" && state !== "ocupado") {
    res.status(400).json({ error: "Estado de disponibilidad inválido." }); return;
  }
  const { rows } = await pool.query(`UPDATE perfiles_profesional SET estado_disponibilidad = $2
    WHERE usuario_id = $1 AND activo RETURNING estado_disponibilidad`, [req.user!.id, state]);
  if (!rows[0]) { res.status(404).json({ error: "Perfil profesional no encontrado." }); return; }
  res.json(rows[0]);
});

barberRouter.get("/appointments", async (req, res) => {
  const { date } = req.query;
  if (date !== undefined && !validDate(date)) { res.status(400).json({ error: "Usa una fecha válida en formato AAAA-MM-DD." }); return; }
  const localDay = "COALESCE($2::date, (NOW() AT TIME ZONE b.zona_horaria)::date)";
  const { rows } = await pool.query(`${agenda} AND c.estado <> 'cancelada'
    AND c.inicio_en >= (${localDay}::timestamp AT TIME ZONE b.zona_horaria)
    AND c.inicio_en < ((${localDay} + 1)::timestamp AT TIME ZONE b.zona_horaria)
    ORDER BY c.inicio_en, c.id`, [req.user!.id, date ?? null]);
  res.json({ appointments: rows });
});

barberRouter.get("/appointments/upcoming", async (req, res) => {
  const { rows } = await pool.query(`${agenda} AND c.estado IN ('pendiente', 'confirmada')
    AND c.inicio_en > NOW() ORDER BY c.inicio_en, c.id LIMIT 5`, [req.user!.id]);
  res.json({ appointments: rows });
});

barberRouter.get("/appointments/:id/passport", async (req, res) => {
  const { rows } = await pool.query(`SELECT pc.preferencia_atencion, pc.alergias_notas, c.notas_barbero,
    ARRAY(SELECT prior.notas_barbero FROM citas prior
      WHERE prior.cliente_id = c.cliente_id AND prior.profesional_id = c.profesional_id
        AND prior.sucursal_id = c.sucursal_id AND prior.id <> c.id AND prior.notas_barbero IS NOT NULL
      ORDER BY prior.inicio_en DESC, prior.id DESC LIMIT 10) AS historial
    FROM citas c ${scope} LEFT JOIN perfiles_cliente pc ON pc.usuario_id = c.cliente_id
    WHERE p.usuario_id = $1 AND p.activo AND c.id::text = $2 AND ${today}
      AND c.estado NOT IN ('cancelada', 'no_asistio')`, [req.user!.id, req.params.id]);
  if (!rows[0]) { res.status(404).json({ error: "Pasaporte no disponible para esta cita." }); return; }
  res.json({ passport: rows[0] });
});

barberRouter.patch("/appointments/:id/cancel", async (req, res) => {
  const id = Number(req.params.id);
  const reason = textField(req.body?.motivo ?? "", 1000);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647 || reason === undefined) {
    res.status(400).json({ error: "Cita o motivo inválidos." }); return;
  }
  const { rows: [result] } = await pool.query(`WITH target AS MATERIALIZED (
    SELECT c.id, c.estado FROM citas c ${scope}
    WHERE p.usuario_id = $1 AND p.activo AND c.id = $2 FOR UPDATE OF c
  ), updated AS (
    UPDATE citas c SET estado = 'cancelada'
    FROM target t WHERE c.id = t.id AND t.estado IN ('pendiente', 'confirmada')
      AND c.inicio_en >= clock_timestamp() + INTERVAL '2 hours'
    RETURNING c.id, t.estado AS estado_anterior
  ), audit AS (
    INSERT INTO auditoria_citas (cita_id, actor_usuario_id, estado_anterior, estado_nuevo, motivo)
    SELECT id, $1, estado_anterior, 'cancelada', $3 FROM updated
  )
  SELECT (SELECT estado FROM target) AS previous, EXISTS (SELECT 1 FROM updated) AS cancelled`,
  [req.user!.id, id, reason || "Cancelación por el profesional asignado"]);
  if (!result.previous) { res.status(404).json({ error: "Cita no encontrada." }); return; }
  if (!result.cancelled) {
    const canCancel = result.previous === "pendiente" || result.previous === "confirmada";
    res.status(canCancel ? 400 : 409).json({ error: canCancel ? cancellationDeadlineError : "El estado de esta cita no permite cancelarla." });
    return;
  }
  res.json({ appointment: { id, estado: "cancelada" } });
});

barberRouter.patch("/appointments/:id/status", async (req, res) => {
  const id = Number(req.params.id);
  const { nuevo_estado: state, notas_barbero: rawNotes } = req.body ?? {};
  const notes = rawNotes === undefined ? null : textField(rawNotes, 2000);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647 ||
      (state !== "en_atencion" && state !== "completada") || notes === undefined ||
      (state !== "completada" && rawNotes !== undefined)) {
    res.status(400).json({ error: "Estado o notas inválidos." }); return;
  }
  const previous = state === "en_atencion" ? "confirmada" : "en_atencion";
  // El cambio, las notas privadas y la auditoría se confirman en la misma operación.
  const { rows: [result] } = await pool.query(`WITH target AS (
      SELECT c.id, c.estado FROM citas c ${scope}
      WHERE p.usuario_id = $1 AND p.activo AND c.id = $2
        AND (${today} OR c.estado = 'en_atencion') FOR UPDATE OF c
    ), updated AS (
      UPDATE citas c SET estado = $3, notas_barbero = COALESCE($5, c.notas_barbero)
      FROM target t WHERE c.id = t.id AND t.estado = $4 RETURNING c.id, c.estado
    ), audit AS (
      INSERT INTO auditoria_citas (cita_id, actor_usuario_id, estado_anterior, estado_nuevo)
      SELECT id, $1, $4, estado FROM updated
    )
    SELECT EXISTS (SELECT 1 FROM target) AS found, (SELECT row_to_json(u) FROM updated u) AS appointment`,
  [req.user!.id, id, state, previous, notes]);
  if (!result.found) { res.status(404).json({ error: "Cita no encontrada." }); return; }
  if (!result.appointment) { res.status(409).json({ error: "El estado de la cita cambió. Actualiza la agenda." }); return; }
  res.json({ appointment: result.appointment });
});

barberRouter.get("/stats", async (req, res) => {
  const { rows: [stats] } = await pool.query(`WITH own AS (
      SELECT c.estado, (c.inicio_en AT TIME ZONE b.zona_horaria)::date AS fecha_cita,
        (COALESCE(a.registrado_en, c.inicio_en) AT TIME ZONE b.zona_horaria)::date AS fecha_corte,
        (NOW() AT TIME ZONE b.zona_horaria)::date AS hoy,
        ROUND(c.precio_aplicado * c.comision_pct_aplicado / 100, 2) AS comision
      FROM citas c ${scope}
      LEFT JOIN LATERAL (
        SELECT registrado_en FROM auditoria_citas WHERE cita_id = c.id AND estado_nuevo = 'completada'
        ORDER BY registrado_en DESC LIMIT 1
      ) a ON c.estado = 'completada'
      WHERE p.usuario_id = $1 AND p.activo
    )
    SELECT COUNT(*) FILTER (WHERE fecha_cita = hoy AND estado NOT IN ('cancelada', 'no_asistio'))::int AS citas_hoy,
      COUNT(*) FILTER (WHERE fecha_corte = hoy AND estado = 'completada')::int AS cortes_hoy,
      COALESCE(SUM(comision) FILTER (WHERE fecha_cita = hoy AND estado NOT IN ('cancelada', 'no_asistio')), 0)::text AS estimadas_hoy,
      COALESCE(SUM(comision) FILTER (WHERE fecha_corte = hoy AND estado = 'completada'), 0)::text AS comisiones_hoy,
      COALESCE(SUM(comision) FILTER (WHERE fecha_corte BETWEEN date_trunc('week', hoy)::date AND hoy
        AND estado = 'completada'), 0)::text AS comisiones_semana
    FROM own`, [req.user!.id]);
  res.json(stats);
});
