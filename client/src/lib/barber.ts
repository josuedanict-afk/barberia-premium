export type Availability = "disponible" | "descanso" | "ocupado";
export type BarberProfile = {
  nombre: string;
  avatar_url: string | null;
  foto_url: string | null;
  bio: string | null;
  especialidades: string | null;
  instagram_url: string | null;
  tiktok_url: string | null;
  estado_disponibilidad: Availability;
  zona_horaria: string;
};
export type BarberAppointment = {
  id: number;
  cliente_nombre: string;
  servicio_nombre: string;
  inicio_en: string;
  fin_en: string;
  fecha_local: string;
  estado: "pendiente" | "confirmada" | "en_atencion" | "completada" | "cancelada" | "no_asistio";
};
export type BarberStats = {
  citas_hoy: number;
  cortes_hoy: number;
  estimadas_hoy: string;
  comisiones_hoy: string;
  comisiones_semana: string;
};
export type Passport = {
  preferencia_atencion: string | null;
  alergias_notas: string | null;
  notas_barbero: string | null;
  historial: string[];
};

export class BarberRequestError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export async function barberJson<T>(token: string, path: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (options?.body) headers.set("Content-Type", "application/json");
  const response = await fetch(`/api${path}`, { ...options, headers, cache: "no-store" });
  const data = response.status === 204 ? undefined : await response.json().catch(() => null);
  if (!response.ok || data === null) throw new BarberRequestError(response.status, data?.error ?? "No se pudo completar la operación.");
  return data as T;
}

export const barberTime = new Intl.DateTimeFormat("es-VE", { timeZone: "America/Caracas", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const barberDate = new Intl.DateTimeFormat("es-VE", { timeZone: "America/Caracas", weekday: "long", day: "numeric", month: "long" });
export const barberMoney = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const appointmentLabels: Record<BarberAppointment["estado"], string> = {
  pendiente: "Pendiente", confirmada: "Confirmada", en_atencion: "En atención",
  completada: "Completada", cancelada: "Cancelada", no_asistio: "No asistió",
};
