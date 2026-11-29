import { beforeAll, afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { randomBytes } from "node:crypto";
import { app } from "../src/index.js";
import { pool } from "../src/config/db.js";

const email = `test-${randomBytes(8).toString("hex")}@example.test`;
const password = "PruebaSegura123";
let userId: number;
let token: string;

describe("autenticación", () => {
  beforeAll(() => { process.env.JWT_SECRET ??= randomBytes(32).toString("hex"); });
  afterAll(async () => {
    if (userId) await pool.query("DELETE FROM usuarios WHERE id = $1", [userId]);
    await pool.end();
  });

  it("registra un cliente sin revelar la contraseña", async () => {
    const response = await request(app).post("/api/auth/register").send({ nombre: "Cliente Prueba", email, password, rol: "cliente" });
    expect(response.status).toBe(201);
    expect(response.body.user.rol).toBe("cliente");
    expect(response.body.user.password_hash).toBeUndefined();
    userId = response.body.user.id;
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
});
