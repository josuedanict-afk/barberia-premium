import { beforeAll, afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { randomBytes } from "node:crypto";
import bcrypt from "bcrypt";
import { app } from "../src/index.js";
import { pool } from "../src/config/db.js";

const email = `test-${randomBytes(8).toString("hex")}@example.test`;
const password = "PruebaSegura123";
const phone = `555${randomBytes(5).readUIntBE(0, 5)}`;
let userId: number;
let token: string;
let staffId: number;

describe("autenticación", () => {
  beforeAll(() => { process.env.JWT_SECRET ??= randomBytes(32).toString("hex"); });
  afterAll(async () => {
    if (userId) await pool.query("DELETE FROM usuarios WHERE id = $1", [userId]);
    if (staffId) await pool.query("DELETE FROM usuarios WHERE id = $1", [staffId]);
    await pool.end();
  });

  it("registra un cliente sin revelar la contraseña", async () => {
    const response = await request(app).post("/api/auth/register").send({ nombre: "Cliente Prueba", email, telefono: phone, password, consentimiento_datos: true });
    expect(response.status).toBe(201);
    expect(response.body.user.rol).toBe("cliente");
    expect(response.body.user.password_hash).toBeUndefined();
    expect(typeof response.body.token).toBe("string");
    userId = response.body.user.id;
    const stored = await pool.query<{ sucursal_id: number; telefono: string; password_hash: string }>("SELECT sucursal_id, telefono, password_hash FROM usuarios WHERE id = $1", [userId]);
    expect(stored.rows[0]).toMatchObject({ sucursal_id: 1, telefono: phone });
    expect(stored.rows[0]?.password_hash).toMatch(/^\$2/);
    expect(stored.rows[0]?.password_hash).not.toBe(password);
    const consent = await pool.query<{ consentimiento_datos: boolean }>("SELECT consentimiento_datos FROM perfiles_cliente WHERE usuario_id = $1", [userId]);
    expect(consent.rows[0]?.consentimiento_datos).toBe(true);
    const profile = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${response.body.token}`);
    expect(profile.status).toBe(200);
    expect(profile.body.user.id).toBe(userId);
  });

  it("rechaza duplicados, contraseña corta y falta de consentimiento", async () => {
    const candidate = { nombre: "Cliente Otro", email: `otro-${email}`, password, consentimiento_datos: true };
    const duplicate = await request(app).post("/api/auth/register").send({ ...candidate, email });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error).toBe("Este correo ya está registrado");
    const count = await pool.query<{ total: string }>("SELECT count(*)::text AS total FROM usuarios WHERE lower(email) = $1", [email]);
    expect(Number(count.rows[0]?.total)).toBe(1);
    expect((await request(app).post("/api/auth/register").send({ ...candidate, telefono: phone })).status).toBe(409);
    expect((await request(app).post("/api/auth/register").send({ ...candidate, password: "corta" })).status).toBe(400);
    expect((await request(app).post("/api/auth/register").send({ ...candidate, password: "clave1234" })).status).toBe(400);
    expect((await request(app).post("/api/auth/register").send({ ...candidate, password: "ClaveSegura" })).status).toBe(400);
    expect((await request(app).post("/api/auth/register").send({ ...candidate, consentimiento_datos: false })).status).toBe(400);
  });

  it("inicia sesión y entrega un token", async () => {
    const response = await request(app).post("/api/auth/login").send({ email, password });
    expect(response.status).toBe(200);
    expect(typeof response.body.token).toBe("string");
    expect(response.body.password_hash).toBeUndefined();
    token = response.body.token;
  });

  it("deniega /me sin token y devuelve el usuario con token", async () => {
    expect((await request(app).get("/api/auth/me")).status).toBe(401);
    const response = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
    expect(response.status).toBe(200);
    expect(response.body.user.id).toBe(userId);
    expect(response.body.user.password_hash).toBeUndefined();
  });

  it("impide registrar un admin sin autorización", async () => {
    const response = await request(app).post("/api/auth/register").send({ nombre: "No Admin", email: `admin-${email}`, password, rol: "admin" });
    expect(response.status).toBe(401);
  });

  it("mantiene la sesión de staff después de una hora y revoca solo la sesión cerrada", async () => {
    const staffEmail = `staff-${email}`;
    const hash = await bcrypt.hash(password, 4);
    const created = await pool.query<{ id: number }>(
      "INSERT INTO usuarios (nombre, email, password_hash, rol) VALUES ('Staff de prueba', $1, $2, 'admin') RETURNING id", [staffEmail, hash]);
    staffId = created.rows[0].id;
    const first = await request(app).post("/api/auth/login").send({ email: staffEmail, password });
    const second = await request(app).post("/api/auth/login").send({ email: staffEmail, password });
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(first.body.token).toMatch(/^staff\.[a-f0-9]{64}$/);
    expect(first.body.token).not.toBe(second.body.token);

    // Se simula un regreso al panel después de la caducidad anterior.
    await pool.query("UPDATE sesiones_staff SET creado_en = NOW() - INTERVAL '2 days' WHERE usuario_id = $1", [staffId]);
    const profile = (credential: string) => request(app).get("/api/admin/profile").set("Authorization", `Bearer ${credential}`);
    expect((await profile(first.body.token)).status).toBe(200);
    const logout = (credential: string) => request(app).post("/api/auth/staff/logout").set("Authorization", `Bearer ${credential}`);
    expect((await logout(token)).status).toBe(403);
    expect((await logout(first.body.token)).status).toBe(204);
    expect((await profile(first.body.token)).status).toBe(401);
    expect((await profile(second.body.token)).status).toBe(200);
    await pool.query("UPDATE usuarios SET activo = FALSE WHERE id = $1", [staffId]);
    expect((await profile(second.body.token)).status).toBe(401);
  });
});
