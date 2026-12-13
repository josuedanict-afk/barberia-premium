import { TapButton } from "../components/TapButton";
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { gsap } from "gsap";
import { ArrowLeft, CalendarDays, Clock, Scissors, UserRound } from "lucide-react";
import BookingCalendar from "../components/BookingCalendar";
import BookingOtpDialog from "../components/BookingOtpDialog";
import { BarberChoices, ServiceChoices, type Service, type Professional } from "../components/BookingChoices";
import { caracasToday, confirmationDate, dateLabel, startIso, time12 } from "../lib/bookingDate";
import { getTheme } from "../lib/useTheme";

type Appointment = { id: number; profesional_id: number; inicio_en: string; token_gestion: string };
type Availability = { scheduled: string[]; available: string[] };
type LoadState = "loading" | "ready" | "error";
export type BookingSelection = { service: Service; professional?: Professional };
type Props = { onExit: () => void; preselectToday?: boolean; selection?: BookingSelection; notice?: string; exitLabel?: string };
type ClientProfile = { nombre: string; rol: string };
const primary = "rounded-xl bg-gold px-4 py-2 text-sm font-bold text-carbon hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold motion-safe:transition-opacity disabled:cursor-not-allowed disabled:opacity-50 md:rounded-[4px] md:px-6 md:py-3 md:text-base";
const reviewLabel = "mb-1.5 block text-sm uppercase tracking-wider text-muted";
const reviewInput = "h-12 w-full rounded-xl border border-border bg-background/50 px-4 text-base text-foreground placeholder:text-muted aria-invalid:border-negative focus:!border-accent-gold focus:outline-none focus:ring-2 focus:ring-accent/40 motion-safe:transition-colors md:rounded";
const reviewButton = "min-h-12 rounded-xl bg-accent-gold px-6 py-3 font-bold text-on-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent disabled:cursor-not-allowed md:rounded";
const phonePattern = /^\+?[0-9 ()-]{7,30}$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SlotChoices = lazy(() => import("../components/SlotChoices"));
const mobileQuery = "(max-width: 767px)";

function isTimeList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(item));
}

function Booking({ onExit, preselectToday = false, selection, notice, exitLabel = "Volver al inicio" }: Props) {
  // Una cita anterior solo aporta opciones del catálogo vigente, nunca su precio ni horario.
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(() => selection?.professional ? 3 : selection ? 2 : 1);
  const [services, setServices] = useState<Service[]>([]);
  const [professionals, setProfessionals] = useState<Professional[]>(() => selection?.professional ? [selection.professional] : []);
  const [service, setService] = useState<Service | null>(selection?.service ?? null);
  const [professional, setProfessional] = useState<Professional | null | undefined>(selection?.professional);
  // La reserva para hoy parte del día de Caracas y permite cambiarlo en el calendario.
  const [date, setDate] = useState(() => preselectToday ? caracasToday() : "");
  const [time, setTime] = useState("");
  const [availability, setAvailability] = useState<Availability>({ scheduled: [], available: [] });
  const availableTimes = new Set(availability.available);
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
  const [clientToken, setClientToken] = useState(() => localStorage.getItem("client_token") ?? "");
  const [clientProfile, setClientProfile] = useState<ClientProfile | null>(null);
  const [profileError, setProfileError] = useState("");
  const [profileRetry, setProfileRetry] = useState(0);
  const [otpOpen, setOtpOpen] = useState(false);
  const [otpRequest, setOtpRequest] = useState<{ contact: string; expiresAt: number } | null>(null);
  const [toast, setToast] = useState("");
  const [mobile, setMobile] = useState(() => window.matchMedia(mobileQuery).matches);
  const panel = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const exitTween = useRef<gsap.core.Tween | null>(null);
  const phoneValid = phonePattern.test(phone.trim()) && phone.replace(/\D/g, "").length >= 7;
  const emailValid = !email.trim() || emailPattern.test(email.trim());
  const guestValid = Boolean(name.trim()) && phoneValid && emailValid;
  const contact = email.trim().toLowerCase() || phone.trim();

  useEffect(() => {
    const media = window.matchMedia(mobileQuery);
    const sync = () => setMobile(media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!clientToken) return;
    const controller = new AbortController();
    // El nombre visible se obtiene de la sesión validada, igual que el de la cita.
    fetch("/api/auth/me", { headers: { Authorization: `Bearer ${clientToken}` }, signal: controller.signal })
      .then(async response => {
        if (controller.signal.aborted) return;
        if (response.status === 401 || response.status === 403) { forgetClient(clientToken); return; }
        if (!response.ok) throw new Error("No pudimos comprobar tu sesión.");
        const data = await response.json() as { user: ClientProfile };
        if (controller.signal.aborted) return;
        if (data.user.rol !== "cliente") { forgetClient(clientToken); return; }
        setClientProfile(data.user);
      }).catch(() => {
        if (!controller.signal.aborted) setProfileError("No pudimos comprobar tu sesión. Inténtalo de nuevo.");
      });
    return () => controller.abort();
  }, [clientToken, profileRetry]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  function forgetClient(currentToken: string) {
    if (localStorage.getItem("client_token") === currentToken) localStorage.removeItem("client_token");
    setClientToken("");
    setClientProfile(null);
    setProfileError("");
    setError("Tu sesión de cliente ya no está disponible. Puedes continuar como invitado.");
  }

  useLayoutEffect(() => {
    const motion = gsap.matchMedia();
    motion.add("(prefers-reduced-motion: no-preference)", () => {
      if (panel.current) gsap.fromTo(panel.current, { opacity: 0, x: 24 },
        { opacity: 1, x: 0, duration: 0.32, ease: "power2.out", clearProps: "transform,opacity" });
    });
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
    return () => { motion.revert(); exitTween.current?.kill(); exitTween.current = null; };
  }, [step, appointment]);

  function changeStep(next: 1 | 2 | 3 | 4 | 5, before?: () => void) {
    if (exitTween.current) return;
    const finish = () => {
      before?.();
      setStep(next);
      setLeaving(false);
      exitTween.current = null;
    };
    if (!panel.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finish();
      return;
    }
    setLeaving(true);
    exitTween.current = gsap.to(panel.current, { opacity: 0, duration: 0.14, overwrite: "auto", onComplete: finish });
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
    const params = new URLSearchParams({ service_id: String(service.id), date, include_scheduled: "true" });
    if (professional) params.set("professional_id", String(professional.id));
    fetch("/api/availability?" + params, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("No se pudo consultar la disponibilidad");
        const data: unknown = await response.json();
        if (!data || typeof data !== "object" || !("scheduled" in data) || !("available" in data) ||
            !isTimeList(data.scheduled) || !isTimeList(data.available)) throw new Error("Respuesta inesperada");
        if (controller.signal.aborted) return;
        setAvailability({
          scheduled: data.scheduled,
          available: data.available.filter(slot => new Date(startIso(date, slot)).getTime() > Date.now()),
        });
        setAvailabilityState("ready");
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setAvailabilityState("error");
      });
    return () => controller.abort();
  }, [date, service, professional, step, availabilityRetry]);

  function goBack() {
    setError("");
    if (step === 1) onExit();
    else if (step === 2) changeStep(1, () => { setProfessional(undefined); setCatalogState("loading"); });
    else if (step === 3) changeStep(2, () => { setDate(preselectToday ? caracasToday() : ""); setTime(""); setCatalogState("loading"); });
    else if (step === 4) changeStep(3);
    else changeStep(4, () => setAvailabilityState("loading"));
  }

  const nextStep = {
    1: () => changeStep(2, () => { setProfessional(undefined); setDate(preselectToday ? caracasToday() : ""); setTime(""); setCatalogState("loading"); }),
    2: () => changeStep(3),
    3: () => changeStep(4, () => setAvailabilityState("loading")),
    4: () => changeStep(5),
  };
  const canAdvance = {
    1: catalogState === "ready" && services.some(item => item.id === service?.id),
    2: catalogState === "ready" && professional !== undefined,
    3: Boolean(date && date >= caracasToday()),
    4: availabilityState === "ready" && availableTimes.has(time),
  };
  const confirmDisabled = leaving || submitting || otpOpen || (clientToken ? !clientProfile : !guestValid);
  const confirmLabel = submitting ? "Reservando…" : "Reservar cita";

  async function sendOtp() {
    if (submitting || !guestValid || clientToken) return;
    setSubmitting(true);
    setError("");
    setToast("");
    try {
      const response = await fetch("/api/auth/send-otp", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contacto: contact }),
        signal: AbortSignal.timeout(10000),
      });
      const data = await response.json() as { sent?: boolean; expires_in?: number };
      if (!response.ok) throw new Error();
      setOtpRequest({ contact, expiresAt: Date.now() + (data.expires_in ?? 600) * 1000 });
      if (data.sent) setToast("Código de verificación enviado.");
    } catch {
      setOtpRequest(null);
      setToast("No se pudo enviar el código. Puedes continuar con el de prueba.");
    } finally {
      setOtpOpen(true);
      setSubmitting(false);
    }
  }

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    if (clientProfile) { void createAppointment(); return; }
    if (clientToken || !guestValid) return;
    if (otpRequest?.contact === contact && otpRequest.expiresAt > Date.now()) {
      setError("");
      setOtpOpen(true);
    } else void sendOtp();
  }

  async function createAppointment(otpCode?: string) {
    if (!service || professional === undefined || !date || !time || submitting || (!clientProfile && (!guestValid || !otpCode))) return;
    setSubmitting(true); setError("");
    try {
      const response = await fetch("/api/appointments", {
        method: "POST", headers: { "Content-Type": "application/json", ...(clientProfile ? { Authorization: `Bearer ${clientToken}` } : {}) },
        body: JSON.stringify({
          service_id: service.id, professional_id: professional?.id ?? null, start_time: startIso(date, time),
          consentimiento_recordatorio: reminderConsent,
          ...(clientProfile ? {} : { client_name: name.trim(), client_phone: phone.trim(), client_email: email.trim() || null, otp_code: otpCode }),
        }),
      });
      if (response.status === 401 && clientProfile) { forgetClient(clientToken); return; }
      if (response.status === 409) {
        const body: { error?: string } = await response.json().catch(() => ({}));
        if (body.error === "Horario ya no disponible") {
          setOtpOpen(false);
          changeStep(4, () => {
            setTime("");
            setAvailabilityState("loading");
            setError("Ese horario acaba de ocuparse. Elige otro disponible.");
          });
        } else setError(body.error ?? "No se pudo confirmar la cita. Revisa tus datos.");
        return;
      }
      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null);
        const message = typeof body === "object" && body !== null && "error" in body && typeof body.error === "string" ? body.error : "No pudimos confirmar tu cita.";
        throw new Error(message);
      }
      const data: { appointment: Appointment } = await response.json();
      setOtpOpen(false);
      setAppointment(data.appointment);
      setToast("Cita creada correctamente.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No pudimos confirmar tu cita. Inténtalo de nuevo.");
    } finally { setSubmitting(false); }
  }

  if (appointment) return (
    <main className="booking-shell mx-auto flex min-h-screen w-full max-w-lg items-center justify-center px-4 py-6 font-sans text-cream md:max-w-4xl md:py-12">
      {toast && <p role="status" className="admin-toast fixed right-4 top-4 z-50 rounded border border-gold/40 bg-carbon px-5 py-3 text-gold shadow-xl">{toast}</p>}
      <section className="w-full max-w-xl rounded-[4px] border border-gold/40 bg-cream/5 p-7 text-center sm:p-10" aria-labelledby="success-title">
        <p className="text-sm font-bold uppercase tracking-[0.3em] text-gold">Cita registrada</p>
        <h1 id="success-title" ref={heading} tabIndex={-1} className="mt-3 font-display text-3xl text-gold md:mt-4 md:text-6xl">¡TE ESPERAMOS!</h1>
        <p className="mt-4">Tu cita quedó pendiente de confirmación.</p>
        <dl className="mt-8 space-y-3 border-t border-gold/30 pt-6 text-left">
          <div><dt className="text-sm text-cream/65">Servicio</dt><dd>{service?.nombre}</dd></div>
          <div><dt className="text-sm text-cream/65">Profesional</dt><dd>{professionals.find((item) => item.id === appointment.profesional_id)?.nombre ?? professional?.nombre ?? "Profesional disponible"}</dd></div>
          <div><dt className="text-sm text-cream/65">Fecha y hora</dt><dd>{confirmationDate.format(new Date(appointment.inicio_en))}</dd></div>
          <div><dt className="text-sm text-cream/65">Número de cita</dt><dd>#{appointment.id}</dd></div>
        </dl>
        <p className="mt-7 text-sm leading-relaxed text-cream/70">Si necesitas cancelar, hazlo con 2 horas de anticipación. Tienes 10 minutos de cortesía al llegar.</p>
        <a href={`/manage/${encodeURIComponent(appointment.token_gestion)}`} className="mt-4 block text-gold underline underline-offset-4">Abre y guarda el enlace para confirmar tu cita</a>
        <TapButton type="button" onClick={onExit} className={primary + " mt-8"}>{exitLabel}</TapButton>
      </section>
    </main>
  );

  const titles = ["", "ELIGE TU SERVICIO", "ELIGE TU PROFESIONAL", "ELIGE LA FECHA", "ELIGE LA HORA", "REVISA TU RESERVA"];
  const accent = step >= 4 ? "text-accent" : "text-gold";
  return (
    <main className={`booking-shell ${getTheme()} min-h-screen overflow-x-clip font-sans ${step === 4 ? "booking-time bg-background text-foreground" : step === 5 ? "bg-background text-foreground" : "bg-carbon text-cream"}`}>
      <div className="mobile-bottom-space mx-auto flex min-h-screen w-full max-w-lg flex-col px-4 pt-2 md:max-w-4xl md:py-12">
        <header>
          <div className="flex items-center justify-between gap-4">
            <TapButton type="button" disabled={leaving || submitting} onClick={goBack} aria-label={step === 1 ? exitLabel : "Volver atrás"}
              className="order-first inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-gold/25 px-3 py-2 text-xs hover:border-gold focus-visible:outline-accent md:order-last md:rounded md:border-gold/50 md:px-4 md:text-sm">
              <ArrowLeft aria-hidden="true" size={16} className="md:hidden" /><span className="md:hidden">Volver</span>
              <span className="hidden md:inline">{step === 1 ? exitLabel : "Volver atrás"}</span>
            </TapButton>
            <button type="button" disabled={submitting} onClick={onExit} className={`min-w-0 break-words text-right font-display text-xl tracking-wider md:text-2xl ${accent}`}>Barbería Premium</button>
          </div>
          <div className={`mt-2.5 h-1 overflow-hidden rounded md:mt-5 md:bg-cream/15 ${step === 4 ? "bg-foreground/10" : "bg-cream/10"}`}
            role="progressbar" aria-label="Progreso de la reserva" aria-valuenow={step} aria-valuemin={0} aria-valuemax={5} aria-valuetext={`Paso ${step} de 5`}>
            <div className="h-full origin-left bg-gold motion-safe:transition-transform motion-safe:duration-500" style={{ transform: `scaleX(${step / 5})` }} />
          </div>
        </header>
        <section key={step} ref={panel} inert={leaving} aria-labelledby="booking-title" className="w-full min-w-0 py-4 md:my-auto md:py-12">
          <div className="mb-4 text-center md:mb-8">
            <p className={`text-xs font-bold uppercase tracking-[0.25em] ${accent}`}>Reserva · Paso {step} de 5</p>
            <h1 id="booking-title" tabIndex={-1} ref={heading} className="mt-1.5 font-display text-3xl leading-none outline-none md:mt-2 md:text-5xl lg:text-7xl">{titles[step]}</h1>
            {step > 1 && step < 5 && <p className={`mt-1.5 break-words text-xs md:mt-3 md:text-base ${step === 4 ? "text-muted" : "text-cream/75"}`}>{service?.nombre}{step > 2 && " · " + (professional?.nombre ?? "Cualquiera disponible")}</p>}
            {notice && step <= 2 && <p role="status" className="mt-4 text-sm text-gold">{notice}</p>}
          </div>
          {step <= 2 && catalogState === "loading" && <div className="grid gap-2.5 md:grid-cols-2 md:gap-4 lg:grid-cols-3" aria-label="Cargando opciones">{[1, 2, 3].map((item) => <div key={item} className="min-h-20 rounded-xl border border-gold/15 bg-cream/5 p-4 md:h-44 md:rounded-[4px] md:p-6"><div className="h-5 w-2/3 rounded bg-cream/10 motion-safe:animate-pulse md:h-7" /><div className="mt-2 h-3 w-1/2 rounded bg-cream/10 motion-safe:animate-pulse md:mt-6 md:h-4" /></div>)}</div>}
          {step <= 2 && catalogState === "error" && <div role="alert" className="rounded-[4px] border border-gold/40 p-6"><p>No pudimos cargar las opciones.</p><button type="button" onClick={() => { setCatalogState("loading"); setCatalogRetry((value) => value + 1); }} className={primary + " mt-4"}>Reintentar</button></div>}
          {step === 1 && catalogState === "ready" && (services.length
            ? <ServiceChoices services={services} selected={service?.id} choose={item => {
                setService(item);
                if (!mobile) nextStep[1]();
              }} />
            : <p className="text-center">No hay servicios disponibles por ahora.</p>)}
          {step === 2 && catalogState === "ready" && <BarberChoices
            people={professionals.filter(person => person.sucursal_id === service?.sucursal_id)}
            selected={professional} choose={person => { setProfessional(person); if (!mobile) nextStep[2](); }} />}
          {step === 3 && <BookingCalendar value={date} onSelect={day => {
            if (day < caracasToday()) return;
            setDate(day); setTime(""); setError("");
            if (!mobile) nextStep[3]();
          }} />}
          {step === 4 && <>
            <p className="mb-3 text-center text-xs text-muted md:mb-6 md:text-sm">{dateLabel(date)} · Hora de Caracas</p>
            {error && <p role="alert" className="mb-4 rounded border border-gold/40 p-4">{error}</p>}
            {availabilityState === "loading" && <p role="status" className="text-center text-accent">Consultando horarios…</p>}
            {availabilityState === "error" && <div role="alert" className="text-center"><p>No pudimos consultar los horarios.</p>
              <button type="button" onClick={() => { setAvailabilityState("loading"); setAvailabilityRetry(value => value + 1); }} className={primary + " mt-4"}>Reintentar</button></div>}
            {availabilityState === "ready" && <>
              {availability.scheduled.length > 0 && <Suspense fallback={<p role="status" className="text-center text-accent">Cargando selector de horas…</p>}>
                <SlotChoices slots={availability.scheduled} available={availableTimes} selected={time} selectOnly={mobile}
                  choose={slot => { setTime(slot); setError(""); if (!mobile) nextStep[4](); }} />
              </Suspense>}
              {availableTimes.size === 0 && <div className="mt-6 text-center"><p>No quedan horarios libres para esta fecha.</p>
                <TapButton type="button" className={primary + " mt-4"} onClick={goBack}>Elegir otro día</TapButton></div>}
            </>}
          </>}
          {step === 5 && <form id="booking-details" onSubmit={confirm} className="mx-auto flex w-full max-w-xl flex-col gap-6 break-words">
            <div className="space-y-3">
              <aside className="flex items-start gap-3 rounded-xl border border-accent-gold/25 bg-card px-4 py-3 text-sm leading-relaxed text-muted">
                <Clock aria-hidden="true" size={18} className="mt-0.5 shrink-0 text-accent-gold" />
                <p>Recuerda confirmar tu cita 30 minutos antes. Cuando recibas la solicitud, tendrás 10 minutos para responder y evitar la cancelación automática.</p>
              </aside>
              <dl aria-label="Resumen de la cita" className="space-y-3 rounded-xl border border-border bg-card p-4">
                {[
                  { icon: Scissors, label: "Servicio", value: service?.nombre },
                  { icon: UserRound, label: "Barbero", value: professional?.nombre ?? "Cualquiera disponible" },
                  { icon: CalendarDays, label: "Fecha y hora", value: dateLabel(date), detail: time12(time) + " (Caracas)" },
                ].map(({ icon: Icon, label, value, detail }) => (
                  <div key={label} className="flex items-start gap-3">
                    <dt className="mt-0.5 shrink-0 text-accent">
                      <Icon aria-hidden="true" size={18} /><span className="sr-only">{label}</span>
                    </dt>
                    <dd className="min-w-0 leading-snug text-foreground">
                      {value}
                      {detail && <span className="mt-0.5 block text-sm text-muted">{detail}</span>}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            {clientProfile ? (
              <p className="border-l-2 border-accent-gold bg-card px-4 py-3 text-muted">Reservando como <strong className="text-foreground">{clientProfile.nombre}</strong></p>
            ) : clientToken ? (
              <div className="space-y-2">
                <p role={profileError ? "alert" : "status"}>{profileError || "Validando tu cuenta…"}</p>
                {profileError && <button type="button" className="text-accent underline" onClick={() => { setProfileError(""); setProfileRetry(value => value + 1); }}>Reintentar</button>}
              </div>
            ) : (
              <fieldset disabled={submitting || otpOpen} className="min-w-0 space-y-4">
                <div>
                  <label htmlFor="client-name" className={reviewLabel}>Nombre completo *</label>
                  <input id="client-name" autoComplete="name" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)}
                    placeholder="Nombre y apellido" className={reviewInput} />
                </div>
                <div>
                  <label htmlFor="client-phone" className={reviewLabel}>Teléfono *</label>
                  <input id="client-phone" autoComplete="tel" required type="tel" minLength={7} maxLength={30} value={phone}
                    onFocus={() => setPhoneTouched(true)} onChange={(event) => setPhone(event.target.value)}
                    aria-invalid={phoneTouched && !phoneValid} aria-describedby="phone-help"
                    placeholder="0412 000 0000" className={reviewInput} />
                  <p id="phone-help" className={`mt-1 text-xs ${phoneTouched && !phoneValid ? "text-negative" : "text-muted"}`}>
                    {phoneTouched ? phoneValid ? "Teléfono válido." : "Introduce un teléfono válido de 7 a 30 caracteres." : "Incluye el código de área."}
                  </p>
                </div>
                <div>
                  <label htmlFor="client-email" className={reviewLabel}>Email (opcional)</label>
                  <input id="client-email" autoComplete="email" type="email" maxLength={160} value={email}
                    onFocus={() => setEmailTouched(true)} onChange={(event) => setEmail(event.target.value)}
                    aria-invalid={emailTouched && !emailValid} aria-describedby="email-help"
                    placeholder="nombre@ejemplo.com" className={reviewInput} />
                  <p id="email-help" className={`mt-1 text-xs ${emailTouched && !emailValid ? "text-negative" : "text-muted"}`}>
                    {emailTouched ? emailValid ? "Email válido." : "Introduce un email válido." : "Opcional para tu reserva."}
                  </p>
                </div>
              </fieldset>
            )}
            <label className="flex items-start gap-3 text-sm leading-relaxed text-muted">
              <input type="checkbox" checked={reminderConsent} onChange={(event) => setReminderConsent(event.target.checked)} className="mt-1 accent-accent-gold" />
              Acepto recibir un recordatorio adicional por email o WhatsApp, si el canal está disponible.
            </label>
            {error && !otpOpen && <p role="alert" className="rounded border border-negative/50 p-4">{error}</p>}
            <TapButton type="submit" disabled={confirmDisabled} className={reviewButton + " hidden self-start md:inline-block"}>{confirmLabel}</TapButton>
          </form>}
        </section>
      </div>
      {step === 5 ? <div className="mobile-bottom-bar shadow-[0_-4px_20px_rgba(0,0,0,0.5)]">
        <div className="mx-auto max-w-lg px-4 pt-2">
          <TapButton type="submit" form="booking-details" disabled={confirmDisabled} className={reviewButton + " w-full"}>{confirmLabel}</TapButton>
        </div>
      </div> : <div className="mobile-bottom-bar">
        <div className="mx-auto max-w-lg px-4 pt-2">
          <TapButton type="button" disabled={leaving || !canAdvance[step]} onClick={nextStep[step]} className={primary + " min-h-11 w-full"}>
            Siguiente
          </TapButton>
        </div>
      </div>}
      {otpOpen && <BookingOtpDialog contact={contact} busy={submitting} error={error} toast={toast}
        onClose={() => { setOtpOpen(false); setError(""); }}
        onResend={() => void sendOtp()} onConfirm={code => void createAppointment(code)} />}
    </main>
  );
}

export default Booking;
