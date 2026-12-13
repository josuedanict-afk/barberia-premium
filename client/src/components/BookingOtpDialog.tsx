import { TapButton } from "./TapButton";
import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import SheetCloseButton from "./SheetCloseButton";

type Props = {
  contact: string; busy: boolean; error: string; toast: string;
  onClose: () => void; onResend: () => void; onConfirm: (code: string) => void;
};

export default function BookingOtpDialog({ contact, busy, error, toast, onClose, onResend, onConfirm }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [code, setCode] = useState("");

  useLayoutEffect(() => {
    // El diálogo nativo contiene el foco y bloquea la interacción con el formulario de atrás.
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!busy && /^\d{6}$/.test(code)) onConfirm(code);
  }

  return <dialog ref={dialog} aria-labelledby="booking-otp-title" aria-describedby="booking-otp-help"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
    className="booking-otp admin-modal-dialog responsive-dialog border border-border bg-card text-foreground shadow-2xl backdrop:bg-photo-surface/85">
    <SheetCloseButton onClose={onClose} disabled={busy} />
    <h2 id="booking-otp-title" className="pr-10 font-display text-xl text-accent md:pr-0 md:text-3xl">Reserva como invitado</h2>
    <p id="booking-otp-help" className="mt-2 text-xs leading-relaxed text-muted [overflow-wrap:anywhere] md:text-sm">Ingresa el código de seis dígitos solicitado para <strong>{contact}</strong>.</p>
    <form onSubmit={submit} className="mt-3 space-y-2.5 md:mt-5 md:space-y-4">
      <label className="block text-sm font-bold" htmlFor="booking-otp-code">Código de verificación</label>
      <input autoFocus id="booking-otp-code" type="text" inputMode="numeric" autoComplete="one-time-code" required maxLength={6} pattern="[0-9]{6}"
        value={code} onChange={event => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} aria-invalid={Boolean(error)}
        className="w-full rounded-xl border border-muted/60 bg-background px-4 py-2 text-center text-xl tracking-[0.35em] focus-visible:outline-accent md:rounded md:border-muted md:py-3 md:text-2xl" />
      {error && <p role="alert" className="text-sm text-negative">{error}</p>}
      <p className="text-xs leading-relaxed text-muted md:text-sm">Si no recibiste el código, usa el código de prueba: <strong className="text-accent">000000</strong></p>
      {code === "000000" && <p role="status" className="text-xs text-muted">Reservarás un horario real sin vincular una cuenta ni recibir recordatorios.</p>}
      <TapButton type="submit" disabled={busy || code.length !== 6} className="min-h-11 w-full rounded-xl bg-accent-gold px-4 py-2 text-sm font-bold text-on-gold disabled:opacity-50 md:rounded md:px-5 md:py-3 md:text-base">
        {busy ? "Procesando…" : "Reservar cita"}
      </TapButton>
      <div className="flex flex-wrap justify-between gap-x-2 text-xs md:gap-4 md:text-sm">
        <TapButton type="button" disabled={busy} onClick={onClose} className="min-h-11 text-muted hover:text-accent md:min-h-0">Volver a mis datos</TapButton>
        <button type="button" disabled={busy} onClick={onResend} className="min-h-11 text-accent hover:underline md:min-h-0">Solicitar otro código</button>
      </div>
    </form>
    {toast && <p role="status" className="admin-toast mt-2.5 rounded-xl border border-border/50 bg-background px-3 py-2 text-xs text-accent md:mt-5 md:rounded md:border-border md:p-3 md:text-sm">{toast}</p>}
  </dialog>;
}
