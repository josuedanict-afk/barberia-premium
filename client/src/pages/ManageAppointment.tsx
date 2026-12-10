import { useEffect, useState } from "react";
import { useFocusRefresh } from "../lib/useFocusRefresh";
import { cancellationWindow } from "../lib/appointmentCancellation";

type Appointment = {
  id: number; inicio_en: string; estado: string; servicio: string; profesional: string; zona_horaria: string;
  estado_confirmacion: "pendiente" | "confirmada" | "expirada"; confirmacion_vence_en: string | null;
};

export default function ManageAppointment({ token }: { token: string }) {
  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const revision = useFocusRefresh(true);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/appointments/manage/${encodeURIComponent(token)}`, { signal: controller.signal })
      .then(async (response) => { const data = await response.json() as { appointment?: Appointment; error?: string }; if (!response.ok || !data.appointment) throw new Error(data.error ?? "No se pudo cargar la cita."); return data.appointment; })
      .then(setAppointment)
      .catch((error: unknown) => { if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : "Error de conexión."); });
    return () => controller.abort();
  }, [token, revision]);

  async function confirm(id: number) {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/appointments/${id}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token_gestion: token }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "No se pudo confirmar la cita.");
      setAppointment(current => current ? { ...current, estado_confirmacion: "confirmada" } : null);
      setMessage("Tu cita quedó confirmada.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Error de conexión."); } finally { setBusy(false); }
  }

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

  const active = appointment && ["pendiente", "confirmada"].includes(appointment.estado);
  const canConfirm = active && appointment.estado_confirmacion === "pendiente";
  const canCancel = active && Date.parse(appointment.inicio_en) - Date.now() >= cancellationWindow;
  return <main className="flex min-h-screen items-center justify-center bg-carbon px-4 py-10 font-sans text-cream"><section className="w-full max-w-lg rounded-[6px] border border-gold/30 bg-[#2A2A2A] p-6 sm:p-8"><p className="text-xs uppercase tracking-[0.2em] text-gold">Barbería Premium</p><h1 className="mt-3 font-display text-5xl text-gold">Tu cita</h1>
    {appointment ? <div className="mt-6 space-y-3"><p><strong>Servicio:</strong> {appointment.servicio}</p><p><strong>Profesional:</strong> {appointment.profesional}</p><p><strong>Fecha:</strong> {new Date(appointment.inicio_en).toLocaleString("es-VE", { timeZone: appointment.zona_horaria, dateStyle: "full", timeStyle: "short" })}</p><p className="capitalize"><strong>Estado:</strong> {appointment.estado.replace("_", " ")}</p>{canCancel && <button disabled={busy} onClick={cancel} className="mt-3 rounded-[4px] border border-[#C1292E] px-4 py-2 text-cream hover:bg-[#C1292E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold disabled:opacity-50">Cancelar cita</button>}</div> : !message && <p role="status" className="mt-5">Cargando cita…</p>}
    {canConfirm && <div className="mt-5 space-y-3">
      <p className="text-sm">{appointment.confirmacion_vence_en
        ? `Puedes confirmar hasta las ${new Date(appointment.confirmacion_vence_en).toLocaleTimeString("es-VE", { timeZone: appointment.zona_horaria, hour: "numeric", minute: "2-digit", second: "2-digit" })} (hora de la barbería).`
        : "La confirmación se habilita 30 minutos antes de tu cita. Tendrás 10 minutos para responder."}</p>
      <button type="button" disabled={busy} onClick={() => void confirm(appointment.id)} className="rounded bg-gold px-4 py-2 font-bold text-carbon focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:opacity-50">Confirmar asistencia</button>
    </div>}
    {active && appointment.estado_confirmacion === "confirmada" && <p className="mt-5 text-gold">Asistencia confirmada.</p>}
    {appointment?.estado_confirmacion === "expirada" && <p className="mt-5">La cita se canceló al vencer el plazo de confirmación.</p>}
    {message && <p role="status" className="mt-5 text-gold">{message}</p>}<a href="/" className="mt-7 inline-block text-sm text-gold underline-offset-4 hover:underline">Volver al inicio</a></section></main>;
}
