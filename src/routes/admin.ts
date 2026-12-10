import { Router, type ErrorRequestHandler, type NextFunction, type Request, type Response } from "express";
import { pool } from "../config/db.js";
import { cancellationDeadlineError } from "../lib/appointmentCancellation.js";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/rbac.js";
import { emailPattern, phonePattern } from "../lib/otp.js";

export const adminRouter = Router();
const transitions: Record<string, string[]> = {
  pendiente: ["confirmada", "cancelada"],
  confirmada: ["en_atencion", "cancelada", "no_asistio"],
  en_atencion: ["cancelada"],
};

// La agenda y el resumen cuentan la confirmación del cliente con el mismo criterio.
const awaitingConfirmation = `c.estado IN ('pendiente', 'confirmada')
  AND c.estado_confirmacion = 'pendiente' AND c.inicio_en > statement_timestamp()`;

adminRouter.get("/stats/today", requireAuth, requireRole(["admin", "recepcion", "profesional"]), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await pool.query<{ total_citas_hoy: number; citas_pendientes: number; ingresos_estimados: string }>(
      `SELECT COUNT(*)::int AS total_citas_hoy,
              COUNT(*) FILTER (WHERE ${awaitingConfirmation})::int AS citas_pendientes,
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
              c.inicio_en, c.fin_en, c.estado, c.estado_confirmacion, c.precio_aplicado, suc.zona_horaria,
              (c.inicio_en AT TIME ZONE suc.zona_horaria)::date::text AS fecha_local,
              (${awaitingConfirmation}) AS por_confirmar
       FROM citas c
       JOIN sucursales suc ON suc.id = c.sucursal_id
       JOIN servicios s ON s.id = c.servicio_id
       JOIN usuarios p ON p.id = c.profesional_id
       JOIN usuarios staff ON staff.id = $1
       WHERE c.sucursal_id = staff.sucursal_id
       ORDER BY c.inicio_en ASC, c.id ASC`,
      [req.user!.id],
    );
    res.json({ appointments: result.rows });
  } catch (error) { next(error); }
});

const profileError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) { next(error); return; }
  console.error("Error al validar el perfil de staff:", error);
  res.status(500).json({ error: "No se pudo consultar el perfil de staff." });
};

adminRouter.get("/profile", requireAuth, requireRole(["admin", "recepcion", "profesional"]), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const staff = req.user!;
    const result = await pool.query(`SELECT u.nombre, u.email, u.telefono, u.avatar_url, u.rol, s.nombre AS sucursal
      FROM usuarios u LEFT JOIN sucursales s ON s.id = u.sucursal_id
      WHERE u.id = $1 AND u.activo AND u.rol = $2`, [staff.id, staff.rol]);
    const user = result.rows[0];
    if (!user) { res.status(401).json({ error: "Sesión inválida" }); return; }
    res.set("Cache-Control", "no-store").json({ user });
  } catch (error) { next(error); }
}, profileError);

adminRouter.put("/profile", requireAuth, requireRole(["admin", "recepcion", "profesional"]), async (req: Request, res: Response, next: NextFunction) => {
  const { nombre, email, telefono } = req.body ?? {};
  const name = typeof nombre === "string" ? nombre.trim() : "";
  const address = typeof email === "string" ? email.trim().toLowerCase() : "";
  const phone = typeof telefono === "string" ? telefono.trim() : "";
  const phoneKey = phone.replace(/\D/g, "");
  if (!name || name.length > 120 || address.length > 160 || !emailPattern.test(address) ||
      (telefono != null && typeof telefono !== "string") ||
      (phone && (!phonePattern.test(phone) || phoneKey.length < 7))) {
    res.status(400).json({ error: "Revisa el nombre, el correo y el teléfono." }); return;
  }

  const staff = req.user!;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Se comparten los bloqueos de contacto con el registro y las reservas.
    if (phoneKey) await client.query("SELECT pg_advisory_xact_lock(74008, hashtext($1))", [phoneKey]);
    await client.query("SELECT pg_advisory_xact_lock(74009, hashtext($1))", [address]);
    const current = await client.query<{ telefono: string | null }>(
      "SELECT telefono FROM usuarios WHERE id = $1 AND activo AND rol = $2 FOR UPDATE", [staff.id, staff.rol]);
    if (!current.rows[0]) { await client.query("ROLLBACK"); res.status(401).json({ error: "Sesión inválida" }); return; }

    const newPhone = phoneKey && phoneKey !== current.rows[0].telefono?.replace(/\D/g, "") ? phoneKey : null;
    const duplicate = await client.query(`SELECT 1 FROM usuarios WHERE id <> $1 AND
      (lower(email) = $2 OR ($3::text IS NOT NULL AND regexp_replace(telefono, '[^0-9]', '', 'g') = $3)) LIMIT 1`,
      [staff.id, address, newPhone]);
    if (duplicate.rowCount) {
      await client.query("ROLLBACK");
      res.status(409).json({ error: "El correo o teléfono ya pertenece a otra cuenta." }); return;
    }
    const updated = await client.query(`UPDATE usuarios u SET nombre = $2, email = $3, telefono = $4
      WHERE u.id = $1 RETURNING u.nombre, u.email, u.telefono, u.avatar_url, u.rol,
        (SELECT nombre FROM sucursales WHERE id = u.sucursal_id) AS sucursal`,
      [staff.id, name, address, phone || null]);
    await client.query("COMMIT");
    res.set("Cache-Control", "no-store").json({ user: updated.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      res.status(409).json({ error: "El correo ya pertenece a otra cuenta." }); return;
    }
    next(error);
  } finally { client.release(); }
}, profileError);

adminRouter.get("/payments", requireAuth, requireRole(["admin", "recepcion"]), async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Los pagos sin cita también forman parte del historial de la sucursal.
    const result = await pool.query(`SELECT p.id, p.pagado_en, COALESCE(c.cliente_nombre, u.nombre) AS cliente,
      s.nombre AS servicio, p.metodo, p.monto, p.propina, p.moneda, b.zona_horaria
      FROM pagos p JOIN usuarios staff ON staff.sucursal_id = p.sucursal_id AND staff.id = $1
      JOIN sucursales b ON b.id = p.sucursal_id
      LEFT JOIN citas c ON c.id = p.cita_id AND c.sucursal_id = p.sucursal_id
      LEFT JOIN usuarios u ON u.id = c.cliente_id
      LEFT JOIN servicios s ON s.id = c.servicio_id
      ORDER BY p.pagado_en DESC, p.id DESC`, [req.user!.id]);
    res.json({ payments: result.rows });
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
    const updated = await client.query(`UPDATE citas SET estado = $1 WHERE id = $2
      AND ($1 <> 'cancelada' OR inicio_en >= clock_timestamp() + INTERVAL '2 hours')`, [nuevo_estado, id]);
    if (!updated.rowCount) {
      await client.query("ROLLBACK"); res.status(400).json({ error: cancellationDeadlineError }); return;
    }
    await client.query(`INSERT INTO auditoria_citas (cita_id, actor_usuario_id, estado_anterior, estado_nuevo, motivo)
      VALUES ($1, $2, $3, $4, $5)`, [id, req.user!.id, previous, nuevo_estado, reason || null]);
    await client.query("COMMIT");
    res.json({ appointment: { id, estado: nuevo_estado } });
  } catch (error) {
    await client.query("ROLLBACK");
    next(error);
  } finally { client.release(); }
});
