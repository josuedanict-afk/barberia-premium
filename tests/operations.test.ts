import { randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { app } from "../src/index.js";
import { pool } from "../src/config/db.js";
import { runReminders } from "../src/jobs/reminders.js";

const suffix = randomBytes(6).toString("hex");
let branchId: number, serviceId: number, professionalId: number, adminId: number, receptionId: number, clientId: number;
let adminToken: string, receptionToken: string, clientToken: string;
const appointmentIds: number[] = [];
const iso = (date: string, time: string) => `${date}T${time}:00-04:00`;
function nextTuesday() {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + ((2 - date.getUTCDay() + 7) % 7) + 7);
  return date.toISOString().slice(0, 10);
}

describe("operación diaria", () => {
  beforeAll(async () => {
    process.env.JWT_SECRET ??= randomBytes(32).toString("hex");
    branchId = (await pool.query<{ id: number }>("INSERT INTO sucursales (nombre, zona_horaria) VALUES ($1, 'America/Caracas') RETURNING id", [`Operación ${suffix}`])).rows[0]!.id;
    serviceId = (await pool.query<{ id: number }>("INSERT INTO servicios (sucursal_id, nombre, duracion_min, buffer_min, precio_base) VALUES ($1, 'Corte', 30, 0, 20) RETURNING id", [branchId])).rows[0]!.id;
    professionalId = (await pool.query<{ id: number }>("INSERT INTO usuarios (sucursal_id, nombre, rol) VALUES ($1, 'Barbero', 'profesional') RETURNING id", [branchId])).rows[0]!.id;
    await pool.query("INSERT INTO perfiles_profesional (usuario_id, sucursal_id) VALUES ($1, $2)", [professionalId, branchId]);
    await pool.query("INSERT INTO horarios_profesional (profesional_id, dia_semana, hora_inicio, hora_fin) VALUES ($1, 2, '09:00', '18:00')", [professionalId]);
    adminId = (await pool.query<{ id: number }>("INSERT INTO usuarios (sucursal_id, nombre, rol) VALUES ($1, 'Admin', 'admin') RETURNING id", [branchId])).rows[0]!.id;
    receptionId = (await pool.query<{ id: number }>("INSERT INTO usuarios (sucursal_id, nombre, rol) VALUES ($1, 'Recepción', 'recepcion') RETURNING id", [branchId])).rows[0]!.id;
    clientId = (await pool.query<{ id: number }>("INSERT INTO usuarios (sucursal_id, nombre, email, rol) VALUES ($1, 'Cliente', $2, 'cliente') RETURNING id", [branchId, `${suffix}@example.test`])).rows[0]!.id;
    adminToken = jwt.sign({ rol: "admin" }, process.env.JWT_SECRET!, { subject: String(adminId) });
    receptionToken = jwt.sign({ rol: "recepcion" }, process.env.JWT_SECRET!, { subject: String(receptionId) });
    clientToken = jwt.sign({ rol: "cliente" }, process.env.JWT_SECRET!, { subject: String(clientId) });
  });
  afterAll(async () => {
    await pool.query("DELETE FROM cierres_caja WHERE sucursal_id = $1", [branchId]);
    await pool.query("DELETE FROM pagos WHERE sucursal_id = $1", [branchId]);
    await pool.query("DELETE FROM bloqueos_agenda WHERE sucursal_id = $1", [branchId]);
    if (appointmentIds.length) await pool.query("DELETE FROM citas WHERE id = ANY($1::int[])", [appointmentIds]);
    await pool.query("DELETE FROM horarios_profesional WHERE profesional_id = $1", [professionalId]);
    await pool.query("DELETE FROM perfiles_profesional WHERE usuario_id = $1", [professionalId]);
    await pool.query("DELETE FROM usuarios WHERE id = ANY($1::int[])", [[professionalId, adminId, receptionId, clientId]]);
    await pool.query("DELETE FROM servicios WHERE id = $1", [serviceId]);
    await pool.query("DELETE FROM sucursales WHERE id = $1", [branchId]);
    await pool.end();
  });

  it("bloquea horarios y rechaza la reserva final, con autorización", async () => {
    const day = nextTuesday();
    expect((await request(app).post("/api/admin/blocks").set("Authorization", `Bearer ${clientToken}`).send({})).status).toBe(403);
    const block = await request(app).post("/api/admin/blocks").set("Authorization", `Bearer ${receptionToken}`).send({ inicio_en: iso(day, "09:00"), fin_en: iso(day, "09:30"), motivo: "Feriado" });
    expect(block.status).toBe(201);
    const availability = await request(app).get("/api/availability").query({ service_id: serviceId, professional_id: professionalId, date: day });
    expect(availability.body).not.toContain("09:00");
    const booking = await request(app).post("/api/appointments").set("Authorization", `Bearer ${clientToken}`).send({ service_id: serviceId, professional_id: professionalId, start_time: iso(day, "09:00"), client_name: "Cliente", client_phone: "5551234567" });
    expect(booking.status).toBe(409);
    expect((await request(app).delete(`/api/admin/blocks/${block.body.block.id}`).set("Authorization", `Bearer ${receptionToken}`)).status).toBe(200);
  });

  it("resume pagos por método y cierra caja una sola vez", async () => {
    const day = (await pool.query<{ date: string }>("SELECT (NOW() AT TIME ZONE 'America/Caracas')::date::text AS date")).rows[0]!.date;
    await pool.query("INSERT INTO pagos (sucursal_id, monto, propina, metodo) VALUES ($1, 20, 2, 'efectivo'), ($1, 30, 1, 'tarjeta')", [branchId]);
    const summary = await request(app).get(`/api/admin/cash/${day}`).set("Authorization", `Bearer ${receptionToken}`);
    expect(summary.status).toBe(200);
    expect(summary.body.total_cobrado).toBe("53.00");
    expect(summary.body.efectivo_esperado).toBe("22.00");
    expect((await request(app).post(`/api/admin/cash/${day}/close`).set("Authorization", `Bearer ${receptionToken}`).send({ efectivo_contado: "19.50" })).status).toBe(403);
    const closed = await request(app).post(`/api/admin/cash/${day}/close`).set("Authorization", `Bearer ${adminToken}`).send({ efectivo_contado: "21.50" });
    expect(closed.status).toBe(201);
    expect(closed.body.closure.diferencia).toBe("-0.50");
    expect((await request(app).post(`/api/admin/cash/${day}/close`).set("Authorization", `Bearer ${adminToken}`).send({ efectivo_contado: "20.00" })).status).toBe(409);
    const appointment = await pool.query<{ id: number }>(`INSERT INTO citas (sucursal_id, cliente_nombre, cliente_telefono, profesional_id, servicio_id, inicio_en, fin_en, estado, precio_aplicado, duracion_aplicada_min, comision_pct_aplicado)
      VALUES ($1, 'Cliente', '5551234567', $2, $3, NOW(), NOW() + INTERVAL '30 minutes', 'en_atencion', 20, 30, 45) RETURNING id`, [branchId, professionalId, serviceId]);
    appointmentIds.push(appointment.rows[0]!.id);
    expect((await request(app).post(`/api/admin/appointments/${appointment.rows[0]!.id}/pay`).set("Authorization", `Bearer ${adminToken}`).send({ metodo_pago: "efectivo", propina: 0 })).status).toBe(409);
  });

  it("prepara un recordatorio único y omite uno al cancelar", async () => {
    const start = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + 30 * 60_000);
    const row = await pool.query<{ id: number }>(`INSERT INTO citas (sucursal_id, cliente_id, cliente_nombre, cliente_telefono, profesional_id, servicio_id, inicio_en, fin_en, estado, precio_aplicado, duracion_aplicada_min, comision_pct_aplicado, consentimiento_recordatorio)
      VALUES ($1, $2, 'Cliente', '5551234567', $3, $4, $5, $6, 'confirmada', 20, 30, 45, TRUE) RETURNING id`, [branchId, clientId, professionalId, serviceId, start, end]);
    appointmentIds.push(row.rows[0]!.id);
    await runReminders(); await runReminders();
    const before = await pool.query<{ canal: string; estado: string }>("SELECT canal, estado FROM recordatorios_citas WHERE cita_id = $1 ORDER BY canal", [row.rows[0]!.id]);
    expect(before.rows).toEqual([{ canal: "email", estado: "pendiente" }, { canal: "whatsapp", estado: "pendiente" }]);
    await pool.query("UPDATE citas SET estado = 'cancelada' WHERE id = $1", [row.rows[0]!.id]);
    await runReminders();
    const after = await pool.query<{ estado: string }>("SELECT estado FROM recordatorios_citas WHERE cita_id = $1", [row.rows[0]!.id]);
    expect(after.rows.every((item) => item.estado === "omitido")).toBe(true);
  });

  it("envía email una sola vez y registra el identificador del proveedor", async () => {
    const start = new Date(Date.now() + 24 * 60 * 60 * 1000 - 60_000);
    const row = await pool.query<{ id: number }>(`INSERT INTO citas (sucursal_id, cliente_id, cliente_nombre, cliente_telefono, profesional_id, servicio_id, inicio_en, fin_en, estado, precio_aplicado, duracion_aplicada_min, comision_pct_aplicado, consentimiento_recordatorio)
      VALUES ($1, $2, 'Cliente', NULL, $3, $4, $5, $5::timestamptz + INTERVAL '30 minutes', 'confirmada', 20, 30, 45, TRUE) RETURNING id`, [branchId, clientId, professionalId, serviceId, start]);
    appointmentIds.push(row.rows[0]!.id);
    process.env.RESEND_API_KEY = "clave-de-prueba";
    process.env.REMINDER_FROM_EMAIL = "test@example.test";
    process.env.PUBLIC_APP_URL = "https://example.test";
    const sender = vi.spyOn(globalThis, "fetch").mockResolvedValue({ ok: true, json: async () => ({ id: "envio-prueba" }) } as Response);
    try {
      await runReminders(); await runReminders();
      expect(sender).toHaveBeenCalledTimes(1);
      const result = await pool.query<{ estado: string; proveedor_id: string; intentos: number }>("SELECT estado, proveedor_id, intentos FROM recordatorios_citas WHERE cita_id = $1", [row.rows[0]!.id]);
      expect(result.rows).toEqual([{ estado: "enviado", proveedor_id: "envio-prueba", intentos: 1 }]);
    } finally {
      sender.mockRestore();
      delete process.env.RESEND_API_KEY;
      delete process.env.REMINDER_FROM_EMAIL;
      delete process.env.PUBLIC_APP_URL;
    }
  });

  it("permite gestionar una reserva invitada mediante su token sin exponer contacto", async () => {
    const row = await pool.query<{ id: number; token_gestion: string }>(`INSERT INTO citas (sucursal_id, cliente_nombre, cliente_telefono, profesional_id, servicio_id, inicio_en, fin_en, estado, precio_aplicado, duracion_aplicada_min, comision_pct_aplicado)
      VALUES ($1, 'Invitado', '5551234567', $2, $3, NOW() + INTERVAL '1 day', NOW() + INTERVAL '1 day 30 minutes', 'confirmada', 20, 30, 45) RETURNING id, token_gestion`, [branchId, professionalId, serviceId]);
    appointmentIds.push(row.rows[0]!.id);
    const url = `/api/appointments/manage/${row.rows[0]!.token_gestion}`;
    const viewed = await request(app).get(url);
    expect(viewed.status).toBe(200);
    expect(Object.keys(viewed.body.appointment).sort()).toEqual(["confirmacion_vence_en", "estado", "estado_confirmacion", "id", "inicio_en", "profesional", "servicio", "zona_horaria"]);
    expect(viewed.body.appointment.estado_confirmacion).toBe("pendiente");
    expect(viewed.body.appointment.confirmacion_vence_en).toBeNull();
    expect((await request(app).patch(`${url}/cancel`)).status).toBe(200);
    expect((await request(app).patch(`${url}/cancel`)).status).toBe(400);
    expect((await request(app).get("/api/appointments/manage/00000000-0000-0000-0000-000000000000")).status).toBe(404);
  });

  it("aplica el mismo plazo en el panel y el enlace de gestión", async () => {
    const { rows } = await pool.query<{ id: number; token_gestion: string }>(`INSERT INTO citas
      (sucursal_id, cliente_nombre, profesional_id, servicio_id, inicio_en, fin_en, precio_aplicado, duracion_aplicada_min, comision_pct_aplicado)
      VALUES ($1, 'Cliente', $2, $3, NOW() + INTERVAL '119 minutes', NOW() + INTERVAL '149 minutes', 20, 30, 45)
      RETURNING id, token_gestion`, [branchId, professionalId, serviceId]);
    const { id, token_gestion } = rows[0]!;
    appointmentIds.push(id);
    const adminCancel = () => request(app).patch(`/api/admin/appointments/${id}/status`)
      .set("Authorization", `Bearer ${adminToken}`).send({ nuevo_estado: "cancelada" });
    const late = await adminCancel();
    const manage = await request(app).patch(`/api/appointments/manage/${token_gestion}/cancel`);
    expect(late.status).toBe(400);
    expect(manage.status).toBe(400);
    expect(late.body).toEqual({ error: "No puedes cancelar con menos de 2 horas de anticipación. Por favor, comunícate directamente con la barbería." });
    expect(manage.body).toEqual(late.body);
    expect((await pool.query("SELECT 1 FROM auditoria_citas WHERE cita_id = $1", [id])).rowCount).toBe(0);
    await pool.query("UPDATE citas SET inicio_en = NOW() + INTERVAL '121 minutes', fin_en = NOW() + INTERVAL '151 minutes' WHERE id = $1", [id]);
    expect((await adminCancel()).status).toBe(200);
  });

  it("confirma sin PIN con administración o recepción de la misma sucursal", async () => {
    const { rows } = await pool.query<{ id: number }>(`INSERT INTO citas
      (sucursal_id, cliente_nombre, profesional_id, servicio_id, inicio_en, fin_en, precio_aplicado, duracion_aplicada_min, comision_pct_aplicado)
      SELECT $1, 'Cliente', $2, $3, NOW() + espera, NOW() + espera + INTERVAL '30 minutes', 20, 30, 45
      FROM (VALUES (INTERVAL '1 day'), (INTERVAL '2 days')) AS citas(espera) RETURNING id`,
      [branchId, professionalId, serviceId]);
    const adminAppointment = rows[0]!.id;
    const receptionAppointment = rows[1]!.id;
    appointmentIds.push(adminAppointment, receptionAppointment);
    const otherId = (await pool.query<{ id: number }>("INSERT INTO usuarios (nombre, rol) VALUES ('Admin sin sucursal', 'admin') RETURNING id")).rows[0]!.id;
    vi.stubEnv("ADMIN_SECRET_CODE", undefined);
    try {
      const confirm = (id: number, token: string) => request(app).post(`/api/appointments/${id}/confirm`)
        .set("Authorization", `Bearer ${token}`);
      const otherToken = jwt.sign({ rol: "admin" }, process.env.JWT_SECRET!, { subject: String(otherId) });
      const professionalToken = jwt.sign({ rol: "profesional" }, process.env.JWT_SECRET!, { subject: String(professionalId) });
      expect((await request(app).post(`/api/appointments/${adminAppointment}/confirm`)).status).toBe(401);
      expect((await confirm(adminAppointment, clientToken)).status).toBe(403);
      expect((await confirm(adminAppointment, professionalToken)).status).toBe(403);
      expect((await confirm(adminAppointment, otherToken)).status).toBe(404);

      for (const [id, token, actor] of [[adminAppointment, adminToken, adminId], [receptionAppointment, receptionToken, receptionId]] as const) {
        const confirmed = await confirm(id, token);
        expect(confirmed.status).toBe(200);
        expect(confirmed.body.appointment).toEqual({ id, estado: "confirmada", estado_confirmacion: "confirmada" });
        expect((await confirm(id, token)).status).toBe(200);
        const audit = await pool.query("SELECT actor_usuario_id, estado_anterior, estado_nuevo FROM auditoria_citas WHERE cita_id = $1", [id]);
        expect(audit.rows).toEqual([{ actor_usuario_id: actor, estado_anterior: "pendiente", estado_nuevo: "confirmada" }]);
      }
      await pool.query("UPDATE citas SET estado = 'cancelada' WHERE id = $1", [adminAppointment]);
      expect((await confirm(adminAppointment, adminToken)).status).toBe(409);
    } finally {
      vi.unstubAllEnvs();
      await pool.query("DELETE FROM usuarios WHERE id = $1", [otherId]);
    }
  });

  it("aísla los bloqueos y la caja entre sucursales", async () => {
    const otherBranch = (await pool.query<{ id: number }>("INSERT INTO sucursales (nombre) VALUES ($1) RETURNING id", [`Aislada ${suffix}`])).rows[0]!.id;
    const otherStaff = (await pool.query<{ id: number }>("INSERT INTO usuarios (sucursal_id, nombre, rol) VALUES ($1, 'Otro admin', 'admin') RETURNING id", [otherBranch])).rows[0]!.id;
    const otherToken = jwt.sign({ rol: "admin" }, process.env.JWT_SECRET!, { subject: String(otherStaff) });
    try {
      const blocks = await request(app).get("/api/admin/blocks").set("Authorization", `Bearer ${otherToken}`);
      expect(blocks.status).toBe(200);
      expect(blocks.body.blocks).toEqual([]);
      const date = (await pool.query<{ date: string }>("SELECT (NOW() AT TIME ZONE 'America/Caracas')::date::text AS date")).rows[0]!.date;
      const cash = await request(app).get(`/api/admin/cash/${date}`).set("Authorization", `Bearer ${otherToken}`);
      expect(cash.status).toBe(200);
      expect(cash.body.total_cobrado).toBe("0.00");
      expect(cash.body.closure).toBeNull();
    } finally {
      await pool.query("DELETE FROM usuarios WHERE id = $1", [otherStaff]);
      await pool.query("DELETE FROM sucursales WHERE id = $1", [otherBranch]);
    }
  });
});
