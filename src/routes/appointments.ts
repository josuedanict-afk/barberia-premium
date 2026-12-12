import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import bcrypt from "bcrypt";
import { Router, type Request, type Response, type NextFunction } from "express";
import { pool } from "../config/db.js";
import { optionalAuth, requireAuth } from "../middleware/auth.js";
import { developmentOtpCode, emailPattern, otpContact, otpDigest, otpPattern } from "../lib/otp.js";
import { logAppointmentConfirmationReminder } from "../jobs/appointmentConfirmation.js";
import { cancellationDeadlineError } from "../lib/appointmentCancellation.js";

export const appointmentsRouter = Router();
const idPattern = /^[1-9]\d*$/;
const isoPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;

type Service = { sucursal_id: number; duracion_min: number; buffer_min: number; precio_base: string; zona_horaria: string };
type Professional = { porcentaje_comision: string; activo: boolean };
type LocalTime = { day: number; minute: number; date: string };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

appointmentsRouter.get("/manage/:token", async (req: Request, res: Response, next: NextFunction) => {
  const token = req.params.token;
  if (typeof token !== "string" || !uuidPattern.test(token)) { res.status(400).json({ error: "Enlace inválido" }); return; }
  try {
    const result = await pool.query(`SELECT c.id, c.inicio_en, c.estado, c.estado_confirmacion,
      c.confirmacion_solicitada_en + INTERVAL '10 minutes' AS confirmacion_vence_en,
      s.nombre AS servicio, p.nombre AS profesional, b.zona_horaria
      FROM citas c JOIN servicios s ON s.id = c.servicio_id JOIN usuarios p ON p.id = c.profesional_id
      JOIN sucursales b ON b.id = c.sucursal_id WHERE c.token_gestion = $1`, [token]);
    if (!result.rows[0]) { res.status(404).json({ error: "Cita no encontrada" }); return; }
    res.json({ appointment: result.rows[0] });
  } catch (error) { next(error); }
});

async function confirmAsStaff(id: number, req: Request, res: Response): Promise<void> {
  if (req.user?.rol !== "admin" && req.user?.rol !== "recepcion") {
    res.status(403).json({ error: "Solo administración y recepción pueden confirmar manualmente." }); return;
  }

  const { rows } = await pool.query<{ vigente: boolean }>(`WITH cita AS MATERIALIZED (
    SELECT c.id, c.estado, c.estado_confirmacion, c.inicio_en FROM citas c
    JOIN usuarios u ON u.sucursal_id = c.sucursal_id AND u.id = $2 AND u.activo AND u.rol IN ('admin', 'recepcion')
    WHERE c.id = $1 FOR UPDATE OF c
  ), elegible AS MATERIALIZED (
    SELECT *, (estado IN ('pendiente', 'confirmada') AND inicio_en > clock_timestamp()) AS vigente FROM cita
  ), confirmada AS (
    UPDATE citas c SET estado = 'confirmada', estado_confirmacion = 'confirmada'
    FROM elegible e WHERE c.id = e.id AND e.vigente
      AND (e.estado <> 'confirmada' OR e.estado_confirmacion <> 'confirmada')
    RETURNING c.id, e.estado AS estado_anterior
  ), auditoria AS (
    INSERT INTO auditoria_citas (cita_id, actor_usuario_id, estado_anterior, estado_nuevo, motivo)
    SELECT id, $2, estado_anterior, 'confirmada', 'Confirmación manual por personal de la sucursal'
    FROM confirmada
  )
  SELECT vigente FROM elegible`, [id, req.user.id]);
  if (!rows[0]) { res.status(404).json({ error: "Cita no encontrada" }); return; }
  if (!rows[0].vigente) { res.status(409).json({ error: "Esta cita ya no se puede confirmar." }); return; }
  res.json({ appointment: { id, estado: "confirmada", estado_confirmacion: "confirmada" } });
}

appointmentsRouter.post("/:id/confirm", (req, res, next) => {
  // El enlace usa el token de gestión. La confirmación manual requiere una sesión autenticada.
  if (req.body?.token_gestion === undefined) return requireAuth(req, res, next);
  return optionalAuth(req, res, next);
}, async (req: Request, res: Response, next: NextFunction) => {
  const id = req.params.id;
  const { token_gestion } = req.body ?? {};
  if (typeof id !== "string" || !idPattern.test(id) || Number(id) > 2_147_483_647) {
    res.status(400).json({ error: "Datos de confirmación inválidos" }); return;
  }
  try {
    if (req.user && (req.user.rol !== "cliente" || token_gestion === undefined)) {
      await confirmAsStaff(Number(id), req, res); return;
    }
    if (typeof token_gestion !== "string" || !uuidPattern.test(token_gestion)) {
      res.status(400).json({ error: "Datos de confirmación inválidos" }); return;
    }
    // El plazo se comprueba después de bloquear la cita, incluso si otra operación la tenía bloqueada.
    const { rows } = await pool.query<{ estado: string; estado_confirmacion: string; solicitada: boolean; confirmada: boolean }>(`WITH cita AS MATERIALIZED (
      SELECT id, estado, estado_confirmacion, confirmacion_solicitada_en FROM citas
      WHERE id = $1 AND token_gestion = $2 FOR UPDATE
    ), confirmada AS (
      UPDATE citas c SET estado_confirmacion = 'confirmada' FROM cita
      WHERE c.id = cita.id AND cita.estado IN ('pendiente', 'confirmada')
        AND cita.estado_confirmacion = 'pendiente'
        AND cita.confirmacion_solicitada_en + INTERVAL '10 minutes' > clock_timestamp()
      RETURNING c.id
    )
    SELECT estado, estado_confirmacion, confirmacion_solicitada_en IS NOT NULL AS solicitada,
      EXISTS (SELECT 1 FROM confirmada) AS confirmada FROM cita`, [Number(id), token_gestion]);
    const appointment = rows[0];
    if (!appointment) { res.status(404).json({ error: "Cita no encontrada" }); return; }
    if (!["pendiente", "confirmada"].includes(appointment.estado)) {
      res.status(409).json({ error: "Esta cita ya no se puede confirmar." }); return;
    }
    if (!appointment.confirmada && appointment.estado_confirmacion !== "confirmada") {
      res.status(409).json({ error: appointment.solicitada
        ? "El plazo para confirmar tu cita ha vencido."
        : "El plazo para confirmar se abre 30 minutos antes de tu cita." }); return;
    }
    res.json({ appointment: { id: Number(id), estado_confirmacion: "confirmada" } });
  } catch (error) { next(error); }
});

appointmentsRouter.patch("/manage/:token/cancel", async (req: Request, res: Response, next: NextFunction) => {
  const token = req.params.token;
  if (typeof token !== "string" || !uuidPattern.test(token)) { res.status(400).json({ error: "Enlace inválido" }); return; }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<{ id: number; cliente_id: number | null; estado: string }>("SELECT id, cliente_id, estado FROM citas WHERE token_gestion = $1 FOR UPDATE", [token]);
    const current = result.rows[0];
    if (!current) { await client.query("ROLLBACK"); res.status(404).json({ error: "Cita no encontrada" }); return; }
    if (!["pendiente", "confirmada"].includes(current.estado)) { await client.query("ROLLBACK"); res.status(400).json({ error: "Esta cita ya no puede cancelarse" }); return; }
    const updated = await client.query(`UPDATE citas SET estado = 'cancelada' WHERE id = $1 AND inicio_en >= clock_timestamp() + INTERVAL '2 hours' RETURNING id, estado`, [current.id]);
    if (!updated.rowCount) { await client.query("ROLLBACK"); res.status(400).json({ error: cancellationDeadlineError }); return; }
    await client.query(`INSERT INTO auditoria_citas (cita_id, actor_usuario_id, estado_anterior, estado_nuevo, motivo)
      VALUES ($1, $2, $3, 'cancelada', 'Cancelación mediante enlace de gestión')`, [current.id, current.cliente_id, current.estado]);
    await client.query("COMMIT");
    res.json({ appointment: updated.rows[0] });
  } catch (error) { await client.query("ROLLBACK"); next(error); } finally { client.release(); }
});

appointmentsRouter.post("/", optionalAuth, async (req: Request, res: Response, next: NextFunction) => {
  const { service_id, professional_id, start_time, client_name, client_phone, client_email, consentimiento_recordatorio, otp_code } = req.body ?? {};
  if (!Number.isSafeInteger(service_id) || service_id < 1 || (professional_id !== null && professional_id !== undefined && (!Number.isSafeInteger(professional_id) || professional_id < 1)) || typeof start_time !== "string" || !isoPattern.test(start_time) || Number.isNaN(Date.parse(start_time))) {
    res.status(400).json({ error: "Datos de cita inválidos" }); return;
  }
  const guest = !req.user;
  if (req.user && req.user.rol !== "cliente") { res.status(403).json({ error: "Una cuenta de cliente es necesaria para reservar" }); return; }
  let name = guest && typeof client_name === "string" ? client_name.trim() : "";
  let bookingPhone = guest && typeof client_phone === "string" ? client_phone.trim() : null;
  const phone = otpContact(bookingPhone);
  const email = guest && typeof client_email === "string" ? client_email.trim().toLowerCase() : "";
  const contact = email || phone;
  if ((guest && (!name || name.length > 120 || !phone || phone.includes("@") ||
    (email && (email.length > 160 || !emailPattern.test(email))) ||
    (client_email != null && typeof client_email !== "string"))) ||
    (consentimiento_recordatorio !== undefined && typeof consentimiento_recordatorio !== "boolean")) {
    res.status(400).json({ error: "Datos del cliente inválidos" }); return;
  }
  if (guest && (typeof otp_code !== "string" || !otpPattern.test(otp_code))) {
    res.status(400).json({ error: "Ingresa el código de verificación de seis dígitos.", code: "OTP_REQUIRED" }); return;
  }
  // El OTP maestro solo omite la verificación del contacto al ejecutar el backend en desarrollo.
  const testOtp = developmentOtpCode();
  const useTestOtp = guest && testOtp !== undefined && otp_code === testOtp;
  const start = new Date(start_time);
  if (start.getTime() <= Date.now() || start.getUTCSeconds() !== 0 || start.getUTCMilliseconds() !== 0) {
    res.status(400).json({ error: "La hora de inicio debe ser futura y exacta al minuto" }); return;
  }
  const client = await pool.connect();
  let begun = false;
  try {
    await client.query("BEGIN"); begun = true;
    let otpId: string | undefined;
    if (guest && !useTestOtp) {
      const secret = process.env.JWT_SECRET;
      if (!secret) { await client.query("ROLLBACK"); begun = false; res.status(503).json({ error: "La verificación no está disponible." }); return; }
      // El bloqueo impide que dos reservas consuman el mismo código.
      const otpRow = (await client.query<{ id: string; codigo: string; disponible: boolean }>(
        `SELECT id, codigo, (NOT usado AND intentos < 5 AND expira_en > clock_timestamp()) AS disponible
         FROM otp_verificaciones WHERE contacto = $1 FOR UPDATE`, [contact])).rows[0];
      const valid = otpRow?.disponible && timingSafeEqual(Buffer.from(otpRow.codigo, "hex"), Buffer.from(otpDigest(contact!, otp_code, secret), "hex"));
      if (!valid) {
        if (otpRow?.disponible) await client.query("UPDATE otp_verificaciones SET intentos = intentos + 1 WHERE id = $1", [otpRow.id]);
        await client.query("COMMIT"); begun = false;
        res.status(400).json({ error: "Código inválido, vencido o ya utilizado.", code: "OTP_INVALID" }); return;
      }
      otpId = otpRow.id;
    }
    const serviceResult = await client.query<Service>("SELECT s.sucursal_id, s.duracion_min, s.buffer_min, s.precio_base, b.zona_horaria FROM servicios s JOIN sucursales b ON b.id = s.sucursal_id WHERE s.id = $1 AND s.activo AND b.activa", [service_id]);
    const service = serviceResult.rows[0];
    if (!service) { await client.query("ROLLBACK"); begun = false; res.status(404).json({ error: "Servicio no encontrado" }); return; }
    // El bloqueo de sucursal coordina reservas con nuevos cierres de agenda.
    await client.query("SELECT id FROM sucursales WHERE id = $1 FOR UPDATE", [service.sucursal_id]);
    const duration = service.duracion_min + service.buffer_min;
    const end = new Date(start.getTime() + duration * 60_000);
    const local = await client.query<LocalTime>(`SELECT EXTRACT(DOW FROM ($1::timestamptz AT TIME ZONE $2))::int AS day,
      (EXTRACT(HOUR FROM ($1::timestamptz AT TIME ZONE $2)) * 60 + EXTRACT(MINUTE FROM ($1::timestamptz AT TIME ZONE $2)))::int AS minute,
      TO_CHAR($1::timestamptz AT TIME ZONE $2, 'YYYY-MM-DD') AS date`, [start.toISOString(), service.zona_horaria]);
    const wall = local.rows[0]!;
    const candidates = await client.query<{ usuario_id: number }>(`SELECT p.usuario_id FROM perfiles_profesional p JOIN usuarios u ON u.id = p.usuario_id
      WHERE p.sucursal_id = $1 AND p.activo AND u.activo AND ($2::int IS NULL OR p.usuario_id = $2)
      ORDER BY p.usuario_id`, [service.sucursal_id, professional_id ?? null]);
    let chosenId: number | null = null;
    let commission: string | null = null;
    for (const candidate of candidates.rows) {
      // El bloqueo del profesional serializa reservas aun cuando no existen citas en el rango.
      const locked = await client.query<Professional>("SELECT porcentaje_comision, activo FROM perfiles_profesional WHERE usuario_id = $1 FOR UPDATE", [candidate.usuario_id]);
      if (!locked.rows[0]?.activo) continue;
      // La cuenta puede desactivarse después de consultar los candidatos.
      const account = await client.query("SELECT 1 FROM usuarios WHERE id = $1 AND activo", [candidate.usuario_id]);
      if (!account.rowCount) continue;
      const schedules = await client.query<{ start_min: number; end_min: number }>(`SELECT (EXTRACT(EPOCH FROM hora_inicio) / 60)::int AS start_min, (EXTRACT(EPOCH FROM hora_fin) / 60)::int AS end_min
        FROM horarios_profesional WHERE profesional_id = $1 AND dia_semana = $2`, [candidate.usuario_id, wall.day]);
      const scheduled = schedules.rows.some((schedule) => {
        const first = Number(schedule.start_min);
        return wall.minute >= first && wall.minute + duration <= Number(schedule.end_min) && (wall.minute - first) % duration === 0;
      });
      if (!scheduled) continue;
      const conflicts = await client.query<{ id: number }>(`SELECT c.id FROM citas c JOIN servicios s ON s.id = c.servicio_id
        WHERE c.profesional_id = $1 AND c.estado IN ('pendiente', 'confirmada', 'en_atencion')
          AND c.inicio_en < $3::timestamptz
          AND GREATEST(c.fin_en, c.inicio_en + make_interval(mins => c.duracion_aplicada_min + s.buffer_min)) > $2::timestamptz
        FOR UPDATE OF c`, [candidate.usuario_id, start.toISOString(), end.toISOString()]);
      if (process.env.NODE_ENV !== "production") console.log("Diagnóstico de solapamiento", { profesional_id: candidate.usuario_id, inicio_en: start.toISOString(), fin_con_buffer_en: end.toISOString(), citas_conflictivas: conflicts.rows.map((row) => row.id) });
      if (conflicts.rows.length > 0) continue;
      const blocked = await client.query<{ id: string }>(`SELECT id FROM bloqueos_agenda
        WHERE sucursal_id = $1 AND retirado_en IS NULL
          AND (profesional_id IS NULL OR profesional_id = $2)
          AND inicio_en < $4::timestamptz AND fin_en > $3::timestamptz
        LIMIT 1`, [service.sucursal_id, candidate.usuario_id, start.toISOString(), end.toISOString()]);
      if (blocked.rows.length > 0) continue;
      chosenId = candidate.usuario_id;
      commission = locked.rows[0].porcentaje_comision;
      break;
    }
    if (chosenId === null) { await client.query("ROLLBACK"); begun = false; res.status(409).json({ error: "Horario ya no disponible" }); return; }

    let clientId = req.user?.id;
    if (guest) {
      // Solo el canal verificado puede vincular la reserva a una cuenta.
      await client.query("SELECT pg_advisory_xact_lock($1, hashtext($2))", [email ? 74009 : 74008, contact]);
      const matches = await client.query<{ id: number; rol: string; activo: boolean }>(`SELECT id, rol, activo FROM usuarios
        WHERE ($1::text IS NOT NULL AND lower(email) = $1)
           OR ($2::text IS NOT NULL AND regexp_replace(telefono, '[^0-9]', '', 'g') = $2)
        FOR UPDATE`, [email || null, email ? null : phone]);
      if (matches.rows.length > 1 || matches.rows[0] && (matches.rows[0].rol !== "cliente" || !matches.rows[0].activo)) {
        await client.query("ROLLBACK"); begun = false; res.status(409).json({ error: "Datos de contacto asociados a otra cuenta" }); return;
      }
      if (matches.rows[0]) clientId = matches.rows[0].id;
      else {
        const passwordHash = await bcrypt.hash(randomBytes(32).toString("hex"), 12);
        const created = await client.query<{ id: number }>(`INSERT INTO usuarios (nombre, telefono, email, password_hash, rol)
          VALUES ($1, $2, $3, $4, 'cliente') RETURNING id`, [name, email ? null : bookingPhone, email || null, passwordHash]);
        clientId = created.rows[0]!.id;
      }
    } else {
      // La identidad y el contacto de una sesión autenticada proceden de la cuenta.
      const user = await client.query<{ nombre: string; telefono: string | null }>("SELECT nombre, telefono FROM usuarios WHERE id = $1 AND activo AND rol = 'cliente' FOR UPDATE", [clientId]);
      if (!user.rows[0]) { await client.query("ROLLBACK"); begun = false; res.status(401).json({ error: "Usuario no disponible" }); return; }
      name = user.rows[0].nombre;
      bookingPhone = user.rows[0].telefono;
    }
    if (otpId) {
      const consumed = await client.query("UPDATE otp_verificaciones SET usado = TRUE WHERE id = $1 AND expira_en > clock_timestamp()", [otpId]);
      if (!consumed.rowCount) {
        await client.query("ROLLBACK"); begun = false;
        res.status(400).json({ error: "El código venció. Solicita otro.", code: "OTP_INVALID" }); return;
      }
    }
    // Las reservas de última hora abren el plazo en la misma transacción de creación.
    const inserted = await client.query<{ id: number; recordatorio_enviado: boolean }>(`WITH solicitud AS (
      SELECT CASE WHEN $7::timestamptz <= statement_timestamp() + INTERVAL '30 minutes'
        THEN statement_timestamp() END AS solicitada_en
    )
    INSERT INTO citas (sucursal_id, cliente_id, cliente_nombre, cliente_telefono, profesional_id, servicio_id, inicio_en, fin_en, estado, precio_aplicado, duracion_aplicada_min, comision_pct_aplicado, token_gestion, consentimiento_recordatorio, recordatorio_enviado, confirmacion_solicitada_en)
      SELECT $1, $2, $3, $4, $5, $6, $7, $8, 'pendiente', $9, $10, $11, $12, $13, solicitada_en IS NOT NULL, solicitada_en FROM solicitud
      RETURNING id, sucursal_id, cliente_id, cliente_nombre, cliente_telefono, profesional_id, servicio_id, inicio_en, fin_en, estado, precio_aplicado, duracion_aplicada_min, comision_pct_aplicado, token_gestion, recordatorio_enviado`,
      [service.sucursal_id, clientId, name, bookingPhone, chosenId, service_id, start.toISOString(), end.toISOString(), service.precio_base, service.duracion_min, commission, randomUUID(), consentimiento_recordatorio === true]);
    await client.query("COMMIT"); begun = false;
    const appointment = inserted.rows[0]!;
    if (appointment.recordatorio_enviado) logAppointmentConfirmationReminder(appointment.id);
    res.status(201).json({ appointment });
  } catch (error) {
    if (begun) await client.query("ROLLBACK");
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") { res.status(409).json({ error: "Datos de contacto ya registrados" }); return; }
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
