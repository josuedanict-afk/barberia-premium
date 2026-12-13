import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { app } from "../src/index.js";
import { pool } from "../src/config/db.js";

const suffix = randomBytes(6).toString("hex");
const email = `${suffix}@example.test`;
let branchId: number;
let serviceId: number;
let professionalId: number;
let clientId: number;
let token: string;
let appointmentId: number;
let guestAppointmentId: number;
let guestId: number;
let completedId: number;
let replacementId: number;
let replacementClientId: number;
let testOtpAppointmentId: number;
const otpContacts: string[] = [];

async function issueCode(contact: string) {
  otpContacts.push(contact);
  const log = vi.spyOn(console, "log");
  try {
    const response = await request(app).post("/api/auth/send-otp").send({ contacto: contact });
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ generated: true, sent: false, expires_in: 600 });
    const code = log.mock.calls.find(([message]) => message === "CÓDIGO OTP: ")?.[1] as string;
    expect(code).toMatch(/^\d{6}$/);
    return code;
  } finally { log.mockRestore(); }
}

function futureTuesday(): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + ((2 - date.getUTCDay() + 7) % 7) + 7);
  return date.toISOString().slice(0, 10);
}

describe("reservas transaccionales", () => {
  beforeAll(async () => {
    process.env.JWT_SECRET ??= randomBytes(32).toString("hex");
    branchId = (await pool.query<{ id: number }>("INSERT INTO sucursales (nombre, zona_horaria) VALUES ($1, 'America/Caracas') RETURNING id", [`Reserva ${suffix}`])).rows[0]!.id;
    serviceId = (await pool.query<{ id: number }>("INSERT INTO servicios (sucursal_id, nombre, duracion_min, buffer_min, precio_base) VALUES ($1, $2, 30, 10, 20) RETURNING id", [branchId, `Corte ${suffix}`])).rows[0]!.id;
    professionalId = (await pool.query<{ id: number }>("INSERT INTO usuarios (sucursal_id, nombre, email, rol) VALUES ($1, 'Profesional', $2, 'profesional') RETURNING id", [branchId, `prof-${email}`])).rows[0]!.id;
    await pool.query("INSERT INTO perfiles_profesional (usuario_id, sucursal_id, porcentaje_comision) VALUES ($1, $2, 45)", [professionalId, branchId]);
    await pool.query("INSERT INTO horarios_profesional (profesional_id, dia_semana, hora_inicio, hora_fin) VALUES ($1, 2, '09:00', '18:00')", [professionalId]);
    const registered = await request(app).post("/api/auth/register").send({ nombre: "Cliente Reserva", email, telefono: "555" + randomBytes(5).readUIntBE(0, 5), password: "ClaveSegura123", consentimiento_datos: true });
    expect(registered.status).toBe(201);
    clientId = registered.body.user.id;
    const login = await request(app).post("/api/auth/login").send({ email, password: "ClaveSegura123" });
    expect(login.status).toBe(200);
    token = login.body.token;
  });

  afterAll(async () => {
    if (otpContacts.length) await pool.query("DELETE FROM otp_verificaciones WHERE contacto = ANY($1::text[])", [otpContacts]);
    if (appointmentId) await pool.query("DELETE FROM citas WHERE id = $1", [appointmentId]);
    if (guestAppointmentId) await pool.query("DELETE FROM citas WHERE id = $1", [guestAppointmentId]);
    if (replacementId) await pool.query("DELETE FROM citas WHERE id = $1", [replacementId]);
    if (testOtpAppointmentId) await pool.query("DELETE FROM citas WHERE id = $1", [testOtpAppointmentId]);
    if (completedId) await pool.query("DELETE FROM citas WHERE id = $1", [completedId]);
    if (professionalId) {
      await pool.query("DELETE FROM horarios_profesional WHERE profesional_id = $1", [professionalId]);
      await pool.query("DELETE FROM perfiles_profesional WHERE usuario_id = $1", [professionalId]);
    }
    const users = [clientId, professionalId, guestId, replacementClientId].filter(Boolean);
    if (users.length) await pool.query("DELETE FROM usuarios WHERE id = ANY($1::int[])", [users]);
    if (serviceId) await pool.query("DELETE FROM servicios WHERE id = $1", [serviceId]);
    if (branchId) await pool.query("DELETE FROM sucursales WHERE id = $1", [branchId]);
    await pool.end();
  });

  it("confirma una sola reserva entre dos solicitudes simultáneas", async () => {
    const start_time = `${futureTuesday()}T09:00:00-04:00`;
    const payload = { service_id: serviceId, professional_id: professionalId, start_time, client_name: "Nombre ajeno", client_phone: "0000000", client_email: { invalido: true } };
    const responses = await Promise.all([1, 2].map(() => request(app).post("/api/appointments").set("Authorization", `Bearer ${token}`).send(payload)));
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    const created = responses.find((response) => response.status === 201)!.body.appointment;
    appointmentId = created.id;
    expect(created.estado).toBe("pendiente");
    expect(created.cliente_id).toBe(clientId);
    expect(created.cliente_nombre).toBe("Cliente Reserva");
    expect(created.cliente_telefono).not.toBe(payload.client_phone);
    expect(created.duracion_aplicada_min).toBe(30);
    expect(Number(created.precio_aplicado)).toBe(20);
    expect(Number(created.comision_pct_aplicado)).toBe(45);
    expect(new Date(created.fin_en).getTime() - new Date(created.inicio_en).getTime()).toBe(40 * 60_000);
    expect(typeof created.token_gestion).toBe("string");
    const count = await pool.query<{ count: string }>("SELECT count(*) FROM citas WHERE profesional_id = $1 AND inicio_en = $2", [professionalId, start_time]);
    expect(Number(count.rows[0]!.count)).toBe(1);
    const viewed = await request(app).get(`/api/appointments/${appointmentId}`).set("Authorization", `Bearer ${token}`);
    expect(viewed.status).toBe(200);
    expect(viewed.body.appointment.id).toBe(appointmentId);
  });

  it("exige un OTP vigente vinculado al contacto y lo consume una sola vez", async () => {
    const payload = {
      service_id: serviceId, professional_id: null, start_time: `${futureTuesday()}T09:40:00-04:00`,
      client_name: "Invitado Prueba", client_phone: `555${randomBytes(5).readUIntBE(0, 5)}`, client_email: null,
    };
    const book = (data: object) => request(app).post("/api/appointments").send({ ...payload, ...data });
    expect((await book({})).body.code).toBe("OTP_REQUIRED");
    const otp_code = await issueCode(payload.client_phone);
    expect((await request(app).post("/api/auth/send-otp").send({ contacto: payload.client_phone })).status).toBe(429);
    expect((await book({ otp_code, client_email: `ajeno-${email}` })).body.code).toBe("OTP_INVALID");
    expect((await book({ otp_code: otp_code === "000001" ? "000002" : "000001" })).body.code).toBe("OTP_INVALID");
    await pool.query("UPDATE otp_verificaciones SET expira_en = NOW() - INTERVAL '1 second' WHERE contacto = $1", [payload.client_phone]);
    expect((await book({ otp_code })).body.code).toBe("OTP_INVALID");
    await pool.query("UPDATE otp_verificaciones SET expira_en = NOW() + INTERVAL '1 minute' WHERE contacto = $1", [payload.client_phone]);
    const responses = await Promise.all([book({ otp_code }), book({ otp_code, start_time: `${futureTuesday()}T11:00:00-04:00` })]);
    expect(responses.map(response => response.status).sort()).toEqual([201, 400]);
    const response = responses.find(result => result.status === 201)!;
    expect(response.status).toBe(201);
    guestAppointmentId = response.body.appointment.id;
    guestId = response.body.appointment.cliente_id;
    expect(response.body.appointment.profesional_id).toBe(professionalId);
    expect(response.body.appointment.estado).toBe("pendiente");
    const user = await pool.query<{ password_hash: string }>("SELECT password_hash FROM usuarios WHERE id = $1", [guestId]);
    expect(user.rows[0]?.password_hash).toMatch(/^\$2/);
  });

  it("libera el horario de una cita completada y bloquea la nueva cita activa", async () => {
    const start = `${futureTuesday()}T10:20:00-04:00`;
    completedId = (await pool.query<{ id: number }>(`INSERT INTO citas
      (sucursal_id, cliente_nombre, cliente_telefono, profesional_id, servicio_id, inicio_en, fin_en, estado, precio_aplicado, duracion_aplicada_min, comision_pct_aplicado)
      VALUES ($1, 'Cliente completado', '5551234000', $2, $3, $4, $5, 'completada', 20, 30, 45) RETURNING id`,
      [branchId, professionalId, serviceId, start, `${futureTuesday()}T10:50:00-04:00`])).rows[0]!.id;
    const availability = await request(app).get("/api/availability").query({ service_id: serviceId, date: futureTuesday(), professional_id: professionalId });
    expect(availability.status).toBe(200);
    expect(availability.body).toContain("10:20");
    const payload = { service_id: serviceId, professional_id: professionalId, start_time: start, client_name: "Nuevo cliente", client_phone: `555${randomBytes(5).readUIntBE(0, 5)}` };
    const otp_code = await issueCode(payload.client_phone);
    const booked = await request(app).post("/api/appointments").send({ ...payload, otp_code });
    expect(booked.status).toBe(201);
    replacementId = booked.body.appointment.id;
    replacementClientId = booked.body.appointment.cliente_id;
    const otherPhone = `555${randomBytes(5).readUIntBE(0, 5)}`;
    const otherCode = await issueCode(otherPhone);
    const duplicate = await request(app).post("/api/appointments").send({ ...payload, client_phone: otherPhone, otp_code: otherCode });
    expect(duplicate.status).toBe(409);
    const otp = await pool.query<{ usado: boolean }>("SELECT usado FROM otp_verificaciones WHERE contacto = $1", [otherPhone]);
    expect(otp.rows[0]?.usado).toBe(false);
  });

  it("permite reservar en producción sin proveedor ni OTP, sin vincular el correo de otra cuenta", async () => {
    const code = "000000";
    const phone = `555${randomBytes(5).readUIntBE(0, 5)}`;
    const book = () => request(app).post("/api/appointments").send({
      service_id: serviceId, professional_id: professionalId, start_time: `${futureTuesday()}T11:40:00-04:00`,
      client_name: "Invitado de prueba", client_phone: phone, client_email: email, otp_code: code,
      consentimiento_recordatorio: true,
    });
    vi.stubEnv("TEST_OTP_CODE", undefined);
    try {
      vi.stubEnv("NODE_ENV", "production");
      const issued = await request(app).post("/api/auth/send-otp").send({ contacto: phone });
      expect(issued.status).toBe(200);
      expect(issued.body).toEqual({ generated: true, sent: false, trial: true });
      vi.stubEnv("JWT_SECRET", undefined);
      const booked = await book();
      if (booked.status === 201) testOtpAppointmentId = booked.body.appointment.id;
      expect(booked.status).toBe(201);
      expect(booked.body.appointment).toMatchObject({ cliente_id: null, estado: "pendiente" });
      const saved = await pool.query("SELECT consentimiento_recordatorio FROM citas WHERE id = $1", [testOtpAppointmentId]);
      expect(saved.rows[0].consentimiento_recordatorio).toBe(false);
      expect((await pool.query("SELECT 1 FROM otp_verificaciones WHERE contacto = $1", [phone])).rowCount).toBe(0);
      expect((await book()).status).toBe(409);
    } finally { vi.unstubAllEnvs(); }
  });
});
