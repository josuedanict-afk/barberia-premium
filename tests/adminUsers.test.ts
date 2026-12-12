import { randomBytes } from "node:crypto";
import bcrypt from "bcrypt";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pool } from "../src/config/db.js";
import { app } from "../src/index.js";
import type { Role } from "../src/middleware/auth.js";

const endpoint = "/api/admin/users";
const suffix = randomBytes(6).toString("hex");
const password = randomBytes(20).toString("hex");
const phone = `555${randomBytes(5).readUIntBE(0, 5)}`;
const roles = ["admin", "recepcion", "profesional", "cliente"] as const;
const users = new Map<Role, { id: number; email: string; token: string }>();
let branchId: number;
let serviceId: number;

function login(email: string) {
  return request(app).post("/api/auth/login").send({ email, password });
}

function auth(role: Role = "admin") {
  return `Bearer ${users.get(role)!.token}`;
}

describe("gestión administrativa de usuarios", () => {
  beforeAll(async () => {
    process.env.JWT_SECRET ??= randomBytes(32).toString("hex");
    const passwordHash = await bcrypt.hash(password, 4);
    branchId = (await pool.query<{ id: number }>(
      "INSERT INTO sucursales (nombre) VALUES ($1) RETURNING id", [`Usuarios ${suffix}`])).rows[0]!.id;
    serviceId = (await pool.query<{ id: number }>(
      "INSERT INTO servicios (sucursal_id, nombre, duracion_min, precio_base) VALUES ($1, 'Corte', 30, 20) RETURNING id", [branchId])).rows[0]!.id;
    for (const role of roles) {
      const email = `${role}-${suffix}@example.test`;
      const { rows: [user] } = await pool.query<{ id: number }>(`INSERT INTO usuarios
        (sucursal_id, nombre, email, telefono, password_hash, rol) VALUES ($1, $2, $3, $4, $5, $2) RETURNING id`,
        [role === "cliente" ? null : branchId, role, email, role === "cliente" ? phone : null, passwordHash]);
      users.set(role, { id: user!.id, email, token: "" });
      const response = await login(email);
      expect(response.status).toBe(200);
      users.get(role)!.token = response.body.token;
    }
    const barberId = users.get("profesional")!.id;
    await pool.query("INSERT INTO perfiles_profesional (usuario_id, sucursal_id, bio) VALUES ($1, $2, 'Cortes clásicos')", [barberId, branchId]);
    await pool.query(`INSERT INTO horarios_profesional (profesional_id, dia_semana, hora_inicio, hora_fin)
      SELECT $1, dia, '09:00', '18:00' FROM generate_series(0, 6) AS dia`, [barberId]);
  });

  afterAll(async () => {
    if (serviceId) await pool.query("DELETE FROM citas WHERE servicio_id = $1", [serviceId]);
    if (users.size) await pool.query("DELETE FROM usuarios WHERE id = ANY($1::int[])", [[...users.values()].map(user => user.id)]);
    if (serviceId) await pool.query("DELETE FROM servicios WHERE id = $1", [serviceId]);
    if (branchId) await pool.query("DELETE FROM sucursales WHERE id = $1", [branchId]);
    await pool.end();
  });

  it("protege las tres rutas y lista clientes y barberos con sus campos", async () => {
    const client = users.get("cliente")!;
    const barber = users.get("profesional")!;
    for (const route of [
      () => request(app).get(`${endpoint}?role=cliente`),
      () => request(app).put(`${endpoint}/${client.id}`).send({ nombre: "Otro" }),
      () => request(app).patch(`${endpoint}/${client.id}/status`).send({ activo: false }),
    ]) {
      expect((await route()).status).toBe(401);
      for (const role of ["recepcion", "profesional", "cliente"] as const) {
        expect((await route().set("Authorization", auth(role))).status).toBe(403);
      }
    }
    expect((await request(app).get(`${endpoint}?role=admin`).set("Authorization", auth())).status).toBe(400);
    const clients = await request(app).get(`${endpoint}?role=cliente`).set("Authorization", auth());
    expect(clients.status).toBe(200);
    expect(clients.body.users.find((row: { id: number }) => row.id === client.id)).toEqual({
      id: client.id, nombre: "cliente", email: client.email, telefono: phone, rol: "cliente", activo: true, creado_en: expect.any(String),
    });
    const barbers = await request(app).get(`${endpoint}?role=profesional`).set("Authorization", auth());
    expect(barbers.status).toBe(200);
    expect(barbers.body.users.find((row: { id: number }) => row.id === barber.id)).toMatchObject({
      id: barber.id, rol: "profesional", bio: "Cortes clásicos", especialidades: null, porcentaje_comision: "50.00",
    });
  });

  it("valida los campos, evita duplicados y edita el perfil profesional en la misma transacción", async () => {
    const client = users.get("cliente")!;
    const barber = users.get("profesional")!;
    const update = (id: number, data: object) => request(app).put(`${endpoint}/${id}`).set("Authorization", auth()).send(data);
    expect((await update(client.id, { nombre: "Cliente actualizado", bio: "No válida" })).status).toBe(400);
    expect((await update(barber.id, { porcentaje_comision: 100.01 })).status).toBe(400);
    expect((await update(barber.id, { nombre: "Sin guardar", email: client.email.toUpperCase(), bio: "Sin guardar" })).status).toBe(409);
    expect((await update(barber.id, { telefono: `(${phone.slice(0, 3)}) ${phone.slice(3)}` })).status).toBe(409);
    expect((await update(users.get("admin")!.id, { nombre: "Otro" })).status).toBe(404);
    const edited = await update(barber.id, { nombre: "  Barbero actualizado  ", bio: "Navaja y tijera", especialidades: "Clásicos", porcentaje_comision: 42.5 });
    expect(edited.status).toBe(200);
    expect(edited.body.user).toMatchObject({
      id: barber.id, nombre: "Barbero actualizado", email: barber.email, bio: "Navaja y tijera", especialidades: "Clásicos", porcentaje_comision: "42.50",
    });
    const editedClient = await update(client.id, { nombre: "Cliente actualizado", email: client.email.toUpperCase() });
    expect(editedClient.status).toBe(200);
    expect(editedClient.body.user).toMatchObject({ nombre: "Cliente actualizado", email: client.email, telefono: phone });
  });

  it("bloquea el acceso y las reservas tras una baja y conserva los datos de la cita al reactivar", async () => {
    const client = users.get("cliente")!;
    const barber = users.get("profesional")!;
    const date = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
    const book = (hour: string) => request(app).post("/api/appointments").set("Authorization", auth("cliente"))
      .send({ service_id: serviceId, professional_id: barber.id, start_time: `${date}T${hour}:00-04:00` });
    const status = (id: number, activo: unknown) => request(app).patch(`${endpoint}/${id}/status`).set("Authorization", auth()).send({ activo });
    const existing = await book("09:00");
    expect(existing.status).toBe(201);
    const { id: appointmentId, comision_pct_aplicado } = existing.body.appointment;
    expect((await request(app).put(`${endpoint}/${barber.id}`).set("Authorization", auth()).send({ porcentaje_comision: 75 })).status).toBe(200);

    expect((await status(client.id, "false")).status).toBe(400);
    expect((await status(client.id, false)).body.user).toEqual({ id: client.id, activo: false });
    expect((await login(client.email)).status).toBe(401);
    expect((await book("11:00")).status).toBe(401);
    expect((await status(client.id, true)).status).toBe(200);

    expect((await status(barber.id, false)).status).toBe(200);
    expect((await login(barber.email)).status).toBe(401);
    expect((await request(app).get("/api/barber/profile").set("Authorization", auth("profesional"))).status).toBe(401);
    expect((await book("11:00")).status).toBe(409);
    expect((await status(barber.id, true)).status).toBe(200);
    expect((await login(barber.email)).status).toBe(200);
    const newBooking = await book("11:00");
    expect(newBooking.status).toBe(201);
    expect(newBooking.body.appointment.comision_pct_aplicado).toBe("75.00");
    const { rows } = await pool.query("SELECT cliente_id, profesional_id, comision_pct_aplicado FROM citas WHERE id = $1", [appointmentId]);
    expect(rows).toEqual([{ cliente_id: client.id, profesional_id: barber.id, comision_pct_aplicado }]);
  });
});
