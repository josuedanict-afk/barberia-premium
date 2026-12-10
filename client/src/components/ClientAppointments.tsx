import { useLayoutEffect, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CalendarDays, Clock3, RotateCcw, Scissors, X } from "lucide-react";
import type { ClientAppointment } from "../lib/clientPortal";
import { cancellationDeadlineError, cancellationWindow } from "../lib/appointmentCancellation";

const states: Record<string, string> = {
  pendiente: "Pendiente", confirmada: "Confirmada", en_atencion: "En atención",
  completada: "Completada", cancelada: "Cancelada", no_asistio: "No asistió",
};
export function canCancel(item: ClientAppointment, now: number) {
  return (item.estado === "pendiente" || item.estado === "confirmada") &&
    Date.parse(item.inicio_en) - now >= cancellationWindow;
}

function dateLabel(item: ClientAppointment) {
  return new Intl.DateTimeFormat("es-VE", {
    timeZone: item.zona_horaria, weekday: "long", day: "numeric", month: "long", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  }).format(new Date(item.inicio_en));
}

export function AppointmentSkeleton() {
  return <div role="status" aria-label="Cargando citas" className="grid gap-4 sm:grid-cols-2">
    {[0, 1].map(item => <div key={item} aria-hidden="true" className="admin-surface space-y-4 border-t-2 border-t-gold p-5 motion-safe:animate-pulse">
      <div className="h-3 w-24 rounded bg-admin-text/15" />
      <div className="h-6 w-3/5 rounded bg-admin-text/15" />
      <div className="h-3 w-4/5 rounded bg-admin-text/10" />
      <div className="h-9 w-36 rounded bg-admin-text/10" />
    </div>)}
  </div>;
}

export function AppointmentGroup({ items, past, now, onCancel, onRepeat }: {
  items: ClientAppointment[]; past: boolean; now: number;
  onCancel: (item: ClientAppointment) => void; onRepeat: (item: ClientAppointment) => void;
}) {
  const reduced = useReducedMotion();
  const sectionId = past ? "client-past-title" : "client-upcoming-title";
  return <section aria-labelledby={sectionId}>
    <h3 id={sectionId} className="mb-4 font-display text-3xl tracking-wide">{past ? "Citas pasadas" : "Próximas citas"}</h3>
    {items.length === 0 ? <p className="admin-surface p-5 text-sm text-admin-muted">
      {past ? "Aún no hay citas en tu historial." : "No tienes citas futuras."}
    </p> : <div className="grid gap-4 sm:grid-cols-2">{items.map((item, index) =>
      <motion.article key={item.id} initial={reduced ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduced ? 0 : 0.3, delay: reduced ? 0 : Math.min(index, 6) * 0.055 }}
        className="admin-surface flex min-w-0 flex-col border-t-2 border-t-gold p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-widest text-admin-muted">Reserva #{item.id}</p>
          <span data-status={item.estado} className="admin-badge rounded px-2 py-1 text-xs font-bold">{states[item.estado] ?? item.estado}</span>
        </div>
        <h4 className="mt-3 break-words font-display text-3xl leading-none tracking-wide">{item.servicio}</h4>
        <div className="mb-4 mt-4 grid gap-2 text-sm">
          <p className="flex items-start gap-2 text-admin-muted"><Scissors aria-hidden="true" size={17} className="mt-0.5 shrink-0 text-admin-accent" /> {item.profesional}</p>
          <p className="flex items-start gap-2 text-admin-muted"><Clock3 aria-hidden="true" size={17} className="mt-0.5 shrink-0 text-admin-accent" /> <time dateTime={item.inicio_en}>{dateLabel(item)}</time></p>
        </div>
        <div className="mt-auto border-t border-admin-border pt-3">
          {past ? <button type="button" className="admin-action" onClick={() => onRepeat(item)}><RotateCcw aria-hidden="true" size={16} /> Volver a reservar</button>
            : canCancel(item, now) ? <button type="button" className="admin-action !text-admin-negative hover:!bg-admin-negative/10" onClick={() => onCancel(item)}><X aria-hidden="true" size={16} /> Cancelar cita</button>
            : (item.estado === "pendiente" || item.estado === "confirmada") && <div className="space-y-2">
              <span title={cancellationDeadlineError} className="inline-flex cursor-not-allowed">
                <button type="button" disabled aria-describedby={`cancel-deadline-${item.id}`}
                  className="admin-action pointer-events-none !bg-admin-text/10 !text-admin-muted !opacity-100">
                  <X aria-hidden="true" size={16} /> Cancelar cita
                </button>
              </span>
              <p id={`cancel-deadline-${item.id}`} className="text-sm text-admin-muted">{cancellationDeadlineError}</p>
            </div>}
        </div>
      </motion.article>)}</div>}
  </section>;
}

export function CancelAppointmentDialog({ item, busy, onClose, onConfirm }: {
  item: ClientAppointment; busy: boolean; onClose: () => void; onConfirm: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    // El diálogo mantiene el foco dentro de la confirmación.
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return <dialog ref={ref} aria-labelledby="client-cancel-title" aria-describedby="client-cancel-help"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
    className="admin-surface admin-modal-dialog m-auto w-[calc(100%-2rem)] max-w-md p-6 text-admin-text backdrop:bg-carbon/80">
    <h2 id="client-cancel-title" className="flex items-center gap-3 font-display text-4xl tracking-wide"><CalendarDays aria-hidden="true" className="text-admin-accent" /> Cancelar cita</h2>
    <p id="client-cancel-help" className="mt-4 text-sm leading-relaxed text-admin-muted">
      ¿Quieres cancelar tu cita de <strong>{item.servicio}</strong>? Esta acción es definitiva.
    </p>
    <div className="mt-6 flex flex-wrap justify-end gap-2">
      <button type="button" autoFocus disabled={busy} className="admin-action" onClick={onClose}>Conservar cita</button>
      <button type="button" disabled={busy} className="admin-action !border-admin-negative/50 !text-admin-negative hover:!bg-admin-negative/10" onClick={onConfirm}>
        <X aria-hidden="true" size={17} /> {busy ? "Cancelando…" : "Sí, cancelar"}
      </button>
    </div>
  </dialog>;
}
