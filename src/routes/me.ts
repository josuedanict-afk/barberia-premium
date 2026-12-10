import { Router, type NextFunction, type Request, type Response } from "express";
import { pool } from "../config/db.js";
import { cancellationDeadlineError } from "../lib/appointmentCancellation.js";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/rbac.js";
import { phonePattern } from "../lib/otp.js";

export const meRouter = Router();
const appointmentIdPattern = /^[1-9]\d*$/;
const editable = ["nombre", "telefono", "preferencia_atencion", "alergias_notas", "fecha_nacimiento"];
const clientOnly = requireRole(["cliente"]);
const readProfile = `SELECT u.nombre, u.email, u.telefono, u.avatar_url, p.preferencia_atencion, p.alergias_notas,
    TO_CHAR(p.fecha_nacimiento, 'YYYY-MM-DD') AS fecha_nacimiento
  FROM usuarios u LEFT JOIN perfiles_cliente p ON p.usuario_id = u.id
  WHERE u.id = $1 AND u.activo AND u.rol = 'cliente'`;

function validBirthDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return false;
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Caracas", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts();
  return value <= ["year", "month", "day"].map(type => parts.find(part => part.type === type)?.value).join("-");
}

meRouter.get("/profile", requireAuth, clientOnly, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await pool.query(readProfile, [req.user!.id]);
    if (!rows[0]) { res.status(401).json({ error: "Tu sesión terminó." }); return; }
    res.set("Cache-Control", "no-store").json({ profile: rows[0] });
  } catch (error) { next(error); }
});

meRouter.put("/profile", requireAuth, clientOnly, async (req: Request, res: Response, next: NextFunction) => {
  const body: unknown = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    res.status(400).json({ error: "Envía los datos que quieres actualizar." }); return;
  }
  const changes = Object.entries(body);
  if (!changes.length || changes.some(([key, value]) => !editable.includes(key) || (value !== null && typeof value !== "string"))) {
    res.status(400).json({ error: "Solo puedes editar los campos de tu perfil y pasaporte." }); return;
  }
  const fields = new Map(changes.map(([key, value]) => [key, typeof value === "string" ? value.trim() || null : null]));
  const name = fields.get("nombre") ?? null;
  const phone = fields.get("telefono") ?? null;
  const preference = fields.get("preferencia_atencion") ?? null;
  const notes = fields.get("alergias_notas") ?? null;
  const birth = fields.get("fecha_nacimiento") ?? null;
  const phoneKey = phone?.replace(/\D/g, "") ?? null;
  if ((fields.has("nombre") && (!name || name.length > 120)) ||
      (phone && (!phonePattern.test(phone) || (phoneKey?.length ?? 0) < 7)) ||
      (preference && preference.length > 120) || (notes && notes.length > 1000) ||
      (birth && !validBirthDate(birth))) {
    res.status(400).json({ error: "Revisa los datos y la fecha de nacimiento." }); return;
  }

  const id = req.user!.id;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // El mismo bloqueo de teléfono coordina cambios con registros y reservas.
    if (phoneKey) await client.query("SELECT pg_advisory_xact_lock(74008, hashtext($1))", [phoneKey]);
    const { rows } = await client.query<{ telefono: string | null }>(
      "SELECT telefono FROM usuarios WHERE id = $1 AND activo AND rol = 'cliente' FOR UPDATE", [id]);
    if (!rows[0]) { await client.query("ROLLBACK"); res.status(401).json({ error: "Tu sesión terminó." }); return; }
    if (phoneKey && phoneKey !== rows[0].telefono?.replace(/\D/g, "")) {
      const duplicate = await client.query(`SELECT 1 FROM usuarios WHERE id <> $1
        AND regexp_replace(telefono, '[^0-9]', '', 'g') = $2 LIMIT 1`, [id, phoneKey]);
      if (duplicate.rowCount) { await client.query("ROLLBACK"); res.status(409).json({ error: "El teléfono ya pertenece a otra cuenta." }); return; }
    }
    if (fields.has("nombre") || fields.has("telefono")) {
      await client.query(`UPDATE usuarios SET nombre = COALESCE($2, nombre),
        telefono = CASE WHEN $3 THEN $4 ELSE telefono END WHERE id = $1`, [id, name, fields.has("telefono"), phone]);
    }
    // Los campos omitidos conservan sus valores, incluso al guardar desde otra pestaña.
    if (fields.has("preferencia_atencion") || fields.has("alergias_notas") || fields.has("fecha_nacimiento")) {
      await client.query(`INSERT INTO perfiles_cliente (usuario_id, preferencia_atencion, alergias_notas, fecha_nacimiento)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (usuario_id) DO UPDATE SET
          preferencia_atencion = CASE WHEN $5 THEN EXCLUDED.preferencia_atencion ELSE perfiles_cliente.preferencia_atencion END,
          alergias_notas = CASE WHEN $6 THEN EXCLUDED.alergias_notas ELSE perfiles_cliente.alergias_notas END,
          fecha_nacimiento = CASE WHEN $7 THEN EXCLUDED.fecha_nacimiento ELSE perfiles_cliente.fecha_nacimiento END`,
        [id, preference, notes, birth, fields.has("preferencia_atencion"), fields.has("alergias_notas"), fields.has("fecha_nacimiento")]);
    }
    const profile = (await client.query(readProfile, [id])).rows[0];
    await client.query("COMMIT");
    res.set("Cache-Control", "no-store").json({ profile });
  } catch (error) {
    await client.query("ROLLBACK");
    next(error);
  } finally { client.release(); }
});

meRouter.get("/appointments", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  if (req.user?.rol !== "cliente") { res.status(403).json({ error: "Solo los clientes pueden consultar sus citas" }); return; }
  try {
    const result = await pool.query(`SELECT c.id, c.inicio_en, c.fin_en, c.estado, c.servicio_id, c.profesional_id,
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
    const result = await client.query<{ id: number; estado: string }>(
      "SELECT id, estado FROM citas WHERE id = $1 AND cliente_id = $2 FOR UPDATE",
      [Number(idText), req.user.id],
    );
    const appointment = result.rows[0];
    if (!appointment) { await client.query("ROLLBACK"); begun = false; res.status(404).json({ error: "Cita no encontrada en tu cuenta" }); return; }
    if (!["pendiente", "confirmada"].includes(appointment.estado)) {
      await client.query("ROLLBACK"); begun = false; res.status(400).json({ error: "Solo puedes cancelar citas pendientes o confirmadas" }); return;
    }
    const updated = await client.query<{ id: number; estado: string }>(`UPDATE citas SET estado = 'cancelada'
      WHERE id = $1 AND inicio_en >= clock_timestamp() + INTERVAL '2 hours'
      RETURNING id, estado`, [appointment.id]);
    if (!updated.rows[0]) {
      await client.query("ROLLBACK"); begun = false; res.status(400).json({ error: cancellationDeadlineError }); return;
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
