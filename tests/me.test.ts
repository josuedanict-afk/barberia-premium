import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { app } from "../src/index.js";
import { pool } from "../src/config/db.js";

const suffix = randomBytes(6).toString("hex");
let branchId: number;
let serviceId: number;
let professionalId: number;
let clientId: number;
let otherId: number;
let token: string;
let otherToken: string;
const appointmentIds: number[] = [];

async function createAppointment(hoursUntil: number, estado = "pendiente") {
  const start = new Date(Date.now() + hoursUntil * 60 * 60 * 1000);
  const end = new Date(start.getTime() + 30 * 60 * 1000);
  const result = await pool.query<{ id: number }>(`INSERT INTO citas
    (sucursal_id, cliente_id, cliente_nombre, cliente_telefono, profesional_id, servicio_id, inicio_en, fin_en, estado, precio_aplicado, duracion_aplicada_min, comision_pct_aplicado)
    VALUES ($1, $2, 'Cliente Prueba', '5551234567', $3, $4, $5, $6, $7, 20, 30, 45) RETURNING id`,
    [branchId, clientId, professionalId, serviceId, start, end, estado]);
  const id = result.rows[0]!.id;
  appointmentIds.push(id);
  return id;
}

describe("citas privadas y cancelación del cliente", () => {
  beforeAll(async () => {
    process.env.JWT_SECRET ??= randomBytes(32).toString("hex");
    branchId = (await pool.query<{ id: number }>("INSERT INTO sucursales (nombre) VALUES ($1) RETURNING id", [`Portal ${suffix}`])).rows[0]!.id;
    serviceId = (await pool.query<{ id: number }>("INSERT INTO servicios (sucursal_id, nombre, duracion_min, precio_base) VALUES ($1, 'Corte', 30, 20) RETURNING id", [branchId])).rows[0]!.id;
    professionalId = (await pool.query<{ id: number }>("INSERT INTO usuarios (sucursal_id, nombre, rol) VALUES ($1, 'Barbero Prueba', 'profesional') RETURNING id", [branchId])).rows[0]!.id;
    await pool.query("INSERT INTO perfiles_profesional (usuario_id, sucursal_id) VALUES ($1, $2)", [professionalId, branchId]);
    const register = await request(app).post("/api/auth/register").send({ nombre: "Cliente Prueba", email: `${suffix}@example.test`, password: "ClaveSegura123", consentimiento_datos: true });
    clientId = register.body.user.id;
    const other = await request(app).post("/api/auth/register").send({ nombre: "Otro Cliente", email: `otro-${suffix}@example.test`, password: "ClaveSegura123", consentimiento_datos: true });
    otherId = other.body.user.id;
    token = (await request(app).post("/api/auth/login").send({ email: `${suffix}@example.test`, password: "ClaveSegura123" })).body.token;
    otherToken = (await request(app).post("/api/auth/login").send({ email: `otro-${suffix}@example.test`, password: "ClaveSegura123" })).body.token;
  });

  afterAll(async () => {
    if (appointmentIds.length) await pool.query("DELETE FROM citas WHERE id = ANY($1::int[])", [appointmentIds]);
    if (professionalId) await pool.query("DELETE FROM perfiles_profesional WHERE usuario_id = $1", [professionalId]);
    if (clientId || otherId || professionalId) await pool.query("DELETE FROM usuarios WHERE id = ANY($1::int[])", [[clientId, otherId, professionalId].filter(Boolean)]);
    if (serviceId) await pool.query("DELETE FROM servicios WHERE id = $1", [serviceId]);
    if (branchId) await pool.query("DELETE FROM sucursales WHERE id = $1", [branchId]);
    await pool.end();
  });

  it("protege la lista y cancela solo la cita propia con más de dos horas", async () => {
    const id = await createAppointment(4);
    expect((await request(app).get("/api/me/appointments")).status).toBe(401);
    const own = await request(app).get("/api/me/appointments").set("Authorization", `Bearer ${token}`);
    expect(own.status).toBe(200);
    expect(own.body.appointments.some((item: { id: number }) => item.id === id)).toBe(true);
    const other = await request(app).get("/api/me/appointments").set("Authorization", `Bearer ${otherToken}`);
    expect(other.body.appointments.some((item: { id: number }) => item.id === id)).toBe(false);
    expect((await request(app).patch(`/api/me/appointments/${id}/cancel`).set("Authorization", `Bearer ${otherToken}`)).status).toBe(404);
    const cancelled = await request(app).patch(`/api/me/appointments/${id}/cancel`).set("Authorization", `Bearer ${token}`);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.appointment.estado).toBe("cancelada");
    const audit = await pool.query<{ actor_usuario_id: number; estado_anterior: string; estado_nuevo: string }>("SELECT actor_usuario_id, estado_anterior, estado_nuevo FROM auditoria_citas WHERE cita_id = $1", [id]);
    expect(audit.rows).toMatchObject([{ actor_usuario_id: clientId, estado_anterior: "pendiente", estado_nuevo: "cancelada" }]);
    expect((await request(app).patch(`/api/me/appointments/${id}/cancel`).set("Authorization", `Bearer ${token}`)).status).toBe(400);
  });

  it("rechaza cancelaciones tardías y estados terminales", async () => {
    const soon = await createAppointment(1);
    const completed = await createAppointment(5, "completada");
    const late = await request(app).patch(`/api/me/appointments/${soon}/cancel`).set("Authorization", `Bearer ${token}`);
    expect(late.status).toBe(400);
    expect(late.body.error).toMatch(/2 horas/);
    expect((await request(app).patch(`/api/me/appointments/${completed}/cancel`).set("Authorization", `Bearer ${token}`)).status).toBe(400);
    const state = await pool.query<{ estado: string }>("SELECT estado FROM citas WHERE id = $1", [soon]);
    expect(state.rows[0]?.estado).toBe("pendiente");
  });
});
