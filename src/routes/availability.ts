import { Router, type Request, type Response, type NextFunction } from "express";
import { pool } from "../config/db.js";

export const availabilityRouter = Router();
const idPattern = /^[1-9]\d*$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

type Service = { id: number; sucursal_id: number; duracion_min: number; buffer_min: number; zona_horaria: string };
type Schedule = { profesional_id: number; start_min: number; end_min: number };
type Occupied = { profesional_id: number; start_min: number; end_min: number };

function validDate(value: string): boolean {
  if (!datePattern.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function timeLabel(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

availabilityRouter.get("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { service_id, date, professional_id, include_scheduled } = req.query;
    if (include_scheduled !== undefined && include_scheduled !== "true") {
      res.status(400).json({ error: "Formato de disponibilidad inválido" }); return;
    }
    if (typeof service_id !== "string" || !idPattern.test(service_id) || !Number.isSafeInteger(Number(service_id)) || typeof date !== "string" || !validDate(date) || (professional_id !== undefined && (typeof professional_id !== "string" || !idPattern.test(professional_id) || !Number.isSafeInteger(Number(professional_id))))) {
      res.status(400).json({ error: "Parámetros de disponibilidad inválidos" }); return;
    }
    const serviceResult = await pool.query<Service>("SELECT s.id, s.sucursal_id, s.duracion_min, s.buffer_min, b.zona_horaria FROM servicios s JOIN sucursales b ON b.id = s.sucursal_id WHERE s.id = $1 AND s.activo AND b.activa", [Number(service_id)]);
    const service = serviceResult.rows[0];
    if (!service) { res.status(404).json({ error: "Servicio no encontrado" }); return; }
    const day = new Date(`${date}T12:00:00Z`).getUTCDay();
    const schedules = await pool.query<Schedule>(`SELECT h.profesional_id,
      EXTRACT(EPOCH FROM h.hora_inicio) / 60 AS start_min,
      EXTRACT(EPOCH FROM h.hora_fin) / 60 AS end_min
      FROM horarios_profesional h
      JOIN perfiles_profesional p ON p.usuario_id = h.profesional_id
      JOIN usuarios u ON u.id = p.usuario_id
      WHERE h.dia_semana = $1 AND p.sucursal_id = $2 AND p.activo AND u.activo
        AND ($3::int IS NULL OR h.profesional_id = $3)`, [day, service.sucursal_id, professional_id === undefined ? null : Number(professional_id)]);
    if (schedules.rows.length === 0) {
      res.json(include_scheduled ? { available: [], scheduled: [] } : []); return;
    }
    const occupied = await pool.query<Occupied>(`SELECT c.profesional_id,
      EXTRACT(EPOCH FROM ((c.inicio_en AT TIME ZONE $2) - ($1::date)::timestamp)) / 60 AS start_min,
      EXTRACT(EPOCH FROM ((GREATEST(c.fin_en, c.inicio_en + make_interval(mins => c.duracion_aplicada_min + s.buffer_min)) AT TIME ZONE $2) - ($1::date)::timestamp)) / 60 AS end_min
      FROM citas c JOIN servicios s ON s.id = c.servicio_id
      WHERE c.sucursal_id = $3 AND c.estado IN ('pendiente', 'confirmada', 'en_atencion')
        AND c.inicio_en < (($1::date + 1)::timestamp AT TIME ZONE $2)
        AND GREATEST(c.fin_en, c.inicio_en + make_interval(mins => c.duracion_aplicada_min + s.buffer_min)) > (($1::date)::timestamp AT TIME ZONE $2)
        AND ($4::int IS NULL OR c.profesional_id = $4)`, [date, service.zona_horaria, service.sucursal_id, professional_id === undefined ? null : Number(professional_id)]);
    const blocks = await pool.query<{ profesional_id: number | null; start_min: number; end_min: number }>(`SELECT profesional_id,
      EXTRACT(EPOCH FROM ((inicio_en AT TIME ZONE $2) - ($1::date)::timestamp)) / 60 AS start_min,
      EXTRACT(EPOCH FROM ((fin_en AT TIME ZONE $2) - ($1::date)::timestamp)) / 60 AS end_min
      FROM bloqueos_agenda WHERE sucursal_id = $3 AND retirado_en IS NULL
        AND inicio_en < (($1::date + 1)::timestamp AT TIME ZONE $2)
        AND fin_en > (($1::date)::timestamp AT TIME ZONE $2)
        AND (profesional_id IS NULL OR $4::int IS NULL OR profesional_id = $4)`, [date, service.zona_horaria, service.sucursal_id, professional_id === undefined ? null : Number(professional_id)]);
    const duration = service.duracion_min + service.buffer_min;
    const slots = new Set<number>();
    const scheduled = new Set<number>();
    for (const schedule of schedules.rows) {
      const start = Number(schedule.start_min);
      const end = Number(schedule.end_min);
      for (let minute = start; minute + duration <= end; minute += duration) {
        scheduled.add(minute);
        const conflict = occupied.rows.some((booking) => booking.profesional_id === schedule.profesional_id && minute < Number(booking.end_min) && minute + duration > Number(booking.start_min));
        const blocked = blocks.rows.some((block) => (block.profesional_id === null || block.profesional_id === schedule.profesional_id) && minute < Number(block.end_min) && minute + duration > Number(block.start_min));
        if (!conflict && !blocked) slots.add(minute);
      }
    }
    const available = [...slots].sort((a, b) => a - b).map(timeLabel);
    res.json(include_scheduled ? { available, scheduled: [...scheduled].sort((a, b) => a - b).map(timeLabel) } : available);
  } catch (error) { next(error); }
});
