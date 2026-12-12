import { useEffect, useState, type KeyboardEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, CalendarDays, LogOut, Moon, Scissors, Sun, UserRound } from "lucide-react";
import { AppointmentGroup, AppointmentSkeleton, CancelAppointmentDialog, canCancel } from "../components/ClientAppointments";
import { PersonalProfile, StylePassport } from "../components/ClientProfileForms";
import ClientRepeatBooking from "../components/ClientRepeatBooking";
import ProfileAvatar from "../components/ProfileAvatar";
import { ClientApiError, clientJson, type ClientAppointment, type ClientProfile, type ProfileChanges } from "../lib/clientPortal";
import { useTheme } from "../lib/useTheme";
import { useFocusRefresh } from "../lib/useFocusRefresh";
import { cancellationDeadlineError, cancellationWindow } from "../lib/appointmentCancellation";

const tabs = [
  ["appointments", "Mis citas", CalendarDays],
  ["passport", "Pasaporte de estilo", Scissors],
  ["profile", "Mi perfil", UserRound],
] as const;
type Tab = (typeof tabs)[number][0];
type Toast = { kind: "success" | "error"; message: string };

function authRejected(error: unknown) {
  return error instanceof ClientApiError && (error.status === 401 || error.status === 403);
}

export default function ClientPortal() {
  const { theme, toggleTheme } = useTheme();
  const reduced = useReducedMotion();
  const [token, setToken] = useState(() => localStorage.getItem("client_token") ?? "");
  const [profile, setProfile] = useState<ClientProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(Boolean(token));
  const [profileError, setProfileError] = useState("");
  const [profileRetry, setProfileRetry] = useState(0);
  const [savingProfile, setSavingProfile] = useState(false);
  const [appointments, setAppointments] = useState<ClientAppointment[] | null>(null);
  const [appointmentError, setAppointmentError] = useState("");
  const [appointmentRetry, setAppointmentRetry] = useState(0);
  const [tab, setTab] = useState<Tab>("appointments");
  const [repeat, setRepeat] = useState<ClientAppointment | null>(null);
  const [cancelTarget, setCancelTarget] = useState<ClientAppointment | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [now, setNow] = useState(Date.now);
  const signedIn = profile !== null;
  const focusRefresh = useFocusRefresh(signedIn && tab === "appointments" && !repeat && !cancelling);

  function endSession() {
    if (localStorage.getItem("client_token") === token) localStorage.removeItem("client_token");
    setProfile(null);
    setToken("");
    setLoadingProfile(false);
    setCancelTarget(null);
    setAppointments(null);
    setProfileError("Tu sesión terminó. Inicia sesión nuevamente.");
  }

  useEffect(() => {
    const notice = sessionStorage.getItem("client_welcome_notice");
    if (notice) {
      sessionStorage.removeItem("client_welcome_notice");
      setToast({ kind: "success", message: notice });
    }
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    async function loadProfile() {
      try {
        const data = await clientJson<{ profile: ClientProfile }>("/api/me/profile", token, options);
        if (!controller.signal.aborted) setProfile(data.profile);
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof ClientApiError && error.status === 403) {
          // Se conserva la redirección de sesiones antiguas de staff.
          try {
            const { user } = await clientJson<{ user: { rol: string } }>("/api/auth/me", token, options);
            if (controller.signal.aborted) return;
            if (["admin", "recepcion", "profesional"].includes(user.rol)) {
              if (localStorage.getItem("client_token") === token) localStorage.removeItem("client_token");
              localStorage.setItem("staff_token", token);
              sessionStorage.setItem("staff_login_notice", "Esta cuenta usa el Panel de Administración.");
              window.location.assign("/admin");
              return;
            }
          } catch (cause) {
            if (controller.signal.aborted) return;
            if (!authRejected(cause)) { setProfileError("No pudimos verificar tu sesión. Inténtalo de nuevo."); return; }
          }
        }
        if (authRejected(error)) endSession();
        else setProfileError("No pudimos cargar tu perfil. Inténtalo de nuevo.");
      } finally { if (!controller.signal.aborted) setLoadingProfile(false); }
    }
    void loadProfile();
    return () => controller.abort();
  }, [token, profileRetry]);

  useEffect(() => {
    if (!signedIn || !token || repeat || cancelling || tab !== "appointments") return;
    const controller = new AbortController();
    clientJson<{ appointments: ClientAppointment[] }>("/api/me/appointments", token, { signal: controller.signal })
      .then(data => {
        if (controller.signal.aborted) return;
        setAppointments(data.appointments);
        setAppointmentError("");
        setNow(Date.now());
      }).catch(error => {
        if (controller.signal.aborted) return;
        if (authRejected(error)) endSession();
        else setAppointmentError("No pudimos cargar tus citas. Inténtalo de nuevo.");
      });
    return () => controller.abort();
  }, [token, signedIn, appointmentRetry, repeat, cancelling, tab, focusRefresh]);

  useEffect(() => {
    if (!signedIn || tab !== "appointments" || repeat || !appointments?.length) return;
    // El botón se deshabilita al cruzar su plazo aunque la vista siga abierta.
    const nextDeadline = appointments.reduce((next, item) => {
      const expires = Date.parse(item.inicio_en) - cancellationWindow + 1;
      return expires > now ? Math.min(next, expires) : next;
    }, now + 30_000);
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, nextDeadline - Date.now()));
    return () => clearTimeout(timer);
  }, [signedIn, tab, repeat, appointments, now]);

  async function save(changes: ProfileChanges, success: string) {
    if (savingProfile) return null;
    setSavingProfile(true);
    try {
      const data = await clientJson<{ profile: ClientProfile }>("/api/me/profile", token, {
        method: "PUT", body: JSON.stringify(changes),
      });
      if (localStorage.getItem("client_token") !== token) return null;
      setProfile(current => current && { ...data.profile, avatar_url: current.avatar_url });
      setToast({ kind: "success", message: success });
      return data.profile;
    } catch (error) {
      if (authRejected(error)) endSession();
      else setToast({ kind: "error", message: error instanceof Error ? error.message : "No pudimos guardar los cambios." });
      return null;
    } finally { setSavingProfile(false); }
  }

  async function cancelAppointment() {
    if (!cancelTarget || cancelling) return;
    if (!canCancel(cancelTarget, Date.now())) {
      setCancelTarget(null);
      setNow(Date.now());
      setToast({ kind: "error", message: cancellationDeadlineError });
      return;
    }
    setCancelling(true);
    try {
      // El servidor vuelve a validar la propiedad, el estado y la ventana de cancelación.
      const { appointment } = await clientJson<{ appointment: { id: number; estado: string } }>(
        `/api/me/appointments/${cancelTarget.id}/cancel`, token, { method: "PATCH" });
      setAppointments(items => items?.map(item => item.id === appointment.id ? { ...item, estado: appointment.estado } : item) ?? null);
      setToast({ kind: "success", message: "Tu cita se canceló correctamente." });
    } catch (error) {
      if (authRejected(error)) endSession();
      else {
        setToast({ kind: "error", message: error instanceof Error ? error.message : "No pudimos cancelar la cita." });
        setAppointmentRetry(value => value + 1);
      }
    } finally { setCancelling(false); setCancelTarget(null); }
  }

  function moveTab(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const target = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
      : event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length
      : event.key === "ArrowRight" ? (index + 1) % tabs.length : null;
    if (target === null) return;
    event.preventDefault();
    const next = tabs[target][0];
    setTab(next);
    document.getElementById(`client-tab-${next}`)?.focus();
  }

  if (repeat) return <ClientRepeatBooking serviceId={repeat.servicio_id} professionalId={repeat.profesional_id} onExit={() => {
    setAppointmentError(""); setRepeat(null);
  }} />;

  const upcoming = appointments?.filter(item => Date.parse(item.inicio_en) > now).reverse() ?? [];
  const history = appointments?.filter(item => Date.parse(item.inicio_en) <= now) ?? [];
  const ThemeIcon = theme === "dark" ? Sun : Moon;
  const themeLabel = theme === "dark" ? "Activar tema claro" : "Activar tema oscuro";

  return <main className="client-shell min-h-screen bg-admin-bg px-4 py-4 font-sans text-admin-text sm:px-6 md:py-6 lg:px-8">
    <div className="mx-auto max-w-6xl">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-admin-border/50 pb-2 md:gap-3 md:border-admin-border md:pb-4">
        <a href="/" className="flex items-center gap-2 font-display text-xl tracking-widest text-admin-accent focus-visible:outline-admin-accent sm:text-2xl">
          <Scissors aria-hidden="true" size={21} strokeWidth={1.5} /> Barbería Premium
        </a>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" aria-label={themeLabel} title={themeLabel} className="admin-action aspect-square" onClick={toggleTheme}>
            <motion.span key={theme} initial={reduced ? false : { opacity: 0, rotate: -25 }} animate={{ opacity: 1, rotate: 0 }}
              transition={{ duration: reduced ? 0 : 0.2 }}><ThemeIcon aria-hidden="true" size={19} /></motion.span>
          </button>
          <a className="admin-action min-h-11 max-md:w-11 max-md:!p-0 md:min-h-10" aria-label="Volver a la barbería" href="/">
            <span className="hidden md:inline">Volver a la barbería</span><ArrowUpRight aria-hidden="true" size={16} />
          </a>
          {signedIn && <button type="button" aria-label="Cerrar sesión" className="admin-action min-h-11 max-md:w-11 max-md:!p-0 md:min-h-10" onClick={() => { endSession(); window.location.assign("/"); }}>
            <LogOut aria-hidden="true" size={16} /> <span className="hidden md:inline">Cerrar sesión</span>
          </button>}
        </div>
      </header>
      {toast && <div role={toast.kind === "error" ? "alert" : "status"} className={`admin-surface vip-toast fixed inset-x-4 top-4 z-[70] p-4 text-sm sm:left-auto sm:right-6 sm:max-w-sm ${toast.kind === "error" ? "text-admin-negative" : "text-admin-positive"}`}>{toast.message}</div>}
      <div className="mx-auto max-w-4xl py-3 text-left md:py-12 md:text-center">
        <p className="text-xs font-bold uppercase tracking-[0.24em] text-admin-accent">Mi cuenta</p>
        <h1 className="mt-1.5 break-words font-display text-3xl leading-none tracking-wide md:mt-3 md:text-7xl">
          {profile ? <>Hola, {profile.nombre.trim().split(/\s+/)[0]}</> : "Portal del cliente"}
        </h1>
      </div>
      {loadingProfile ? <AppointmentSkeleton /> : !profile ? <div className="admin-surface mx-auto max-w-lg space-y-4 p-6">
        <p role={profileError ? "alert" : undefined}>{profileError || "Inicia sesión desde la página principal para ver tu cuenta."}</p>
        <div className="flex flex-wrap gap-2">
          <a className="admin-primary" href="/">Ir al inicio <ArrowUpRight aria-hidden="true" size={16} /></a>
          {token && <button type="button" className="admin-action" onClick={() => { setLoadingProfile(true); setProfileError(""); setProfileRetry(value => value + 1); }}>Reintentar</button>}
        </div>
      </div> : <>
        <div role="tablist" aria-label="Secciones de mi cuenta"
          className="mb-3 flex max-w-full gap-1 overflow-x-auto overscroll-x-contain whitespace-nowrap border-b border-admin-border/50 px-1 motion-safe:scroll-smooth md:mb-7 md:justify-center md:gap-2 md:border-admin-border md:pb-3">
          {tabs.map(([id, label, Icon], index) => <button key={id} type="button" id={`client-tab-${id}`} role="tab" aria-selected={tab === id}
            aria-controls="client-tab-panel" aria-label={label} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)} onKeyDown={event => moveTab(event, index)}
            className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 px-2 py-1.5 text-left text-xs font-bold focus-visible:outline-admin-accent md:gap-2 md:rounded md:border md:px-3 md:py-2 md:text-sm
              ${tab === id ? "border-admin-accent text-admin-accent md:border-gold md:bg-gold/20" : "border-transparent text-admin-muted hover:bg-gold/10 hover:text-admin-text"}`}>
            <Icon aria-hidden="true" size={17} strokeWidth={1.5} className="size-3.5 shrink-0 md:size-[17px]" />
            <span className="md:hidden">{id === "passport" ? "Pasaporte" : label}</span>
            <span className="hidden md:inline">{label}</span>
          </button>)}
        </div>
        <section id="client-tab-panel" role="tabpanel" aria-labelledby={`client-tab-${tab}`}>
          <motion.div key={tab} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduced ? 0 : 0.3 }}>
            {tab === "appointments" && <div className="space-y-4 md:space-y-8">
              <div className="flex flex-wrap items-center justify-between gap-2 md:gap-3">
                <h2 className="font-display text-xl tracking-wide md:text-3xl">Mis citas</h2>
                <a href="/" className="admin-action min-h-11 text-xs md:min-h-10 md:text-sm">Explorar servicios <ArrowUpRight aria-hidden="true" size={16} /></a>
              </div>
              {appointmentError ? <div className="admin-surface space-y-3 p-5">
                <p role="alert" className="text-admin-negative">{appointmentError}</p>
                <button type="button" className="admin-action" onClick={() => { setAppointmentError(""); setAppointmentRetry(value => value + 1); }}>Reintentar</button>
              </div> : appointments === null ? <AppointmentSkeleton /> : <>
                <AppointmentGroup items={upcoming} past={false} now={now} onRepeat={setRepeat} onCancel={setCancelTarget} />
                <AppointmentGroup items={history} past now={now} onRepeat={setRepeat} onCancel={setCancelTarget} />
              </>}
            </div>}
            {tab === "passport" && <StylePassport profile={profile} save={save} saving={savingProfile} />}
            {tab === "profile" && <PersonalProfile profile={profile} save={save} saving={savingProfile}
              avatar={<ProfileAvatar layout="stacked" name={profile.nombre} url={profile.avatar_url} token={token} onUnauthorized={endSession}
                onChange={url => { if (localStorage.getItem("client_token") === token) setProfile(current => current && { ...current, avatar_url: url }); }} />} />}
          </motion.div>
        </section>
      </>}
    </div>
    {cancelTarget && <CancelAppointmentDialog item={cancelTarget} busy={cancelling} onClose={() => setCancelTarget(null)} onConfirm={() => void cancelAppointment()} />}
  </main>;
}
