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
let newBarberId: number;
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
    if (otherBranchId) await pool.query("DELETE FROM pagos WHERE sucursal_id = $1", [otherBranchId]);
    if (ids.length) await pool.query("DELETE FROM pagos WHERE cita_id = ANY($1::int[])", [ids]);
    if (ids.length) await pool.query("DELETE FROM citas WHERE id = ANY($1::int[])", [ids]);
    if (newBarberId) {
      await pool.query("DELETE FROM perfiles_profesional WHERE usuario_id = $1", [newBarberId]);
      await pool.query("DELETE FROM usuarios WHERE id = $1", [newBarberId]);
    }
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
        SELECT $1, 'Prueba', '5551234567', $2, $3, inicio, inicio + INTERVAL '30 minutes', $5, $6, 30, 45
        FROM (SELECT (($4::date + time '23:59:59.999') AT TIME ZONE 'America/Caracas') AS inicio) AS cita RETURNING id`,
        [branchId, professionalId, serviceId, day, state, price]);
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

  it("devuelve perfil, citas pasadas y futuras y pagos de la sucursal", async () => {
    const headers = { Authorization: `Bearer ${token}` };
    const future = await pool.query<{ id: number }>(`INSERT INTO citas
      (sucursal_id, cliente_nombre, profesional_id, servicio_id, inicio_en, fin_en, estado, precio_aplicado, duracion_aplicada_min, comision_pct_aplicado)
      VALUES ($1, 'Futura', $2, $3, NOW() + INTERVAL '2 days', NOW() + INTERVAL '2 days 30 minutes', 'pendiente', 20, 30, 45),
             ($4, 'Otra sucursal', $2, $3, NOW() + INTERVAL '2 days', NOW() + INTERVAL '2 days 30 minutes', 'pendiente', 20, 30, 45)
      RETURNING id`, [branchId, professionalId, serviceId, otherBranchId]);
    ids.push(...future.rows.map(row => row.id));
    await pool.query("INSERT INTO pagos (sucursal_id, monto, metodo) VALUES ($1, 999, 'efectivo')", [otherBranchId]);
    const profile = await request(app).get("/api/admin/profile").set(headers);
    expect(profile.status).toBe(200);
    expect(profile.body.user).toMatchObject({ nombre: "Recepción", rol: "recepcion", sucursal: `Stats ${suffix}` });
    const agenda = await request(app).get("/api/admin/appointments/today").set(headers);
    expect(agenda.status).toBe(200);
    expect(agenda.body.appointments.map((row: { id: number }) => row.id)).toEqual([ids[3], ...ids.slice(0, 3), ids[4]]);
    const path = "/api/admin/appointments/today";
    const today = agenda.body.appointments.find((row: { id: number }) => row.id === ids[0]).fecha_local;
    const futureDate = agenda.body.appointments.find((row: { id: number }) => row.id === ids[4]).fecha_local;
    const day = await request(app).get(path).query({ date: today }).set(headers);
    expect(day.status).toBe(200);
    expect(day.body.appointments.map((row: { estado: string }) => row.estado)).toEqual(["pendiente", "completada", "cancelada"]);
    const range = await request(app).get(path).query({ from: today, to: futureDate, status: "pendiente" }).set(headers);
    expect(range.status).toBe(200);
    expect(range.body.appointments.map((row: { id: number }) => row.id)).toEqual([ids[0], ids[4]]);
    const futureDay = await request(app).get(path).query({ date: futureDate }).set(headers);
    expect(futureDay.body.appointments.map((row: { id: number }) => row.id)).toEqual([ids[4]]);
    expect((await request(app).get(path).query({ date: "2026-02-30" }).set(headers)).status).toBe(400);
    expect((await request(app).get(path).query({ from: futureDate, to: today }).set(headers)).status).toBe(400);
    const payments = await request(app).get("/api/admin/payments").set(headers);
    expect(payments.status).toBe(200);
    expect(payments.body.payments).toHaveLength(1);
    expect(payments.body.payments[0]).toMatchObject({ cliente: "Prueba", servicio: "Corte", metodo: "transferencia", monto: "30.00", propina: "1.25" });
    expect((await request(app).get("/api/admin/payments").set("Authorization", `Bearer ${clientToken}`)).status).toBe(403);
  });

  it("distingue una sesión de staff válida, una vencida y un rol sin acceso al panel", async () => {
    const path = "/api/admin/profile";
    const expired = jwt.sign({ rol: "recepcion" }, process.env.JWT_SECRET!, { subject: String(staffId), expiresIn: -60 });
    const invalidId = jwt.sign({ rol: "recepcion" }, process.env.JWT_SECRET!, { subject: "2147483648" });
    expect((await request(app).get(path)).status).toBe(401);
    expect((await request(app).get(path).set("Authorization", `Basic ${token}`)).status).toBe(401);
    expect((await request(app).get(path).set("Authorization", `Bearer ${invalidId}`)).status).toBe(401);
    expect((await request(app).get(path).set("Authorization", `Bearer ${expired}`)).status).toBe(401);
    expect((await request(app).get(path).set("Authorization", `Bearer ${clientToken}`)).status).toBe(403);
    const valid = await request(app).get(path).set("Authorization", `bearer  ${token}`);
    expect(valid.status).toBe(200);
    expect(valid.headers["cache-control"]).toBe("no-store");
  });

  it("marca y cuenta las mismas citas del día pendientes de confirmar", async () => {
    const { rows } = await pool.query<{ id: number }>(`INSERT INTO citas
      (sucursal_id, cliente_nombre, profesional_id, servicio_id, inicio_en, fin_en, estado, estado_confirmacion, precio_aplicado, duracion_aplicada_min, comision_pct_aplicado)
      SELECT $1, 'Cliente', $2, $3, inicio, inicio + INTERVAL '30 minutes', estado, confirmacion, 0, 30, 45
      FROM (VALUES
        (((NOW() AT TIME ZONE 'America/Caracas')::date + time '23:59:59.999') AT TIME ZONE 'America/Caracas', 'confirmada', 'pendiente'),
        (((NOW() AT TIME ZONE 'America/Caracas')::date + time '23:59:59.999') AT TIME ZONE 'America/Caracas', 'confirmada', 'confirmada'),
        (((NOW() AT TIME ZONE 'America/Caracas')::date::timestamp) AT TIME ZONE 'America/Caracas', 'pendiente', 'pendiente')
      ) AS citas(inicio, estado, confirmacion) RETURNING id`, [branchId, professionalId, serviceId]);
    ids.push(...rows.map(row => row.id));
    const headers = { Authorization: `Bearer ${token}` };
    const stats = await request(app).get("/api/admin/stats/today").set(headers);
    const agenda = await request(app).get("/api/admin/appointments/today").set(headers);
    expect(stats.status).toBe(200);
    expect(agenda.status).toBe(200);
    const day = (await pool.query<{ day: string }>("SELECT (NOW() AT TIME ZONE 'America/Caracas')::date::text AS day")).rows[0]!.day;
    const pending = agenda.body.appointments.filter((row: { fecha_local: string; por_confirmar: boolean }) =>
      row.fecha_local === day && row.por_confirmar);
    expect(pending.map((row: { id: number }) => row.id)).toEqual([ids[0], rows[0]!.id]);
    expect(stats.body.citas_pendientes).toBe(pending.length);
  });

  it("edita los contactos del staff autenticado y protege cuentas ajenas", async () => {
    const path = "/api/admin/profile";
    const occupied = `cliente-${suffix}@example.test`;
    await pool.query("UPDATE usuarios SET email = $1 WHERE id = $2", [occupied, clientId]);
    const input = { nombre: " Staff Actualizado ", email: `STAFF-${suffix}@example.test`, telefono: "+58 412 " + String(parseInt(suffix.slice(0, 6), 16) % 10_000_000).padStart(7, "0"), id: clientId };
    const save = (changes: object) => request(app).put(path).set("Authorization", `Bearer ${token}`).send({ ...input, ...changes });
    expect((await request(app).put(path).send(input)).status).toBe(401);
    expect((await request(app).put(path).set("Authorization", `Bearer ${clientToken}`).send(input)).status).toBe(403);
    expect((await save({ telefono: "()" })).status).toBe(400);
    expect((await save({ email: occupied })).status).toBe(409);
    const updated = await save({});
    expect(updated.status).toBe(200);
    expect(updated.body.user).toMatchObject({ nombre: "Staff Actualizado", email: input.email.toLowerCase(), telefono: input.telefono, rol: "recepcion" });
    const profile = await request(app).get(path).set("Authorization", `Bearer ${token}`);
    expect(profile.body.user).toEqual(updated.body.user);
    const client = await pool.query("SELECT email FROM usuarios WHERE id = $1", [clientId]);
    expect(client.rows[0]?.email).toBe(occupied);
  });

  it("reasigna una sola cita concurrente y conserva el precio y la trazabilidad", async () => {
    newBarberId = (await pool.query(`INSERT INTO usuarios (sucursal_id, nombre, rol)
      VALUES ($1, 'Luis', 'profesional') RETURNING id`, [branchId])).rows[0].id;
    await pool.query(`INSERT INTO perfiles_profesional (usuario_id, sucursal_id, porcentaje_comision)
      VALUES ($1, $2, 62.5)`, [newBarberId, branchId]);
    const rows = await pool.query<{ id: number }>(`INSERT INTO citas (sucursal_id, cliente_nombre, cliente_telefono,
      profesional_id, servicio_id, inicio_en, fin_en, estado, precio_aplicado, duracion_aplicada_min, comision_pct_aplicado)
      SELECT $1, 'Cambio', '5551234567', $2, $3, '2030-01-01 14:00+00', '2030-01-01 14:30+00', estado, 11, 30, 45
      FROM unnest(ARRAY['pendiente','confirmada','cancelada','completada','en_atencion','no_asistio']) estado RETURNING id`,
      [branchId, professionalId, serviceId]);
    const cases = rows.rows.map(row => row.id);
    ids.push(...cases);
    const change = (id: number, target: unknown = newBarberId, auth = token) =>
      request(app).patch(`/api/admin/appointments/${id}/reassign`).set("Authorization", `Bearer ${auth}`)
        .send({ new_professional_id: target });
    expect((await change(cases[0]!, newBarberId, clientToken)).status).toBe(403);
    expect((await change(cases[0]!, String(newBarberId))).status).toBe(400);
    expect((await change(cases[0]!, professionalId)).status).toBe(400);
    for (const id of cases.slice(2)) expect((await change(id)).status).toBe(400);
    expect((await change(cases[0]!)).status).toBe(409);
    await pool.query(`INSERT INTO horarios_profesional (profesional_id, dia_semana, hora_inicio, hora_fin)
      VALUES ($1, 2, '09:00', '12:00')`, [newBarberId]);
    const results = await Promise.all(cases.slice(0, 2).map(id => change(id)));
    expect(results.map(r => r.status).sort()).toEqual([200, 409]);
    expect(results.find(r => r.status === 409)?.body.error).toBe("El barbero Luis ya tiene una cita en este horario.");
    const audit = await pool.query(`SELECT c.profesional_id, c.precio_aplicado, c.comision_pct_aplicado,
      a.actor_usuario_id, a.motivo FROM citas c JOIN auditoria_citas a ON a.cita_id = c.id WHERE c.id = ANY($1::int[])`, [cases]);
    expect(audit.rows).toEqual([{ profesional_id: newBarberId, precio_aplicado: "11.00", comision_pct_aplicado: "62.50",
      actor_usuario_id: staffId, motivo: `Reasignación manual de barbero (anterior: ${professionalId}, nuevo: ${newBarberId})` }]);
  });
});
