import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import SheetCloseButton from "./SheetCloseButton";

export function canCancelFutureAppointment(item: { estado: string; inicio_en: string }, now: number) {
  return (item.estado === "pendiente" || item.estado === "confirmada") && Date.parse(item.inicio_en) - now >= 2 * 60 * 60 * 1000;
}

export default function CancelAppointmentDialog({ name, reasonRequired, onClose, onConfirm }: {
  name: string;
  reasonRequired: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || (reasonRequired && !reason.trim())) return;
    setBusy(true);
    setError("");
    try {
      await onConfirm(reason.trim());
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo cancelar la cita.");
      setBusy(false);
    }
  }

  return <dialog ref={dialog} aria-labelledby="staff-cancel-title" aria-describedby="staff-cancel-details"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
    className="admin-surface admin-modal-dialog responsive-dialog text-foreground backdrop:bg-photo-surface/70">
    <SheetCloseButton onClose={onClose} disabled={busy} />
    <h2 id="staff-cancel-title" className="pr-10 font-display text-xl text-negative md:pr-0 md:text-3xl">Cancelar cita</h2>
    <p id="staff-cancel-details" className="mt-2 text-xs [overflow-wrap:anywhere] md:mt-3 md:text-sm">Se cancelará la cita de {name}.</p>
    <form onSubmit={submit} className="mt-3 space-y-2.5 md:mt-5 md:space-y-4">
      <label className="block text-sm font-bold">Motivo {reasonRequired ? "(obligatorio)" : "(opcional)"}
        <textarea rows={3} maxLength={1000} required={reasonRequired} value={reason} onChange={event => setReason(event.target.value)}
          className="admin-input mt-2" />
      </label>
      {error && <p role="alert" className="text-sm text-negative">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" autoFocus onClick={onClose} disabled={busy} className="admin-action">Volver</button>
        <button type="submit" disabled={busy || (reasonRequired && !reason.trim())} className="admin-action admin-action-destructive">
          {busy ? "Cancelando…" : "Confirmar cancelación"}
        </button>
      </div>
    </form>
  </dialog>;
}
