import { randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { app } from "../src/index.js";
import { pool } from "../src/config/db.js";

const suffix = randomBytes(6).toString("hex");
let branchId: number;
let otherBranchId: number;
let serviceId: number;
let professionalId: number;
let staffId: number;
let clientId: number;
let token: string;
let clientToken: string;
const ids: number[] = [];

describe("estadísticas del panel", () => {
  beforeAll(async () => {
    process.env.JWT_SECRET ??= randomBytes(32).toString("hex");
    branchId = (await pool.query<{ id: number }>("INSERT INTO sucursales (nombre, zona_horaria) VALUES ($1, 'America/Caracas') RETURNING id", [`Stats ${suffix}`])).rows[0]!.id;
    otherBranchId = (await pool.query<{ id: number }>("INSERT INTO sucursales (nombre, zona_horaria) VALUES ($1, 'America/Caracas') RETURNING id", [`Otra ${suffix}`])).rows[0]!.id;
    serviceId = (await pool.query<{ id: number }>("INSERT INTO servicios (sucursal_id, nombre, duracion_min, precio_base) VALUES ($1, 'Corte', 30, 20) RETURNING id", [branchId])).rows[0]!.id;
    professionalId = (await pool.query<{ id: number }>("INSERT INTO usuarios (sucursal_id, nombre, rol) VALUES ($1, 'Barbero', 'profesional') RETURNING id", [branchId])).rows[0]!.id;
    await pool.query("INSERT INTO perfiles_profesional (usuario_id, sucursal_id) VALUES ($1, $2)", [professionalId, branchId]);
    staffId = (await pool.query<{ id: number }>("INSERT INTO usuarios (sucursal_id, nombre, rol) VALUES ($1, 'Recepción', 'recepcion') RETURNING id", [branchId])).rows[0]!.id;
    clientId = (await pool.query<{ id: number }>("INSERT INTO usuarios (sucursal_id, nombre, rol) VALUES ($1, 'Cliente', 'cliente') RETURNING id", [branchId])).rows[0]!.id;
    token = jwt.sign({ rol: "recepcion" }, process.env.JWT_SECRET!, { subject: String(staffId) });
    clientToken = jwt.sign({ rol: "cliente" }, process.env.JWT_SECRET!, { subject: String(clientId) });
  });

  afterAll(async () => {
    if (ids.length) await pool.query("DELETE FROM pagos WHERE cita_id = ANY($1::int[])", [ids]);
    if (ids.length) await pool.query("DELETE FROM citas WHERE id = ANY($1::int[])", [ids]);
    if (professionalId) await pool.query("DELETE FROM perfiles_profesional WHERE usuario_id = $1", [professionalId]);
    if (professionalId) await pool.query("DELETE FROM usuarios WHERE id = ANY($1::int[])", [[professionalId, staffId, clientId]]);
    if (serviceId) await pool.query("DELETE FROM servicios WHERE id = $1", [serviceId]);
    if (branchId) await pool.query("DELETE FROM sucursales WHERE id = ANY($1::int[])", [[branchId, otherBranchId]]);
    await pool.end();
  });

  it("exige staff y suma precios congelados de hoy por sucursal", async () => {
    expect((await request(app).get("/api/admin/stats/today")).status).toBe(401);
    expect((await request(app).get("/api/admin/stats/today").set("Authorization", `Bearer ${clientToken}`)).status).toBe(403);
    const today = (await pool.query<{ day: string }>("SELECT (NOW() AT TIME ZONE 'America/Caracas')::date::text AS day")).rows[0]!.day;
    for (const [day, state, price] of [[today, "pendiente", 12.5], [today, "en_atencion", 30], [today, "cancelada", 80], ["2020-01-01", "pendiente", 100]] as const) {
      const row = await pool.query<{ id: number }>(`INSERT INTO citas (sucursal_id, cliente_nombre, cliente_telefono, profesional_id, servicio_id, inicio_en, fin_en, estado, precio_aplicado, duracion_aplicada_min, comision_pct_aplicado)
        VALUES ($1, 'Prueba', '5551234567', $2, $3, $4::date + time '12:00', $4::date + time '12:30', $5, $6, 30, 45) RETURNING id`, [branchId, professionalId, serviceId, day, state, price]);
      ids.push(row.rows[0]!.id);
    }
    const response = await request(app).get("/api/admin/stats/today").set("Authorization", `Bearer ${token}`);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ total_citas_hoy: 3, citas_pendientes: 1, ingresos_estimados: "42.50" });
  });

  it("permite completar el cobro con el método de Pago Móvil", async () => {
    const appointmentId = ids[1]!;
    const response = await request(app).post(`/api/admin/appointments/${appointmentId}/pay`)
      .set("Authorization", `Bearer ${token}`).send({ metodo_pago: "transferencia", propina: 1.25 });
    expect(response.status).toBe(201);
    expect(response.body.appointment.estado).toBe("completada");
    const payment = await pool.query<{ metodo: string; monto: string; propina: string }>("SELECT metodo, monto, propina FROM pagos WHERE cita_id = $1", [appointmentId]);
    expect(payment.rows).toEqual([{ metodo: "transferencia", monto: "30.00", propina: "1.25" }]);
    expect((await request(app).post(`/api/admin/appointments/${appointmentId}/pay`).set("Authorization", `Bearer ${token}`).send({ metodo_pago: "transferencia", propina: 0 })).status).toBe(400);
  });
});
