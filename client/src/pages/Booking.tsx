import { useEffect, useRef, useState, type FormEvent } from "react";

type Service = { id: number; nombre: string; duracion_min: number; precio_base: string };
type Professional = { id: number; nombre: string; bio: string | null };
type Appointment = { id: number; profesional_id: number; inicio_en: string };
type LoadState = "loading" | "ready" | "error";
type Props = { onExit: () => void };
const currency = new Intl.NumberFormat("es-VE", { style: "currency", currency: "USD" });
const dateFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Caracas", year: "numeric", month: "2-digit", day: "2-digit" });
const displayDate = new Intl.DateTimeFormat("es-VE", { timeZone: "America/Caracas", dateStyle: "long", timeStyle: "short" });
const primary = "rounded-[4px] bg-gold px-6 py-3 font-bold text-carbon hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold motion-safe:transition-opacity disabled:cursor-not-allowed disabled:opacity-50";
const card = "rounded-[4px] border border-gold/30 bg-cream/5 p-6 text-left hover:border-gold hover:bg-whiskey/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold motion-safe:transition-colors";
const selectedCard = "border-gold bg-whiskey/30 ring-1 ring-gold shadow-[0_0_20px_rgba(201,169,110,0.2)]";
const phonePattern = /^\+?[0-9 ()-]{7,30}$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function caracasToday(): string {
  const parts = dateFormat.formatToParts(new Date());
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return [value("year"), value("month"), value("day")].join("-");
}

function startIso(date: string, time: string): string {
  const reference = new Date(date + "T16:00:00Z");
  const zone = new Intl.DateTimeFormat("en-US", { timeZone: "America/Caracas", timeZoneName: "longOffset" });
  const offset = zone.formatToParts(reference).find((part) => part.type === "timeZoneName")?.value.replace("GMT", "");
  if (offset === undefined) throw new Error("No se pudo determinar la zona horaria de la sucursal.");
  return date + "T" + time + ":00" + (offset || "Z");
}

function Booking({ onExit }: Props) {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [services, setServices] = useState<Service[]>([]);
  const [professionals, setProfessionals] = useState<Professional[]>([]);
  const [service, setService] = useState<Service | null>(null);
  const [professional, setProfessional] = useState<Professional | null | undefined>(undefined);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [slots, setSlots] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [reminderConsent, setReminderConsent] = useState(false);
  const [catalogState, setCatalogState] = useState<LoadState>("loading");
  const [availabilityState, setAvailabilityState] = useState<LoadState>("ready");
  const [catalogRetry, setCatalogRetry] = useState(0);
  const [availabilityRetry, setAvailabilityRetry] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const transitionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const phoneValid = phonePattern.test(phone.trim()) && /\d/.test(phone);
  const emailValid = !email.trim() || emailPattern.test(email.trim());

  useEffect(() => () => { if (transitionTimer.current) clearTimeout(transitionTimer.current); }, []);

  function changeStep(next: 1 | 2 | 3 | 4 | 5, before?: () => void) {
    if (transitionTimer.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      before?.(); setStep(next); return;
    }
    setLeaving(true);
    transitionTimer.current = setTimeout(() => {
      before?.(); setStep(next); setLeaving(false); transitionTimer.current = null;
    }, 180);
  }

  useEffect(() => {
    if (step > 2) return;
    const controller = new AbortController();
    fetch(step === 1 ? "/api/services" : "/api/professionals", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("No se pudo cargar el catálogo");
        const data: unknown = await response.json();
        if (!Array.isArray(data)) throw new Error("Respuesta inesperada");
        if (step === 1) setServices(data as Service[]);
        else setProfessionals(data as Professional[]);
        setCatalogState("ready");
      })
      .catch((reason: unknown) => {
        if (reason instanceof Error && reason.name === "AbortError") return;
        setCatalogState("error");
      });
    return () => controller.abort();
  }, [step, catalogRetry]);

  useEffect(() => {
    if (!date || !service || professional === undefined || step !== 4) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ service_id: String(service.id), date });
    if (professional) params.set("professional_id", String(professional.id));
    fetch("/api/availability?" + params, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("No se pudo consultar la disponibilidad");
        const data: unknown = await response.json();
        if (!Array.isArray(data) || !data.every((item) => typeof item === "string")) throw new Error("Respuesta inesperada");
        setSlots(data.filter((slot) => new Date(startIso(date, slot)).getTime() > Date.now()));
        setAvailabilityState("ready");
      })
      .catch((reason: unknown) => {
        if (reason instanceof Error && reason.name === "AbortError") return;
        setAvailabilityState("error");
      });
    return () => controller.abort();
  }, [date, service, professional, step, availabilityRetry]);

  function goBack() {
    setError("");
    if (step === 1) onExit();
    else if (step === 2) changeStep(1, () => { setProfessional(undefined); setCatalogState("loading"); });
    else if (step === 3) changeStep(2, () => { setDate(""); setTime(""); setCatalogState("loading"); });
    else if (step === 4) changeStep(3, () => { setDate(""); setTime(""); });
    else changeStep(4);
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!service || professional === undefined || !date || !time || !name.trim() || !phoneValid || !emailValid || submitting) return;
    setSubmitting(true); setError("");
    try {
      const response = await fetch("/api/appointments", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ service_id: service.id, professional_id: professional?.id ?? null, start_time: startIso(date, time), client_name: name.trim(), client_phone: phone.trim(), client_email: email.trim() || null, consentimiento_recordatorio: reminderConsent }),
      });
      if (response.status === 409) {
        const body: { error?: string } = await response.json().catch(() => ({}));
        if (body.error === "Horario ya no disponible") {
          setTime(""); setAvailabilityState("loading"); setAvailabilityRetry((value) => value + 1);
          setStep(4); setError("Ese horario acaba de ocuparse. Elige otro disponible.");
        } else setError(body.error ?? "No se pudo confirmar la cita. Revisa tus datos.");
        return;
      }
      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null);
        const message = typeof body === "object" && body !== null && "error" in body && typeof body.error === "string" ? body.error : "No pudimos confirmar tu cita.";
        throw new Error(message);
      }
      const data: { appointment: Appointment } = await response.json();
      setAppointment(data.appointment);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No pudimos confirmar tu cita. Inténtalo de nuevo.");
    } finally { setSubmitting(false); }
  }

  if (appointment) return (
    <main className="flex min-h-screen items-center justify-center bg-carbon px-5 py-12 font-sans text-cream">
      <section className="w-full max-w-xl rounded-[4px] border border-gold/40 bg-cream/5 p-7 text-center sm:p-10" aria-labelledby="success-title">
        <p className="text-sm font-bold uppercase tracking-[0.3em] text-gold">Cita registrada</p>
        <h1 id="success-title" className="mt-4 font-display text-6xl text-gold">¡TE ESPERAMOS!</h1>
        <p className="mt-4">Tu cita quedó pendiente de confirmación.</p>
        <dl className="mt-8 space-y-3 border-t border-gold/30 pt-6 text-left">
          <div><dt className="text-sm text-cream/65">Servicio</dt><dd>{service?.nombre}</dd></div>
          <div><dt className="text-sm text-cream/65">Profesional</dt><dd>{professionals.find((item) => item.id === appointment.profesional_id)?.nombre ?? professional?.nombre ?? "Profesional disponible"}</dd></div>
          <div><dt className="text-sm text-cream/65">Fecha y hora</dt><dd>{displayDate.format(new Date(appointment.inicio_en))}</dd></div>
          <div><dt className="text-sm text-cream/65">Número de cita</dt><dd>#{appointment.id}</dd></div>
        </dl>
        <p className="mt-7 text-sm leading-relaxed text-cream/70">Si necesitas cancelar, hazlo con 2 horas de anticipación. Tienes 10 minutos de cortesía al llegar.</p>
        <button type="button" onClick={onExit} className={primary + " mt-8"}>Volver al inicio</button>
      </section>
    </main>
  );

  const titles = ["", "ELIGE TU SERVICIO", "ELIGE TU PROFESIONAL", "ELIGE LA FECHA", "ELIGE LA HORA", "CONFIRMA TU CITA"];
  return (
    <main className="min-h-screen bg-carbon px-5 py-8 font-sans text-cream sm:px-8 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center justify-between gap-4 border-b border-gold/30 pb-6">
          <button type="button" onClick={onExit} className="font-display text-2xl tracking-wider text-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold">BARBERÍA PREMIUM</button>
          <button type="button" onClick={goBack} className="rounded-[4px] border border-gold/60 px-4 py-2 text-sm hover:border-gold hover:text-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold motion-safe:transition-colors">{step === 1 ? "Volver al inicio" : "Volver atrás"}</button>
        </header>
        <div className="mt-12 sm:mt-16">
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold">Reserva tu cita · Paso {step} de 5</p>
          <h1 className="mt-3 font-display text-5xl leading-none tracking-wide text-gold sm:text-7xl">{titles[step]}</h1>
          <p className="mt-4 text-cream/80">{step === 1 ? "Elige la experiencia que mejor va contigo." : step === 2 ? "Servicio: " + service?.nombre + ". Elige quién te atenderá." : service?.nombre + " · " + (professional?.nombre ?? "Cualquiera disponible")}</p>
          <div className="mt-8 h-1.5 overflow-hidden rounded-[4px] bg-cream/20" role="progressbar" aria-label="Progreso de la reserva" aria-valuenow={step} aria-valuemin={1} aria-valuemax={5}><div className="h-full w-full origin-left bg-gold motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-out" style={{ transform: `scaleX(${step / 5})` }} /></div>
        </div>
        <section key={step} className={`mt-10 ${leaving ? "booking-step-leave" : "booking-step-enter"}`} aria-live="polite">
          {step <= 2 && catalogState === "loading" && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Cargando opciones">{[1, 2, 3].map((item) => <div key={item} className="h-44 rounded-[4px] border border-gold/15 bg-cream/5 p-6"><div className="h-7 w-2/3 rounded bg-cream/10 motion-safe:animate-pulse" /><div className="mt-6 h-4 w-1/2 rounded bg-cream/10 motion-safe:animate-pulse" /></div>)}</div>}
          {step <= 2 && catalogState === "error" && <div role="alert" className="rounded-[4px] border border-gold/40 p-6"><p>No pudimos cargar las opciones.</p><button type="button" onClick={() => { setCatalogState("loading"); setCatalogRetry((value) => value + 1); }} className={primary + " mt-4"}>Reintentar</button></div>}
          {step === 1 && catalogState === "ready" && (services.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{services.map((item) => <button key={item.id} type="button" disabled={leaving} aria-pressed={service?.id === item.id} onClick={() => { setService(item); changeStep(2, () => { setProfessional(undefined); setDate(""); setTime(""); setCatalogState("loading"); }); }} className={`relative flex min-h-44 flex-col items-start ${card} ${service?.id === item.id ? selectedCard : ""}`}><span className="font-display text-3xl text-gold">{item.nombre}</span>{service?.id === item.id && <span aria-hidden="true" className="absolute right-5 top-5 text-xl text-gold">✓</span>}<span className="mt-auto pt-7 text-sm text-cream/75">{item.duracion_min} min</span><span className="mt-2 font-bold">{currency.format(Number(item.precio_base))}</span></button>)}</div> : <p className="rounded-[4px] border border-gold/30 p-6">No hay servicios disponibles por ahora.</p>)}
          {step === 2 && catalogState === "ready" && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><button type="button" disabled={leaving} aria-pressed={professional === null} onClick={() => { setProfessional(null); changeStep(3, () => setDate("")); }} className={`relative flex min-h-44 flex-col items-start ${card} ${professional === null ? selectedCard : ""}`}><span className="font-display text-3xl text-gold">Cualquiera disponible</span>{professional === null && <span aria-hidden="true" className="absolute right-5 top-5 text-xl text-gold">✓</span>}<span className="mt-auto pt-7 text-sm text-cream/75">Te asignaremos un profesional disponible.</span></button>{professionals.map((item) => <button key={item.id} type="button" disabled={leaving} aria-pressed={professional?.id === item.id} onClick={() => { setProfessional(item); changeStep(3, () => setDate("")); }} className={`relative flex min-h-44 flex-col items-start ${card} ${professional?.id === item.id ? selectedCard : ""}`}><span className="font-display text-3xl text-gold">{item.nombre}</span>{professional?.id === item.id && <span aria-hidden="true" className="absolute right-5 top-5 text-xl text-gold">✓</span>}<span className="mt-auto pt-7 text-sm text-cream/75">{item.bio?.trim() || "Especialista en cortes y cuidado personal."}</span></button>)}</div>}
          {step === 3 && <div className="max-w-md"><label htmlFor="booking-date" className="mb-3 block font-bold text-gold">Fecha de tu cita</label><input id="booking-date" type="date" required min={caracasToday()} value={date} onChange={(event) => { const selectedDate = event.target.value; setDate(selectedDate); setTime(""); setError(""); if (selectedDate) changeStep(4, () => setAvailabilityState("loading")); }} className="w-full rounded-[4px] border border-gold/60 bg-cream px-4 py-3 text-carbon focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold" /></div>}
          {step === 4 && <><p className="mb-5 text-sm text-cream/75">{date} · Horarios de la sucursal</p>{error && <p role="alert" className="mb-5 rounded-[4px] border border-gold/50 p-4">{error}</p>}{availabilityState === "loading" && <div role="status" className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">{[1, 2, 3, 4, 5, 6].map((item) => <span key={item} className="h-14 rounded-[4px] bg-cream/10 motion-safe:animate-pulse" />)}</div>}{availabilityState === "error" && <div role="alert"><p>No pudimos consultar los horarios.</p><button type="button" onClick={() => { setAvailabilityState("loading"); setAvailabilityRetry((value) => value + 1); }} className={primary + " mt-4"}>Reintentar</button></div>}{availabilityState === "ready" && (slots.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">{slots.map((slot) => <button key={slot} type="button" disabled={leaving} aria-pressed={time === slot} onClick={() => { setTime(slot); setError(""); changeStep(5); }} className={`relative min-h-14 text-center font-bold text-gold ${card} ${time === slot ? selectedCard : ""}`}>{slot}{time === slot && <span aria-hidden="true" className="absolute right-2 top-1 text-gold">✓</span>}</button>)}</div> : <p className="rounded-[4px] border border-gold/30 p-6">No hay horarios libres para esta fecha. Elige otro día.</p>)}</>}
          {step === 5 && <form onSubmit={confirm} className="max-w-xl space-y-5"><p className="rounded-[4px] border border-gold/30 bg-whiskey/20 p-4">{service?.nombre} · {professional?.nombre ?? "Cualquiera disponible"} · {date} a las {time}</p><div><label htmlFor="client-name" className="mb-2 block font-bold text-gold">Nombre completo *</label><input id="client-name" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className="w-full rounded-[4px] border border-gold/60 bg-cream px-4 py-3 text-carbon focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold" /></div><div><label htmlFor="client-phone" className="mb-2 block font-bold text-gold">Teléfono *</label><input id="client-phone" required type="tel" minLength={7} maxLength={30} value={phone} onFocus={() => setPhoneTouched(true)} onChange={(event) => setPhone(event.target.value)} aria-invalid={phoneTouched && !phoneValid} aria-describedby="phone-help" className={`w-full rounded-[4px] border-2 bg-cream px-4 py-3 text-carbon focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold ${!phoneTouched ? "border-gold/60" : phoneValid ? "border-emerald-600" : "border-[#C1292E]"}`} /><p id="phone-help" className={`mt-1 text-xs ${phoneTouched && !phoneValid ? "text-[#F07A7D]" : "text-cream/60"}`}>{phoneTouched ? phoneValid ? "Teléfono válido." : "Introduce un teléfono válido de 7 a 30 caracteres." : "Incluye el código de área."}</p></div><div><label htmlFor="client-email" className="mb-2 block font-bold text-gold">Email (opcional)</label><input id="client-email" type="email" maxLength={160} value={email} onFocus={() => setEmailTouched(true)} onChange={(event) => setEmail(event.target.value)} aria-invalid={emailTouched && !emailValid} aria-describedby="email-help" className={`w-full rounded-[4px] border-2 bg-cream px-4 py-3 text-carbon focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold ${!emailTouched ? "border-gold/60" : emailValid ? "border-emerald-600" : "border-[#C1292E]"}`} /><p id="email-help" className={`mt-1 text-xs ${emailTouched && !emailValid ? "text-[#F07A7D]" : "text-cream/60"}`}>{emailTouched ? emailValid ? "Email válido." : "Introduce un email válido." : "Opcional para tu reserva."}</p></div><label className="flex items-start gap-3 text-sm text-cream"><input type="checkbox" checked={reminderConsent} onChange={(event) => setReminderConsent(event.target.checked)} className="mt-1 accent-[#C9A96E]" />Acepto recibir un recordatorio de esta cita por email o WhatsApp, si el canal está disponible.</label>{error && <p role="alert" className="rounded-[4px] border border-gold/50 p-4">{error}</p>}<button type="submit" disabled={submitting || !name.trim() || !phoneValid || !emailValid} className={primary}>{submitting ? "Confirmando…" : "Confirmar Cita"}</button></form>}
        </section>
      </div>
    </main>
  );
}

export default Booking;
