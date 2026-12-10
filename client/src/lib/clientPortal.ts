export type ClientProfile = {
  nombre: string; email: string | null; telefono: string | null; avatar_url: string | null;
  preferencia_atencion: string | null; alergias_notas: string | null; fecha_nacimiento: string | null;
};
export type ProfileChanges = Partial<Omit<ClientProfile, "email" | "avatar_url">>;
export type ClientAppointment = {
  id: number; inicio_en: string; estado: string; servicio: string; profesional: string;
  servicio_id: number; profesional_id: number; zona_horaria: string;
};

export class ClientApiError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export async function clientJson<T>(path: string, token: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (options?.body) headers.set("Content-Type", "application/json");
  const response = await fetch(path, { ...options, headers, cache: "no-store" });
  const data: (T & { error?: string }) | null = await response.json().catch(() => null);
  if (!response.ok || !data) throw new ClientApiError(response.status, data?.error ?? "No pudimos completar la operación.");
  return data;
}
