import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { barberJson, type BarberAppointment, type Passport } from "../lib/barber";

export default function BarberPassport({ appointment, token, busy, error, onClose, onChange, onError }: {
  appointment: BarberAppointment;
  token: string;
  busy: boolean;
  error: string;
  onClose: () => void;
  onChange: (appointment: BarberAppointment, notes?: string) => Promise<boolean>;
  onError: (error: unknown) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [passport, setPassport] = useState<Passport | null>(null);
  const [failed, setFailed] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [notes, setNotes] = useState("");
  const id = appointment.id;

  useLayoutEffect(() => {
    const current = dialog.current;
    current?.showModal();
    return () => current?.close();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    barberJson<{ passport: Passport }>(token, `/barber/appointments/${id}/passport`, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setPassport(data.passport); })
      .catch(error => {
        if (controller.signal.aborted) return;
        setFailed(true);
        onError(error);
      });
    return () => controller.abort();
  }, [id, token, onError]);

  async function finish(event: FormEvent) {
    event.preventDefault();
    if (await onChange(appointment, notes)) onClose();
  }

  return <dialog ref={dialog} aria-labelledby="passport-title" className="admin-surface admin-modal-dialog responsive-dialog border border-border bg-card text-foreground backdrop:bg-black/65 md:max-w-lg"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 [overflow-wrap:anywhere]"><p className="text-xs font-bold uppercase tracking-widest text-accent">Pasaporte de estilo</p>
          <h2 id="passport-title" className="mt-2 font-editorial text-xl italic md:text-3xl">{appointment.cliente_nombre}</h2>
          <p className="mt-2 text-sm text-muted">{appointment.servicio_nombre}</p></div>
        <button type="button" onClick={onClose} disabled={busy} aria-label="Cerrar pasaporte" className="admin-action min-h-11 shrink-0"><X size={18} /></button>
      </div>
      <div className="my-3 space-y-3 border-y border-border/50 py-3 md:my-6 md:space-y-4 md:border-border md:py-5">
        {passport ? <>
          <dl className="space-y-4">
            <div><dt className="font-bold">Preferencia de atención</dt><dd className="whitespace-pre-wrap break-words text-sm text-muted">{passport.preferencia_atencion || "Sin preferencias registradas."}</dd></div>
            <div><dt className="font-bold">Alergias y notas del cliente</dt><dd className="whitespace-pre-wrap break-words text-sm text-muted">{passport.alergias_notas || "Sin información registrada."}</dd></div>
            {passport.notas_barbero && <div><dt className="font-bold">Notas de este corte</dt><dd className="whitespace-pre-wrap break-words text-sm text-muted">{passport.notas_barbero}</dd></div>}
          </dl>
          {passport.historial.length > 0 && <div><p className="font-bold">Tus notas anteriores</p><ul className="mt-2 list-disc space-y-2 pl-5 text-sm text-muted">
            {passport.historial.map((item, index) => <li key={index} className="whitespace-pre-wrap break-words">{item}</li>)}
          </ul></div>}
        </> : <p role={failed ? "alert" : "status"} className={`text-sm ${failed ? "text-negative" : "text-muted"}`}>{failed ? "No pudimos cargar el pasaporte." : "Cargando pasaporte…"}</p>}
      </div>
      {error && <p role="alert" className="mb-4 text-sm text-negative">{error}</p>}
      {appointment.estado === "confirmada" && <button type="button" disabled={busy} className="admin-primary" onClick={() => void onChange(appointment)}>Iniciar Atención</button>}
      {appointment.estado === "en_atencion" && (finalizing ? <form onSubmit={finish} className="space-y-4">
        <label className="block text-sm font-bold">Notas privadas del corte <span className="font-normal text-muted">(opcional)</span>
          <textarea autoFocus maxLength={2000} rows={4} className="admin-input mt-2" value={notes} onChange={event => setNotes(event.target.value)} />
        </label>
        <button type="submit" disabled={busy} className="admin-primary">Guardar y finalizar</button>
      </form> : <button type="button" disabled={busy} className="admin-primary" onClick={() => setFinalizing(true)}>Finalizar Corte</button>)}
  </dialog>;
}
