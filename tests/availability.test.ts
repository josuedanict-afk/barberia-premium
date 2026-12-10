import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { app } from "../src/index.js";
import { pool } from "../src/config/db.js";

const suffix = randomBytes(6).toString("hex");
const date = "2026-12-01";
let branchId: number;
let serviceId: number;
let professionalId: number;
let appointmentId: number;

describe("disponibilidad", () => {
  beforeAll(async () => {
    branchId = (await pool.query<{ id: number }>("INSERT INTO sucursales (nombre, zona_horaria) VALUES ($1, $2) RETURNING id", [`Prueba ${suffix}`, "America/Caracas"])).rows[0]!.id;
    serviceId = (await pool.query<{ id: number }>("INSERT INTO servicios (sucursal_id, nombre, duracion_min, buffer_min, precio_base) VALUES ($1, $2, 30, 10, 20) RETURNING id", [branchId, `Corte ${suffix}`])).rows[0]!.id;
    professionalId = (await pool.query<{ id: number }>("INSERT INTO usuarios (sucursal_id, nombre, email, rol) VALUES ($1, $2, $3, 'profesional') RETURNING id", [branchId, "Profesional Prueba", `${suffix}@example.test`])).rows[0]!.id;
    await pool.query("INSERT INTO perfiles_profesional (usuario_id, sucursal_id) VALUES ($1, $2)", [professionalId, branchId]);
    await pool.query("INSERT INTO horarios_profesional (profesional_id, dia_semana, hora_inicio, hora_fin) VALUES ($1, 2, '09:00', '11:00')", [professionalId]);
  });

  afterAll(async () => {
    if (appointmentId) await pool.query("DELETE FROM citas WHERE id = $1", [appointmentId]);
    if (professionalId) {
      await pool.query("DELETE FROM horarios_profesional WHERE profesional_id = $1", [professionalId]);
      await pool.query("DELETE FROM perfiles_profesional WHERE usuario_id = $1", [professionalId]);
      await pool.query("DELETE FROM usuarios WHERE id = $1", [professionalId]);
    }
    if (serviceId) await pool.query("DELETE FROM servicios WHERE id = $1", [serviceId]);
    if (branchId) await pool.query("DELETE FROM sucursales WHERE id = $1", [branchId]);
    await pool.end();
  });

  it("devuelve los huecos del horario vacío", async () => {
    const response = await request(app).get("/api/availability").query({ service_id: serviceId, date, professional_id: professionalId });
    expect(response.status).toBe(200);
    expect(response.body).toEqual(["09:00", "09:40", "10:20"]);
  });

  it("excluye huecos solapados con una cita activa y respeta la zona horaria", async () => {
    appointmentId = (await pool.query<{ id: number }>(`INSERT INTO citas (sucursal_id, cliente_nombre, cliente_telefono, profesional_id, servicio_id, inicio_en, fin_en, precio_aplicado, duracion_aplicada_min, comision_pct_aplicado)
      VALUES ($1, 'Cliente Prueba', '0000000000', $2, $3, '2026-12-01 09:40:00 America/Caracas', '2026-12-01 10:10:00 America/Caracas', 20, 30, 50) RETURNING id`, [branchId, professionalId, serviceId])).rows[0]!.id;
    const response = await request(app).get("/api/availability").query({ service_id: serviceId, date, professional_id: professionalId });
    expect(response.status).toBe(200);
    expect(response.body).toEqual(["09:00", "10:20"]);
    const grid = await request(app).get("/api/availability").query({
      service_id: serviceId, date, professional_id: professionalId, include_scheduled: "true",
    });
    expect(grid.status).toBe(200);
    expect(grid.body).toEqual({ available: ["09:00", "10:20"], scheduled: ["09:00", "09:40", "10:20"] });
  });
});
