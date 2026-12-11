export const staffRoles = { admin: "Administración", recepcion: "Recepción", profesional: "Profesional" };
export type StaffProfile = { nombre: string; email: string | null; telefono: string | null; avatar_url: string | null; rol: keyof typeof staffRoles; sucursal: string | null; zona_horaria?: string | null };
export type Notify = (kind: "success" | "error", message: string) => void;
export type OperationsContext = { zona_horaria: string; professionals: { id: number; nombre: string }[] };

export const paymentMethods: Record<string, string> = { efectivo: "Efectivo", tarjeta: "Tarjeta", transferencia: "Pago Móvil" };

export async function adminJson<T>(token: string, url: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (options?.body) headers.set("Content-Type", "application/json");
  const response = await fetch(url, { ...options, headers });
  const data = await response.json().catch(() => null) as T & { error?: string } | null;
  if (!response.ok || !data) throw new Error(data?.error ?? "No se pudo completar la operación.");
  return data;
}

export function branchDay(timeZone: string, date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  return ["year", "month", "day"].map(type => parts.find(part => part.type === type)?.value).join("-");
}

export function branchDateTime(value: string, timeZone: string) {
  return new Intl.DateTimeFormat("es-VE", { timeZone, dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}
