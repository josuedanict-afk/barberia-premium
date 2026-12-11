import { randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, beforeAll, expect, it } from "vitest";
import { app } from "../src/index.js";
import { pool } from "../src/config/db.js";

let branch: number;
let barber: number;
let colleague: number;
let client: number;
let receptionist: number;
let appointment: number;
let otherAppointment: number;

function auth(id: number, role: string) {
  return `Bearer ${jwt.sign({ rol: role }, process.env.JWT_SECRET!, { subject: String(id) })}`;
}

beforeAll(async () => {
  process.env.JWT_SECRET ??= randomBytes(32).toString("hex");
  branch = (await pool.query<{ id: number }>(
    "INSERT INTO sucursales (nombre, zona_horaria) VALUES ('Prueba barbero', 'America/Caracas') RETURNING id",
  )).rows[0]!.id;
  async function user(name: string, role: string) {
    return (await pool.query<{ id: number }>("INSERT INTO usuarios (sucursal_id, nombre, rol) VALUES ($1,$2,$3) RETURNING id",
      [branch, name, role])).rows[0]!.id;
  }
  barber = await user("Barbero", "profesional");
  colleague = await user("Colega", "profesional");
  client = await user("Cliente", "cliente");
  receptionist = await user("Recepción", "recepcion");
  await pool.query("INSERT INTO perfiles_profesional (usuario_id, sucursal_id) VALUES ($1,$3),($2,$3)", [barber, colleague, branch]);
  await pool.query("INSERT INTO perfiles_cliente (usuario_id, alergias_notas) VALUES ($1,'Evitar fragancias')", [client]);
  const service = (await pool.query<{ id: number }>(
    "INSERT INTO servicios (sucursal_id, nombre, duracion_min, precio_base) VALUES ($1,'Corte',30,99) RETURNING id", [branch],
  )).rows[0]!.id;
  const { rows } = await pool.query<{ id: number }>(`INSERT INTO citas
    (sucursal_id, cliente_id, cliente_nombre, profesional_id, servicio_id, inicio_en, fin_en, estado,
     precio_aplicado, duracion_aplicada_min, comision_pct_aplicado, notas_barbero)
    VALUES ($1,$2,'Cliente',$3,$5,NOW(),NOW() + interval '30 minutes','confirmada',20,30,60,NULL),
           ($1,$2,'Cliente',$4,$5,NOW(),NOW() + interval '30 minutes','confirmada',90,30,90,NULL),
           ($1,$2,'Cliente',$3,$5,NOW() - interval '8 days',NOW() - interval '8 days' + interval '30 minutes','completada',20,30,60,'Nota del barbero'),
           ($1,$2,'Cliente',$4,$5,NOW() - interval '8 days',NOW() - interval '8 days' + interval '30 minutes','completada',90,30,90,'Nota ajena')
    RETURNING id`, [branch, client, barber, colleague, service]);
  appointment = rows[0]!.id;
  otherAppointment = rows[1]!.id;
});

afterAll(async () => {
  if (branch) {
    for (const table of ["pagos", "citas", "perfiles_profesional", "usuarios", "servicios"]) {
      await pool.query(`DELETE FROM ${table} WHERE sucursal_id = $1`, [branch]);
    }
    await pool.query("DELETE FROM sucursales WHERE id = $1", [branch]);
  }
  await pool.end();
});

it("aísla la agenda y el pasaporte, completa con notas privadas y permite un solo cobro posterior", async () => {
  const api = request(app);
  const token = auth(barber, "profesional");
  const staffToken = auth(receptionist, "recepcion");
  const base = "/api/barber/appointments";
  expect((await api.get(base)).status).toBe(401);
  expect((await api.get(base).set("Authorization", staffToken)).status).toBe(403);
  expect((await api.get("/api/admin/appointments/today").set("Authorization", token)).status).toBe(403);
  const agenda = await api.get(base).set("Authorization", token);
  expect(agenda.body.appointments.map((item: { id: number }) => item.id)).toEqual([appointment]);
  expect((await api.get(`${base}/${otherAppointment}/passport`).set("Authorization", token)).status).toBe(404);
  const passport = await api.get(`${base}/${appointment}/passport`).set("Authorization", token);
  expect(passport.body.passport).toMatchObject({ alergias_notas: "Evitar fragancias", historial: ["Nota del barbero"] });
  const change = (id: number, state: string, notes?: string) => api.patch(`${base}/${id}/status`).set("Authorization", token)
    .send({ nuevo_estado: state, notas_barbero: notes });
  expect((await change(otherAppointment, "en_atencion")).status).toBe(404);
  expect((await change(appointment, "completada")).status).toBe(409);
  expect((await change(appointment, "en_atencion")).status).toBe(200);
  const completed = await Promise.all([change(appointment, "completada", "Tijera y peine"), change(appointment, "completada", "Tijera y peine")]);
  expect(completed.map(result => result.status).sort()).toEqual([200, 409]);
  expect((await api.get(`${base}/${appointment}/passport`).set("Authorization", token)).body.passport.notas_barbero).toBe("Tijera y peine");
  expect((await api.get("/api/me/profile").set("Authorization", auth(client, "cliente"))).text).not.toContain("Tijera y peine");
  const stats = await api.get("/api/barber/stats").set("Authorization", token);
  expect(stats.body).toMatchObject({ cortes_hoy: 1, comisiones_hoy: "12.00", comisiones_semana: "12.00" });
  const pay = () => api.post(`/api/admin/appointments/${appointment}/pay`).set("Authorization", staffToken)
    .send({ metodo_pago: "efectivo", propina: 0 });
  expect((await Promise.all([pay(), pay()])).map(result => result.status).sort()).toEqual([201, 400]);
  expect((await pool.query("SELECT 1 FROM auditoria_citas WHERE cita_id = $1 AND estado_nuevo = 'completada'", [appointment])).rowCount).toBe(1);
});

it("consulta fechas civiles válidas y devuelve solo las cinco próximas citas activas propias", async () => {
  const api = request(app);
  const token = auth(barber, "profesional");
  const base = "/api/barber/appointments";
  const { rows } = await pool.query<{ id: number; fecha: string }>(`INSERT INTO citas
    (sucursal_id, cliente_nombre, profesional_id, servicio_id, inicio_en, fin_en, estado,
     precio_aplicado, duracion_aplicada_min, comision_pct_aplicado)
    SELECT c.sucursal_id, 'Agenda futura', CASE WHEN i = 0 THEN $3 ELSE c.profesional_id END,
      c.servicio_id, inicio, inicio + interval '20 minutes',
      CASE WHEN i = 1 THEN 'cancelada' ELSE 'confirmada' END, 20, 20, 50
    FROM citas c CROSS JOIN generate_series(0,7) AS dias(i)
    CROSS JOIN LATERAL (SELECT (((NOW() AT TIME ZONE 'America/Caracas')::date + $2::int + i) + time '22:15')
      AT TIME ZONE 'America/Caracas' AS inicio) fecha
    WHERE c.id = $1 ORDER BY i
    RETURNING id, (inicio_en AT TIME ZONE 'America/Caracas')::date::text AS fecha`, [appointment, 2, colleague]);
  const read = (date: string) => api.get(base).query({ date }).set("Authorization", token);
  expect((await read("2026-02-30")).status).toBe(400);
  expect((await read(rows[0]!.fecha)).body.appointments).toEqual([]);
  expect((await read(rows[1]!.fecha)).body.appointments).toEqual([]);
  expect((await read(rows[2]!.fecha)).body.appointments.map((item: { id: number }) => item.id)).toEqual([rows[2]!.id]);
  const past = (await pool.query<{ fecha: string }>("SELECT ((NOW() AT TIME ZONE 'America/Caracas')::date - 8)::text AS fecha")).rows[0]!.fecha;
  expect((await read(past)).body.appointments).toHaveLength(1);
  const upcoming = await api.get(`${base}/upcoming`).set("Authorization", token);
  expect(upcoming.body.appointments.map((item: { id: number }) => item.id)).toEqual(rows.slice(2, 7).map(item => item.id));
});

it("prepara perfil y seis turnos al registrar o promover un profesional", async () => {
  const api = request(app);
  const { rows: [actor] } = await pool.query<{ id: number }>("INSERT INTO usuarios (sucursal_id,nombre,rol) VALUES ($1,'Alta de barberos','admin') RETURNING id", [branch]);
  const input = {
    nombre: "Barbero nuevo", rol: "profesional", email: `barber-${randomBytes(6).toString("hex")}@example.test`,
    telefono: `555${randomBytes(5).readUIntBE(0, 5)}`, password: "TemporalSegura123",
  };
  const create = (token: string) => api.post("/api/auth/register").set("Authorization", token).send(input);
  expect((await create(auth(receptionist, "recepcion"))).status).toBe(403);
  const token = auth(actor!.id, "admin");
  const registration = await create(token);
  expect(registration.status).toBe(201);
  const id: number = registration.body.user.id;
  expect((await create(token)).status).toBe(409);
  const profile = await pool.query("SELECT sucursal_id, bio, porcentaje_comision, activo FROM perfiles_profesional WHERE usuario_id = $1", [id]);
  expect(profile.rows[0]).toMatchObject({ sucursal_id: branch, porcentaje_comision: "50.00", activo: true });
  expect(profile.rows[0].bio).toBeTruthy();
  const schedule = (user: number) => pool.query("SELECT dia_semana, hora_inicio, hora_fin FROM horarios_profesional WHERE profesional_id = $1 ORDER BY dia_semana", [user]);
  expect((await schedule(id)).rows).toEqual([1, 2, 3, 4, 5, 6].map(dia_semana => ({ dia_semana, hora_inicio: "09:00:00", hora_fin: "18:00:00" })));
  expect((await api.get("/api/barber/profile").set("Authorization", `Bearer ${registration.body.token}`)).status).toBe(200);
  const { rows: [candidate] } = await pool.query<{ id: number }>("INSERT INTO usuarios (sucursal_id,nombre,rol) VALUES ($1,'Promoción','recepcion') RETURNING id", [branch]);
  await pool.query("UPDATE usuarios SET rol = 'profesional' WHERE id = $1", [candidate!.id]);
  expect((await schedule(candidate!.id)).rows).toHaveLength(6);
  await pool.query("UPDATE horarios_profesional SET hora_inicio = '10:00' WHERE profesional_id = $1 AND dia_semana = 1", [candidate!.id]);
  await pool.query("UPDATE usuarios SET rol = 'recepcion' WHERE id = $1", [candidate!.id]);
  await pool.query("UPDATE usuarios SET rol = 'profesional' WHERE id = $1", [candidate!.id]);
  expect((await schedule(candidate!.id)).rows[0].hora_inicio).toBe("10:00:00");
});

it("persiste el descanso y valida los datos del perfil profesional", async () => {
  const api = request(app);
  const token = auth(barber, "profesional");
  const profile = { bio: "Trabajo a tijera", especialidades: "Tijera", instagram_url: "https://www.instagram.com/barbero/", tiktok_url: "" };
  expect((await api.put("/api/barber/profile").set("Authorization", token).send({ ...profile, instagram_url: "https://instagram.com.example.test/a" })).status).toBe(400);
  expect((await api.put("/api/barber/profile").set("Authorization", token).send(profile)).status).toBe(200);
  expect((await api.put("/api/barber/status").set("Authorization", token).send({ estado_disponibilidad: "descanso" })).status).toBe(200);
  const response = await api.get("/api/barber/profile").set("Authorization", token);
  expect(response.body.profile).toMatchObject({ ...profile, tiktok_url: null, estado_disponibilidad: "descanso" });
});

it("permite cancelar citas propias futuras y reserva la cancelación en atención para administración con motivo", async () => {
  const api = request(app);
  const { rows } = await pool.query<{ id: number }>(`INSERT INTO citas
    (sucursal_id, cliente_nombre, profesional_id, servicio_id, inicio_en, fin_en, estado,
     precio_aplicado, duracion_aplicada_min, comision_pct_aplicado)
    SELECT c.sucursal_id, 'Cancelación de prueba', c.profesional_id, c.servicio_id,
      NOW() + distancia, NOW() + distancia + interval '30 minutes', casos.estado, 20, 30, 50
    FROM citas c CROSS JOIN (VALUES (interval '3 hours','pendiente'), (interval '30 minutes','confirmada'),
      (interval '-5 minutes','en_atencion')) AS casos(distancia,estado)
    WHERE c.id = $1 RETURNING id`, [appointment]);
  const [future, near, active] = rows.map(row => row.id) as [number, number, number];
  const cancel = (id: number, actor: number) => api.patch(`/api/barber/appointments/${id}/cancel`)
    .set("Authorization", auth(actor, "profesional")).send({ motivo: "Imprevisto" });
  expect((await cancel(future, colleague)).status).toBe(404);
  expect((await cancel(near, barber)).status).toBe(400);
  expect((await cancel(active, barber)).status).toBe(409);
  expect((await cancel(future, barber)).status).toBe(200);
  expect((await cancel(future, barber)).status).toBe(409);
  const change = (credential: string, motivo = "") => api.patch(`/api/admin/appointments/${active}/status`)
    .set("Authorization", credential).send({ nuevo_estado: "cancelada", motivo });
  expect((await change(auth(receptionist, "recepcion"), "Incidente")).status).toBe(403);
  const { rows: [admin] } = await pool.query<{ id: number }>(
    "INSERT INTO usuarios (sucursal_id,nombre,rol) VALUES ($1,'Admin de cancelaciones','admin') RETURNING id", [branch]);
  expect((await change(auth(admin!.id, "admin"))).status).toBe(400);
  expect((await change(auth(admin!.id, "admin"), "Incidente")).status).toBe(200);
  const audit = await pool.query("SELECT cita_id, actor_usuario_id, motivo FROM auditoria_citas WHERE cita_id = ANY($1::int[]) ORDER BY cita_id", [[future, active]]);
  expect(audit.rows).toEqual([
    { cita_id: future, actor_usuario_id: barber, motivo: "Imprevisto" },
    { cita_id: active, actor_usuario_id: admin!.id, motivo: "Incidente" },
  ]);
});
