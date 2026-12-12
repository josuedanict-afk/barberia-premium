import { useLayoutEffect, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CalendarDays, Clock3, RotateCcw, Scissors, X } from "lucide-react";
import type { ClientAppointment } from "../lib/clientPortal";
import { cancellationDeadlineError, cancellationWindow } from "../lib/appointmentCancellation";
import SheetCloseButton from "./SheetCloseButton";

const states: Record<string, string> = {
  pendiente: "Pendiente", confirmada: "Confirmada", en_atencion: "En atención",
  completada: "Completada", cancelada: "Cancelada", no_asistio: "No asistió",
};
export function canCancel(item: ClientAppointment, now: number) {
  return (item.estado === "pendiente" || item.estado === "confirmada") &&
    Date.parse(item.inicio_en) - now >= cancellationWindow;
}

function dateLabel(item: ClientAppointment, compact = false) {
  return new Intl.DateTimeFormat("es-VE", {
    timeZone: item.zona_horaria, weekday: compact ? undefined : "long", day: "numeric", month: compact ? "short" : "long",
    year: compact ? "2-digit" : "numeric",
    hour: "2-digit", minute: "2-digit",
  }).format(new Date(item.inicio_en));
}

export function AppointmentSkeleton() {
  return <div role="status" aria-label="Cargando citas" className="grid gap-3 sm:grid-cols-2 md:gap-4">
    {[0, 1].map(item => <div key={item} aria-hidden="true" className="admin-surface space-y-2.5 p-3 motion-safe:animate-pulse md:space-y-4 md:border-t-2 md:border-t-gold md:p-5">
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
  const actionStyle = "admin-action min-h-11 !gap-1.5 !px-2.5 text-xs md:min-h-10 md:!gap-2 md:!px-3 md:text-sm";
  return <section aria-labelledby={sectionId}>
    <h3 id={sectionId} className="mb-2 font-display text-xl tracking-wide md:mb-4 md:text-3xl">{past ? "Citas pasadas" : "Próximas citas"}</h3>
    {items.length === 0 ? <p className="admin-surface px-3 py-2.5 text-xs text-admin-muted md:p-5 md:text-sm">
      {past ? "Aún no hay citas en tu historial." : "No tienes citas futuras."}
    </p> : <div className="grid gap-3 sm:grid-cols-2 md:gap-4">{items.map((item, index) =>
      <motion.article key={item.id} initial={reduced ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduced ? 0 : 0.3, delay: reduced ? 0 : Math.min(index, 6) * 0.055 }}
        className="admin-surface flex min-w-0 flex-col p-3 md:border-t-2 md:border-t-gold md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-1.5 md:gap-2">
          <p className="text-xs font-bold uppercase tracking-widest text-admin-muted">Reserva #{item.id}</p>
          <span data-status={item.estado} className="admin-badge rounded px-2 py-1 text-xs font-bold">{states[item.estado] ?? item.estado}</span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 md:contents">
          <h4 className="min-w-0 font-display text-xl leading-none tracking-wide [overflow-wrap:anywhere] md:mt-3 md:text-3xl">{item.servicio}</h4>
          <time dateTime={item.inicio_en} className="text-xs leading-tight text-admin-muted md:hidden">{dateLabel(item, true)}</time>
        </div>
        <div className="mb-1.5 mt-1.5 grid gap-2 text-xs md:mb-4 md:mt-4 md:text-sm">
          <p className="flex min-w-0 items-start gap-1.5 text-admin-muted [overflow-wrap:anywhere] md:gap-2"><Scissors aria-hidden="true" size={17} className="mt-0.5 size-3.5 shrink-0 text-admin-accent md:size-[17px]" /> {item.profesional}</p>
          <p className="hidden items-start gap-2 text-admin-muted md:flex"><Clock3 aria-hidden="true" size={17} className="mt-0.5 shrink-0 text-admin-accent" /> <time dateTime={item.inicio_en}>{dateLabel(item)}</time></p>
        </div>
        <div className="mt-auto border-t border-admin-border/50 pt-1.5 md:border-admin-border md:pt-3">
          {past ? <button type="button" className={actionStyle} onClick={() => onRepeat(item)}><RotateCcw aria-hidden="true" size={16} /> Volver a reservar</button>
            : canCancel(item, now) ? <button type="button" className={actionStyle + " !text-admin-negative hover:!bg-admin-negative/10"} onClick={() => onCancel(item)}><X aria-hidden="true" size={16} /> Cancelar cita</button>
            : (item.estado === "pendiente" || item.estado === "confirmada") && <div className="space-y-2">
              <span title={cancellationDeadlineError} className="inline-flex cursor-not-allowed">
                <button type="button" disabled aria-describedby={`cancel-deadline-${item.id}`}
                  className={actionStyle + " pointer-events-none !bg-admin-text/10 !text-admin-muted !opacity-100"}>
                  <X aria-hidden="true" size={16} /> Cancelar cita
                </button>
              </span>
              <p id={`cancel-deadline-${item.id}`} className="text-xs text-admin-muted md:text-sm">{cancellationDeadlineError}</p>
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
    className="admin-surface admin-modal-dialog responsive-dialog text-admin-text backdrop:bg-carbon/80">
    <SheetCloseButton onClose={onClose} disabled={busy} />
    <h2 id="client-cancel-title" className="flex items-center gap-2 pr-10 font-display text-xl tracking-wide md:gap-3 md:pr-0 md:text-3xl"><CalendarDays aria-hidden="true" className="shrink-0 text-admin-accent" /> Cancelar cita</h2>
    <p id="client-cancel-help" className="mt-2 text-xs leading-relaxed text-admin-muted [overflow-wrap:anywhere] md:mt-4 md:text-sm">
      ¿Quieres cancelar tu cita de <strong>{item.servicio}</strong>? Esta acción es definitiva.
    </p>
    <div className="mt-3 flex flex-wrap justify-end gap-2 md:mt-6">
      <button type="button" autoFocus disabled={busy} className="admin-action" onClick={onClose}>Conservar cita</button>
      <button type="button" disabled={busy} className="admin-action !border-admin-negative/50 !text-admin-negative hover:!bg-admin-negative/10" onClick={onConfirm}>
        <X aria-hidden="true" size={17} /> {busy ? "Cancelando…" : "Sí, cancelar"}
      </button>
    </div>
  </dialog>;
}
