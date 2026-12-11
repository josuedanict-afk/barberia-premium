import { useLayoutEffect, useRef, useState, type FormEvent } from "react";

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
    className="booking-otp admin-modal-dialog m-auto w-[calc(100%-2rem)] max-w-md rounded-md border border-border bg-card p-6 text-foreground shadow-2xl backdrop:bg-photo-surface/85 sm:p-8">
    <h2 id="booking-otp-title" className="font-display text-4xl text-accent">Verifica tu contacto</h2>
    <p id="booking-otp-help" className="mt-2 break-words text-sm leading-relaxed text-muted">Ingresa el código de seis dígitos solicitado para <strong>{contact}</strong>. Vence en 10 minutos.</p>
    {import.meta.env.DEV && <p className="mt-2 text-xs text-muted">Para pruebas, usa el código 000000</p>}
    <form onSubmit={submit} className="mt-5 space-y-4">
      <label className="block text-sm font-bold" htmlFor="booking-otp-code">Código de verificación</label>
      <input autoFocus id="booking-otp-code" type="text" inputMode="numeric" autoComplete="one-time-code" required maxLength={6} pattern="[0-9]{6}"
        value={code} onChange={event => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} aria-invalid={Boolean(error)}
        className="w-full rounded border border-muted bg-background px-4 py-3 text-center text-2xl tracking-[0.35em] focus-visible:outline-accent" />
      {error && <p role="alert" className="text-sm text-negative">{error}</p>}
      <button type="submit" disabled={busy || code.length !== 6} className="w-full rounded bg-accent-gold px-5 py-3 font-bold text-on-gold disabled:opacity-50">
        {busy ? "Procesando…" : "Verificar y confirmar cita"}
      </button>
      <div className="flex flex-wrap justify-between gap-4 text-sm">
        <button type="button" disabled={busy} onClick={onClose} className="text-muted hover:text-accent">Volver a mis datos</button>
        <button type="button" disabled={busy} onClick={onResend} className="text-accent hover:underline">Solicitar otro código</button>
      </div>
    </form>
    {toast && <p role="status" className="admin-toast mt-5 rounded border border-border bg-background p-3 text-sm text-accent">{toast}</p>}
  </dialog>;
}
