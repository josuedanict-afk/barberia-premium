import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, expect, it, vi } from "vitest";
import { pool } from "../src/config/db.js";
import { app } from "../src/index.js";
import { processAppointmentConfirmations } from "../src/jobs/appointmentConfirmation.js";
import { markExpiredAppointments } from "../src/jobs/appointmentNoShows.js";

afterAll(() => pool.end());

it("solicita confirmación una sola vez y cancela con auditoría al vencer el plazo", async () => {
  const db = await pool.connect();
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  try {
    await db.query("BEGIN");
    // Las tablas temporales aíslan la tarea programada de las citas de la base local.
    await db.query(`CREATE TEMP TABLE citas (LIKE public.citas INCLUDING DEFAULTS INCLUDING CONSTRAINTS);
      CREATE TEMP TABLE auditoria_citas (LIKE public.auditoria_citas);
      ALTER TABLE auditoria_citas ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY,
        ALTER COLUMN registrado_en SET DEFAULT NOW();
      INSERT INTO citas (id, sucursal_id, profesional_id, servicio_id, cliente_nombre, inicio_en, fin_en,
        estado, precio_aplicado, duracion_aplicada_min, comision_pct_aplicado)
      SELECT id, 1, 1, 1, 'Cliente de prueba', NOW() + inicio, NOW() + inicio + INTERVAL '30 minutes',
        estado, 20, 30, 50
      FROM (VALUES (1, INTERVAL '29 minutes', 'pendiente'), (2, INTERVAL '31 minutes', 'pendiente'),
        (3, INTERVAL '25 minutes', 'confirmada'), (4, INTERVAL '5 minutes', 'en_atencion')) AS fixture(id, inicio, estado)`);

    await processAppointmentConfirmations(db);
    await processAppointmentConfirmations(db);
    expect(log.mock.calls).toHaveLength(2);
    expect(log.mock.calls.every(([message]) => typeof message === "string" && message.includes('Responde "SI"'))).toBe(true);
    const reminded = await db.query("SELECT id FROM citas WHERE recordatorio_enviado AND confirmacion_solicitada_en IS NOT NULL ORDER BY id");
    expect(reminded.rows).toEqual([{ id: 1 }, { id: 3 }]);

    await db.query(`UPDATE citas SET confirmacion_solicitada_en = NOW() - INTERVAL '9 minutes' WHERE id = 1;
      UPDATE citas SET estado_confirmacion = 'confirmada', confirmacion_solicitada_en = NOW() - INTERVAL '11 minutes' WHERE id = 3`);
    await processAppointmentConfirmations(db);
    expect((await db.query("SELECT estado FROM citas WHERE id = 1")).rows).toEqual([{ estado: "pendiente" }]);

    await db.query("UPDATE citas SET confirmacion_solicitada_en = NOW() - INTERVAL '10 minutes' WHERE id = 1");
    await processAppointmentConfirmations(db);
    await processAppointmentConfirmations(db);
    expect((await db.query("SELECT estado, estado_confirmacion FROM citas WHERE id = 1")).rows)
      .toEqual([{ estado: "cancelada", estado_confirmacion: "expirada" }]);
    expect((await db.query("SELECT estado FROM citas WHERE id = 3")).rows).toEqual([{ estado: "confirmada" }]);
    expect((await db.query("SELECT cita_id, estado_anterior, estado_nuevo, motivo FROM auditoria_citas")).rows)
      .toEqual([{ cita_id: 1, estado_anterior: "pendiente", estado_nuevo: "cancelada", motivo: expect.stringContaining("10 minutos") }]);

    // Las citas ya iniciadas corresponden a la tarea de inasistencias.
    await db.query(`UPDATE citas SET inicio_en = NOW() - INTERVAL '1 minute'
      WHERE id IN (1, 2, 3, 4);
      UPDATE citas SET recordatorio_enviado = TRUE, confirmacion_solicitada_en = NOW() - INTERVAL '11 minutes' WHERE id = 2`);
    await processAppointmentConfirmations(db);
    await markExpiredAppointments(db);
    await markExpiredAppointments(db);
    expect((await db.query("SELECT id, estado FROM citas ORDER BY id")).rows).toEqual([
      { id: 1, estado: "cancelada" }, { id: 2, estado: "no_asistio" },
      { id: 3, estado: "no_asistio" }, { id: 4, estado: "en_atencion" },
    ]);
    expect((await db.query(`SELECT cita_id, estado_anterior, motivo FROM auditoria_citas
      WHERE estado_nuevo = 'no_asistio' ORDER BY cita_id`)).rows).toEqual([
      { cita_id: 2, estado_anterior: "pendiente", motivo: "Cancelación automática por inasistencia / tiempo expirado" },
      { cita_id: 3, estado_anterior: "confirmada", motivo: "Cancelación automática por inasistencia / tiempo expirado" },
    ]);
  } finally {
    log.mockRestore();
    await db.query("ROLLBACK");
    db.release();
  }
});

it("valida el token, respeta el plazo y acepta reintentos de confirmación", async () => {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    await db.query(`CREATE TEMP TABLE citas (LIKE public.citas INCLUDING DEFAULTS INCLUDING CONSTRAINTS);
      INSERT INTO citas (id, sucursal_id, profesional_id, servicio_id, cliente_nombre, inicio_en, fin_en,
        precio_aplicado, duracion_aplicada_min, comision_pct_aplicado)
      VALUES (1, 1, 1, 1, 'Cliente de prueba', NOW() + INTERVAL '20 minutes', NOW() + INTERVAL '50 minutes', 20, 30, 50)`);
    const { token_gestion } = (await db.query<{ token_gestion: string }>("SELECT token_gestion FROM citas")).rows[0]!;
    // La API usa la misma conexión para que solo vea la tabla temporal.
    const query = vi.spyOn(pool, "query").mockImplementation(db.query.bind(db));
    try {
      const confirm = (token: string) => request(app).post("/api/appointments/1/confirm").send({ token_gestion: token });
      expect((await confirm(randomUUID())).status).toBe(404);
      expect((await confirm(token_gestion)).status).toBe(409);
      await db.query("UPDATE citas SET recordatorio_enviado = TRUE, confirmacion_solicitada_en = NOW() - INTERVAL '10 minutes'");
      expect((await confirm(token_gestion)).status).toBe(409);
      await db.query("UPDATE citas SET confirmacion_solicitada_en = NOW()");
      const response = await confirm(token_gestion);
      expect(response.status).toBe(200);
      expect(response.body.appointment.estado_confirmacion).toBe("confirmada");
      expect((await confirm(token_gestion)).status).toBe(200);
      expect((await db.query("SELECT estado_confirmacion FROM citas")).rows).toEqual([{ estado_confirmacion: "confirmada" }]);
    } finally { query.mockRestore(); }
  } finally {
    await db.query("ROLLBACK");
    db.release();
  }
});
