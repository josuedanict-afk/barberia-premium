import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import { X } from "lucide-react";
import { barberJson, type BarberAppointment, type Passport } from "../lib/barber";

export default function BarberPassport({ appointment, token, reduced, busy, error, onClose, onChange, onError }: {
  appointment: BarberAppointment;
  token: string;
  reduced: boolean;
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

  return <dialog ref={dialog} aria-labelledby="passport-title" className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-auto rounded-md bg-transparent text-foreground backdrop:bg-black/65"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <motion.article initial={reduced ? false : { opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: reduced ? 0 : 0.23 }} className="border border-border bg-card p-5 sm:p-8">
      <div className="flex items-start justify-between gap-3">
        <div><p className="text-xs font-bold uppercase tracking-widest text-accent">Pasaporte de estilo</p>
          <h2 id="passport-title" className="mt-2 break-words font-editorial text-3xl italic">{appointment.cliente_nombre}</h2>
          <p className="mt-2 text-sm text-muted">{appointment.servicio_nombre}</p></div>
        <button type="button" onClick={onClose} disabled={busy} aria-label="Cerrar pasaporte" className="admin-action"><X size={18} /></button>
      </div>
      <div className="my-6 space-y-4 border-y border-border py-5">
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
    </motion.article>
  </dialog>;
}
