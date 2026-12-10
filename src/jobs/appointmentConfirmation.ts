import schedule from "node-schedule";
import type { Pool } from "pg";
import { pool } from "../config/db.js";

export function logAppointmentConfirmationReminder(id: number): void {
  console.log(`[WhatsApp simulado · cita #${id}] Tu cita en Barbería Premium se acerca. Responde "SI" en los próximos 10 minutos para confirmarla. Si no recibimos tu confirmación, la cita se cancelará automáticamente.`);
}

export async function processAppointmentConfirmations(db: Pick<Pool, "query"> = pool): Promise<void> {
  // El bloqueo coordina la expiración con respuestas del cliente y cambios del staff.
  await db.query(`WITH vencidas AS (
    SELECT id, estado FROM citas
    WHERE estado IN ('pendiente', 'confirmada') AND estado_confirmacion = 'pendiente'
      AND inicio_en > statement_timestamp()
      AND recordatorio_enviado AND confirmacion_solicitada_en <= statement_timestamp() - INTERVAL '10 minutes'
    FOR UPDATE SKIP LOCKED
  ), canceladas AS (
    UPDATE citas c SET estado = 'cancelada', estado_confirmacion = 'expirada'
    FROM vencidas v WHERE c.id = v.id
    RETURNING c.id, v.estado AS estado_anterior
  )
  INSERT INTO auditoria_citas (cita_id, estado_anterior, estado_nuevo, motivo)
  SELECT id, estado_anterior, 'cancelada',
    'Cancelación automática: el cliente no confirmó dentro de los 10 minutos del recordatorio.'
  FROM canceladas`);

  const { rows } = await db.query<{ id: number }>(`WITH por_recordar AS (
    SELECT id FROM citas
    WHERE estado IN ('pendiente', 'confirmada') AND estado_confirmacion = 'pendiente'
      AND NOT recordatorio_enviado AND inicio_en > statement_timestamp()
      AND inicio_en <= statement_timestamp() + INTERVAL '30 minutes'
    FOR UPDATE SKIP LOCKED
  )
  UPDATE citas c SET recordatorio_enviado = TRUE, confirmacion_solicitada_en = clock_timestamp()
  FROM por_recordar p WHERE c.id = p.id
  RETURNING c.id`);

  for (const { id } of rows) logAppointmentConfirmationReminder(id);
}

export function startAppointmentConfirmationJob(): void {
  let running = false;
  async function run() {
    if (running) return;
    running = true;
    try {
      await processAppointmentConfirmations();
    } catch (error) {
      console.error("Error al procesar las confirmaciones de citas", error);
    } finally {
      running = false;
    }
  }

  schedule.scheduleJob("*/10 * * * * *", run);
  void run();
}
