import AppointmentStatusBadge from "./AppointmentStatusBadge";
import { useLayoutEffect, useRef } from "react";
import { TapButton, useMotionAllowed } from "./TapButton";
import { motion } from "framer-motion";
import { CalendarDays, RotateCcw, Scissors, X } from "lucide-react";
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
    {[0, 1].map(item => <div key={item} aria-hidden="true" className="admin-surface space-y-2.5 p-3 motion-safe:animate-pulse md:space-y-4 md:border-t-2 md:border-t-accent-gold md:p-5">
      <div className="h-3 w-24 rounded bg-foreground/15" />
      <div className="h-6 w-3/5 rounded bg-foreground/15" />
      <div className="h-3 w-4/5 rounded bg-foreground/10" />
      <div className="h-9 w-36 rounded bg-foreground/10" />
    </div>)}
  </div>;
}

export function AppointmentGroup({ items, past, now, onCancel, onRepeat }: {
  items: ClientAppointment[]; past: boolean; now: number;
  onCancel: (item: ClientAppointment) => void; onRepeat: (item: ClientAppointment) => void;
}) {
  const reduced = !useMotionAllowed();
  const sectionId = past ? "client-past-title" : "client-upcoming-title";
  const actionStyle = "inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-bold text-accent hover:bg-accent-gold/10 focus-visible:outline-accent";
  return <section aria-labelledby={sectionId}>
    <h3 id={sectionId} className="mb-3 font-editorial text-xl italic md:mb-4 md:text-2xl">{past ? "Citas pasadas" : "Próximas citas"}</h3>
    {items.length === 0 ? <p className="admin-surface px-3 py-2.5 text-xs text-muted md:p-5 md:text-sm">
      {past ? "Aún no hay citas en tu historial." : "No tienes citas futuras."}
    </p> : <div className="grid gap-3 sm:grid-cols-2 md:gap-4">{items.map((item, index) =>
      <motion.article key={item.id} initial={reduced ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
        transition={{ type: "tween", ease: [0.16, 1, 0.3, 1], duration: reduced ? 0 : 0.4, delay: reduced ? 0 : Math.min(index, 6) * 0.055 }}
        className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-md shadow-black/5 focus-within:border-accent-gold/60 hover:border-accent-gold/60 motion-safe:transition-colors">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 md:px-6">
          <p className="text-xs font-bold uppercase tracking-widest text-muted">Reserva #{item.id}</p>
          <AppointmentStatusBadge status={item.estado} label={states[item.estado] ?? item.estado} />
        </div>
        <div className="flex-1 px-4 py-4 md:px-6">
          <h4 className="font-display text-3xl leading-tight tracking-wide [overflow-wrap:anywhere]">{item.servicio}</h4>
          <p className="mt-1 flex items-start gap-2 text-sm text-muted [overflow-wrap:anywhere]">
            <Scissors aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-accent" />{item.profesional}
          </p>
        </div>
        <div className="relative mx-4 border-t border-dashed border-accent-gold/50 py-3 before:absolute before:-left-6 before:-top-2 before:size-4 before:rounded-full before:bg-background after:absolute after:-right-6 after:-top-2 after:size-4 after:rounded-full after:bg-background">
          <time dateTime={item.inicio_en} className="flex items-center gap-2 text-sm font-bold">
            <CalendarDays aria-hidden="true" size={17} className="shrink-0 text-accent" />
            <span className="md:hidden">{dateLabel(item, true)}</span><span className="hidden md:inline">{dateLabel(item)}</span>
          </time>
          {past ? <TapButton type="button" className={actionStyle} onClick={() => onRepeat(item)}><RotateCcw aria-hidden="true" size={16} /> Volver a reservar</TapButton>
            : canCancel(item, now) ? <TapButton type="button" className={actionStyle + " !text-muted hover:!text-negative"} onClick={() => onCancel(item)}><X aria-hidden="true" size={16} /> Cancelar cita</TapButton>
            : (item.estado === "pendiente" || item.estado === "confirmada") && <div className="space-y-2">
              <span title={cancellationDeadlineError} className="inline-flex cursor-not-allowed">
                <button type="button" disabled aria-describedby={`cancel-deadline-${item.id}`}
                  className={actionStyle + " pointer-events-none !bg-foreground/10 !text-muted !opacity-100"}>
                  <X aria-hidden="true" size={16} /> Cancelar cita
                </button>
              </span>
              <p id={`cancel-deadline-${item.id}`} className="text-xs text-muted md:text-sm">{cancellationDeadlineError}</p>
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
    className="admin-surface admin-modal-dialog responsive-dialog text-foreground backdrop:bg-carbon/80">
    <SheetCloseButton onClose={onClose} disabled={busy} />
    <h2 id="client-cancel-title" className="flex items-center gap-2 pr-10 font-display text-xl tracking-wide md:gap-3 md:pr-0 md:text-3xl"><CalendarDays aria-hidden="true" className="shrink-0 text-accent" /> Cancelar cita</h2>
    <p id="client-cancel-help" className="mt-2 text-xs leading-relaxed text-muted [overflow-wrap:anywhere] md:mt-4 md:text-sm">
      ¿Quieres cancelar tu cita de <strong>{item.servicio}</strong>? Esta acción es definitiva.
    </p>
    <div className="mt-3 flex flex-wrap justify-end gap-2 md:mt-6">
      <button type="button" autoFocus disabled={busy} className="admin-action" onClick={onClose}>Conservar cita</button>
      <button type="button" disabled={busy} className="admin-action !border-negative/50 !text-negative hover:!bg-negative/10" onClick={onConfirm}>
        <X aria-hidden="true" size={17} /> {busy ? "Cancelando…" : "Sí, cancelar"}
      </button>
    </div>
  </dialog>;
}
