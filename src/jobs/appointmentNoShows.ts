import schedule from "node-schedule";
import type { Pool } from "pg";
import { pool } from "../config/db.js";

export async function markExpiredAppointments(db: Pick<Pool, "query"> = pool): Promise<void> {
  // El cambio de estado y la auditoría se confirman juntos, incluso con varios servidores.
  await db.query(`WITH expiradas AS (
    SELECT id, estado FROM citas
    WHERE estado IN ('pendiente', 'confirmada') AND inicio_en < statement_timestamp()
    ORDER BY id
    FOR UPDATE
  ), inasistencias AS (
    UPDATE citas c SET estado = 'no_asistio'
    FROM expiradas e WHERE c.id = e.id
    RETURNING c.id, e.estado AS estado_anterior
  )
  INSERT INTO auditoria_citas (cita_id, estado_anterior, estado_nuevo, motivo)
  SELECT id, estado_anterior, 'no_asistio', 'Cancelación automática por inasistencia / tiempo expirado'
  FROM inasistencias`);
}

export function startAppointmentNoShowJob(): void {
  let running = false;
  async function run() {
    if (running) return;
    running = true;
    try {
      await markExpiredAppointments();
    } catch (error) {
      console.error("Error al registrar las inasistencias", error);
    } finally {
      running = false;
    }
  }

  schedule.scheduleJob("0 * * * *", run);
  void run();
}
