import type { PoolClient } from "pg";

// El perfil ya debe estar bloqueado para proteger también los intervalos vacíos.
export function lockConflicts(client: PoolClient, professionalId: number, start: string, end: string, excludeId?: number) {
  return client.query<{ id: number }>(`SELECT c.id FROM citas c JOIN servicios s ON s.id = c.servicio_id
    WHERE c.profesional_id = $1 AND c.estado IN ('pendiente', 'confirmada', 'en_atencion')
      AND c.inicio_en < $3::timestamptz
      AND GREATEST(c.fin_en, c.inicio_en + make_interval(mins => c.duracion_aplicada_min + s.buffer_min)) > $2::timestamptz
      AND c.id IS DISTINCT FROM $4::int
    FOR UPDATE OF c`, [professionalId, start, end, excludeId ?? null]);
}
