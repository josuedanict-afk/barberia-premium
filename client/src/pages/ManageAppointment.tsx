import { useEffect, useState } from "react";

type Appointment = { inicio_en: string; estado: string; servicio: string; profesional: string; zona_horaria: string };

export default function ManageAppointment({ token }: { token: string }) {
  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/appointments/manage/${encodeURIComponent(token)}`, { signal: controller.signal })
      .then(async (response) => { const data = await response.json() as { appointment?: Appointment; error?: string }; if (!response.ok || !data.appointment) throw new Error(data.error ?? "No se pudo cargar la cita."); return data.appointment; })
      .then(setAppointment)
      .catch((error: unknown) => { if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : "Error de conexión."); });
    return () => controller.abort();
  }, [token]);

  async function cancel() {
    if (!window.confirm("¿Cancelar esta cita? Esta acción no se puede deshacer.")) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/appointments/manage/${encodeURIComponent(token)}/cancel`, { method: "PATCH" });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "No se pudo cancelar la cita.");
      setAppointment((current) => current ? { ...current, estado: "cancelada" } : null);
      setMessage("Tu cita se canceló correctamente.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Error de conexión."); } finally { setBusy(false); }
  }

  const canCancel = appointment && ["pendiente", "confirmada"].includes(appointment.estado) && new Date(appointment.inicio_en).getTime() > Date.now() + 2 * 60 * 60_000;
  return <main className="flex min-h-screen items-center justify-center bg-carbon px-4 py-10 font-sans text-cream"><section className="w-full max-w-lg rounded-[6px] border border-gold/30 bg-[#2A2A2A] p-6 sm:p-8"><p className="text-xs uppercase tracking-[0.2em] text-gold">Barbería Premium</p><h1 className="mt-3 font-display text-5xl text-gold">Tu cita</h1>
    {appointment ? <div className="mt-6 space-y-3"><p><strong>Servicio:</strong> {appointment.servicio}</p><p><strong>Profesional:</strong> {appointment.profesional}</p><p><strong>Fecha:</strong> {new Date(appointment.inicio_en).toLocaleString("es-VE", { timeZone: appointment.zona_horaria, dateStyle: "full", timeStyle: "short" })}</p><p className="capitalize"><strong>Estado:</strong> {appointment.estado.replace("_", " ")}</p>{canCancel && <button disabled={busy} onClick={cancel} className="mt-3 rounded-[4px] border border-[#C1292E] px-4 py-2 text-cream hover:bg-[#C1292E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold disabled:opacity-50">Cancelar cita</button>}</div> : !message && <p role="status" className="mt-5">Cargando cita…</p>}
    {message && <p role="status" className="mt-5 text-gold">{message}</p>}<a href="/" className="mt-7 inline-block text-sm text-gold underline-offset-4 hover:underline">Volver al inicio</a></section></main>;
}
