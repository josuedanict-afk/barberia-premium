import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "framer-motion";
import { ArrowUpRight, Calendar, LogOut, Scissors, User, Wallet } from "lucide-react";
import AppointmentStatusBadge from "../components/AppointmentStatusBadge";
import MobilePanelNav from "../components/MobilePanelNav";
import PanelRowsSkeleton from "../components/PanelRowsSkeleton";
import BarberPassport from "../components/BarberPassport";
import CancelAppointmentDialog, { canCancelFutureAppointment } from "../components/CancelAppointmentDialog";
import ProfileAvatar from "../components/ProfileAvatar";
import ThemeToggle from "../components/ThemeToggle";
import {
  appointmentLabels, barberDate, barberJson, barberMoney, BarberRequestError, barberTime,
  type Availability, type BarberAppointment, type BarberProfile, type BarberStats,
} from "../lib/barber";
import { branchDay } from "../lib/admin";
import { dateLabel } from "../lib/bookingDate";
import { useFocusRefresh } from "../lib/useFocusRefresh";
import { useTheme } from "../lib/useTheme";

const views = [
  { id: "day", label: "Mi Día", icon: Scissors },
  { id: "agenda", label: "Mi Agenda", icon: Calendar },
  { id: "earnings", label: "Mis Ganancias", icon: Wallet },
  { id: "profile", label: "Mi Perfil", icon: User },
] as const;
const cards: Variants = { shown: { transition: { staggerChildren: 0.08 } } };
const card: Variants = {
  hidden: { opacity: 0, y: 12 },
  shown: { opacity: 1, y: 0, transition: { duration: 0.24 } },
};
const surface = "min-w-0 rounded-xl border border-border/50 bg-card p-3 shadow-sm md:rounded-md md:border-border md:p-7 md:shadow-none";
const label = "text-[10px] font-bold uppercase tracking-wider text-accent md:text-xs md:tracking-widest";
const money = (value: string) => barberMoney.format(Number(value));

export default function BarberDashboard() {
  const { theme, toggleTheme } = useTheme();
  const reduced = Boolean(useReducedMotion());
  const [token] = useState(() => localStorage.getItem("staff_token") ?? sessionStorage.getItem("staff_token") ?? "");
  const [profile, setProfile] = useState<BarberProfile | null>(null);
  const [appointments, setAppointments] = useState<BarberAppointment[]>([]);
  const [upcoming, setUpcoming] = useState<BarberAppointment[] | null>(null);
  const [agendaDate, setAgendaDate] = useState("");
  const [datedAgenda, setDatedAgenda] = useState<{ date: string; appointments: BarberAppointment[] } | null>(null);
  const [agendaError, setAgendaError] = useState("");
  const [stats, setStats] = useState<BarberStats | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [view, setView] = useState<(typeof views)[number]["id"]>("day");
  const [passportId, setPassportId] = useState<number | null>(null);
  const [cancelAppointment, setCancelAppointment] = useState<BarberAppointment | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const focusRevision = useFocusRefresh(Boolean(token));
  const zone = profile?.zona_horaria ?? "America/Caracas";
  const day = branchDay(zone, now);
  const agendaClock = useMemo(() => new Intl.DateTimeFormat("es-VE", {
    timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }), [zone]);
  const appointmentTime = (value: string) => agendaClock.format(new Date(value));
  const viewedDate = agendaDate || day;
  const refresh = () => setRevision(value => value + 1);

  const leave = useCallback(() => {
    if (localStorage.getItem("staff_token") === token) {
      localStorage.removeItem("staff_token");
      localStorage.removeItem("staff_panel");
    }
    if (sessionStorage.getItem("staff_token") === token) sessionStorage.removeItem("staff_token");
    window.location.replace("/");
  }, [token]);

  const reportError = useCallback((cause: unknown) => {
    if (cause instanceof BarberRequestError && cause.status === 401) { leave(); return; }
    setError(cause instanceof Error ? cause.message : "No se pudo completar la operación.");
  }, [leave]);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!token) return;
    const sync = (event: StorageEvent) => {
      if (event.key === "staff_token" && event.oldValue === token && token !== event.newValue) window.location.reload();
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [token]);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    barberJson<{ profile: BarberProfile }>(token, "/barber/profile", { signal: controller.signal })
      .then(({ profile: loaded }) => {
        if (controller.signal.aborted) return;
        localStorage.setItem("staff_token", token);
        sessionStorage.removeItem("staff_token");
        localStorage.setItem("staff_panel", "/barber");
        setProfile(loaded);
      }).catch(cause => {
        if (controller.signal.aborted) return;
        if (cause instanceof BarberRequestError && cause.status === 403) { window.location.replace("/admin"); return; }
        reportError(cause);
      });
    return () => controller.abort();
  }, [token, reportError]);

  const ready = profile !== null;
  useEffect(() => {
    if (!ready || busy) return;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    Promise.all([
      barberJson<{ appointments: BarberAppointment[] }>(token, "/barber/appointments", options),
      barberJson<BarberStats>(token, "/barber/stats", options),
      barberJson<{ appointments: BarberAppointment[] }>(token, "/barber/appointments/upcoming", options),
    ]).then(([agenda, totals, future]) => {
      if (controller.signal.aborted) return;
      setAppointments(agenda.appointments);
      setStats(totals);
      setUpcoming(future.appointments);
    }).catch(cause => { if (!controller.signal.aborted) reportError(cause); });
    return () => controller.abort();
  }, [ready, busy, token, day, focusRevision, revision, reportError]);

  useEffect(() => {
    if (!ready || view !== "agenda" || viewedDate === day) return;
    const controller = new AbortController();
    setAgendaError("");
    barberJson<{ appointments: BarberAppointment[] }>(
      token, `/barber/appointments?${new URLSearchParams({ date: viewedDate })}`, { signal: controller.signal },
    ).then(data => {
      if (!controller.signal.aborted) setDatedAgenda({ date: viewedDate, appointments: data.appointments });
    }).catch(cause => {
      if (controller.signal.aborted) return;
      if (cause instanceof BarberRequestError && cause.status === 401) { reportError(cause); return; }
      setAgendaError(cause instanceof Error ? cause.message : "No pudimos consultar esta fecha.");
    });
    return () => controller.abort();
  }, [ready, view, day, viewedDate, token, focusRevision, revision, reportError]);

  async function commit(action: () => Promise<void>, success: string) {
    if (busy) return false;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
      setMessage(success);
      return true;
    } catch (cause) { reportError(cause); return false; }
    finally { setBusy(false); }
  }

  async function updateAppointment(item: BarberAppointment, notes?: string) {
    const state = notes === undefined ? "en_atencion" : "completada";
    return commit(async () => {
      const { appointment } = await barberJson<{ appointment: Pick<BarberAppointment, "id" | "estado"> }>(
        token, `/barber/appointments/${item.id}/status`, {
          method: "PATCH", body: JSON.stringify({ nuevo_estado: state, notas_barbero: notes }),
        });
      setAppointments(current => current.map(entry => entry.id === appointment.id ? { ...entry, estado: appointment.estado } : entry));
    }, state === "completada" ? "Corte finalizado." : "Atención iniciada.");
  }

  async function cancelFromAgenda(item: BarberAppointment, reason: string) {
    try {
      await barberJson(token, `/barber/appointments/${item.id}/cancel`, {
        method: "PATCH", body: JSON.stringify({ motivo: reason }),
      });
      setAppointments(current => current.filter(row => row.id !== item.id));
      setUpcoming(current => current?.filter(row => row.id !== item.id) ?? null);
      setDatedAgenda(current => current && { ...current, appointments: current.appointments.filter(row => row.id !== item.id) });
      setMessage("Cita cancelada.");
      refresh();
    } catch (cause) {
      if (cause instanceof BarberRequestError && cause.status === 401) leave();
      throw cause;
    }
  }

  function toggleAvailability() {
    const state = profile?.estado_disponibilidad === "descanso" ? "disponible" : "descanso";
    void commit(async () => {
      const data = await barberJson<{ estado_disponibilidad: Availability }>(token, "/barber/status", {
        method: "PUT", body: JSON.stringify({ estado_disponibilidad: state }),
      });
      setProfile(current => current && { ...current, ...data });
    }, state === "descanso" ? "Modo descanso activo." : "Estás disponible.");
  }

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    void commit(async () => {
      const data = await barberJson<{ profile: BarberProfile }>(token, "/barber/profile", {
        method: "PUT", body: JSON.stringify(fields),
      });
      setProfile(data.profile);
    }, "Perfil actualizado.");
  }

  const logout = () => void commit(async () => {
    try { await barberJson(token, "/auth/staff/logout", { method: "POST" }); }
    catch (cause) { if (!(cause instanceof BarberRequestError) || cause.status !== 401) throw cause; }
    leave();
  }, "");

  const selected = appointments.find(item => item.id === passportId);
  const next = appointments.find(item => item.estado === "confirmada");
  const agendaItems = viewedDate === day ? (stats ? appointments : null)
    : datedAgenda?.date === viewedDate ? datedAgenda.appointments : null;
  const onBreak = profile?.estado_disponibilidad === "descanso";
  const canOpen = (item: BarberAppointment) => viewedDate === day && item.estado !== "cancelada" && item.estado !== "no_asistio";
  const time = barberTime.format(now);
  const hour = Number(time.slice(0, 2));
  const greeting = hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches";
  const firstName = profile?.nombre.trim().split(/\s+/)[0];
  const totalWeek = Number(stats?.comisiones_semana ?? 0);
  const todayShare = totalWeek > 0 ? Math.min(100, Number(stats?.comisiones_hoy) / totalWeek * 100) : 0;

  function openView(id: typeof view) {
    setError("");
    setMessage("");
    setView(id);
  }
  function openPassport(item: BarberAppointment) {
    setError("");
    setPassportId(item.id);
  }
  const cancellationButton = (item: BarberAppointment) => canCancelFutureAppointment(item, now.getTime()) &&
    <button type="button" disabled={busy} className="admin-action admin-action-destructive min-h-11 text-xs md:text-sm"
      onClick={() => setCancelAppointment(item)}>Cancelar cita</button>;

  return <main className={`barber-shell admin-shell min-h-screen bg-background px-4 pt-4 font-sans text-foreground sm:px-6 md:pt-6 lg:px-8 ${profile ? "mobile-bottom-space" : "pb-4 md:pb-6"}`}>
    <div className="mx-auto max-w-7xl">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-2 md:gap-4 md:border-border md:pb-5">
        <div>
          <p className={label}>Barbería Premium</p>
          <div className="mt-1 font-display text-xl md:text-3xl">Panel del barbero</div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 md:gap-3">
          {profile && <button type="button" role="switch" aria-checked={onBreak} aria-label="En descanso" disabled={busy}
            onClick={toggleAvailability} className="flex min-h-11 items-center gap-2 rounded-xl border border-border/50 bg-card px-2 text-xs font-bold focus-visible:outline-accent disabled:opacity-60 md:gap-3 md:rounded md:border-border md:px-3 md:text-sm">
            <span className={onBreak ? "text-muted" : "text-accent"}>{onBreak ? "En descanso" : profile.estado_disponibilidad === "ocupado" ? "Ocupado" : "Disponible"}</span>
            <span aria-hidden="true" className={`relative h-6 w-11 rounded-full border ${onBreak ? "border-border bg-foreground/10" : "border-accent bg-accent-gold/25"}`}>
              <motion.span initial={false} animate={{ x: onBreak ? 19 : 0 }} transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 460, damping: 23 }}
                className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full ${onBreak ? "bg-muted" : "bg-accent"}`} />
            </span>
          </button>}
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
          <a href="/" aria-label="Sitio público" className="admin-action min-h-11 max-md:w-11 max-md:!p-0 md:min-h-10">
            <span className="hidden md:inline">Sitio público</span><ArrowUpRight size={16} aria-hidden="true" />
          </a>
          {token && <button type="button" aria-label="Cerrar sesión" disabled={busy} onClick={logout}
            className="admin-action min-h-11 max-md:w-11 max-md:!p-0 md:min-h-10"><LogOut size={16} aria-hidden="true" /> <span className="hidden md:inline">Cerrar sesión</span></button>}
        </div>
      </header>
      {onBreak && <p className="mt-4 border-l-2 border-border bg-card px-4 py-3 text-sm text-muted">Estás en descanso.</p>}
      {message && <p role="status" className="mt-4 text-sm text-positive">{message}</p>}
      {error && !selected && <div className="mt-4 flex flex-wrap items-center gap-3">
        <p role="alert" className="text-sm text-negative">{error}</p>
        {ready && <button type="button" className="admin-action" onClick={() => { setError(""); refresh(); }}>Actualizar agenda</button>}
      </div>}
      {!token ? <p className="py-12">Inicia sesión desde <a className="text-accent underline" href="/">el sitio público</a> para abrir tu panel.</p>
        : !profile ? (!error ? <p role="status" className="py-12 text-muted">Cargando perfil…</p> : <button className="admin-action mt-4" type="button" onClick={() => window.location.reload()}>Reintentar</button>)
        : <div className="mt-3 grid gap-4 md:mt-6 md:grid-cols-[10rem_minmax(0,1fr)] md:gap-7 lg:mt-7 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-12">
          <nav aria-label="Panel del barbero" className="sticky top-5 hidden flex-col gap-1 self-start border-r border-border pr-4 md:flex">
            {views.map(({ id, label: title, icon: Icon }) => <button key={id} type="button" aria-current={view === id ? "page" : undefined}
              onClick={() => openView(id)} className={`flex min-h-11 items-center gap-2 rounded border-l-2 px-3 text-left text-sm font-bold hover:bg-accent-gold/10 focus-visible:outline-accent ${view === id ? "border-accent text-accent" : "border-transparent text-muted"}`}>
              <Icon size={17} aria-hidden="true" /> {title}
            </button>)}
          </nav>
          <MobilePanelNav items={views.map(item => ({ ...item, label: item.id === "earnings" ? "Ganancias" : item.label }))}
            active={view} onChange={openView} />
          <AnimatePresence mode="wait" initial={false}>
            <motion.section key={view} initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, y: -6 }} transition={{ duration: reduced ? 0 : 0.2 }} className="min-w-0 pb-3 md:pb-12">
              {view === "day" && <>
                <p className={label}>{barberDate.format(now)}</p>
                <h1 className="my-1.5 break-words text-xl md:my-4 md:text-5xl">{greeting}, <em className="font-editorial text-accent">{firstName}</em></h1>
                <motion.div variants={cards} initial={reduced ? false : "hidden"} animate="shown"
                  className="mt-3 grid grid-cols-2 gap-2.5 md:mt-8 md:grid-cols-1 md:gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
                  <motion.article variants={reduced ? undefined : card} className={`${surface} max-md:col-span-2 max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:items-center max-md:gap-x-3 md:flex md:flex-col md:justify-between lg:row-span-2`}>
                    <p className={label}>Hora en Caracas</p>
                    <time className="block font-display text-5xl leading-none tabular-nums md:my-6 md:text-[clamp(4.75rem,12vw,9rem)]" dateTime={now.toISOString()}>{time}</time>
                    <p className="col-start-1 row-start-2 text-xs text-muted md:text-sm">{stats ? `${stats.cortes_hoy} ${stats.cortes_hoy === 1 ? "corte finalizado" : "cortes finalizados"} hoy` : "Consultando actividad de hoy…"}</p>
                  </motion.article>
                  <motion.article variants={reduced ? undefined : card} className={surface}><p className={label}>Citas para hoy</p><p className="mt-1 font-display text-2xl leading-none md:mt-3 md:text-5xl">{stats?.citas_hoy ?? "—"}</p></motion.article>
                  <motion.article variants={reduced ? undefined : card} className={surface}><p className={label}>Comisiones estimadas hoy</p><p className="mt-1 font-display text-2xl leading-none [overflow-wrap:anywhere] md:mt-3 md:text-5xl">{stats ? money(stats.estimadas_hoy) : "—"}</p></motion.article>
                  <motion.article variants={reduced ? undefined : card} className={`${surface} flex flex-wrap items-end justify-between gap-2.5 border-l-2 border-l-accent-gold max-md:col-span-2 md:gap-4 lg:col-span-2`}>
                    <div className="min-w-0"><p className={label}>Próximo cliente</p>
                      <h2 className="mt-1 font-editorial text-lg italic [overflow-wrap:anywhere] md:mt-2 md:text-2xl">{next?.cliente_nombre ?? (stats ? "No hay citas confirmadas por atender" : "Consultando agenda…")}</h2>
                      {next && <p className="mt-1 text-xs text-muted [overflow-wrap:anywhere] md:mt-2 md:text-sm">{appointmentTime(next.inicio_en)} · {next.servicio_nombre}</p>}
                    </div>
                    {next && <button type="button" disabled={busy} className="admin-primary min-h-11 text-xs md:text-sm" onClick={() => void updateAppointment(next)}>Iniciar Atención</button>}
                  </motion.article>
                  <motion.section variants={reduced ? undefined : card} aria-labelledby="upcoming-title" className={`${surface} max-md:col-span-2 lg:col-span-2`}>
                    <h2 id="upcoming-title" className="font-editorial text-lg italic md:text-2xl">Próximas Citas</h2>
                    {upcoming?.length ? <ul className="mt-2 divide-y divide-border/50 border-y border-border/50 md:mt-4 md:divide-border md:border-border">
                      {upcoming.map(item => <li key={item.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2 md:py-3">
                        <time className="text-sm font-bold text-accent" dateTime={item.inicio_en}>{dateLabel(item.fecha_local)} · {appointmentTime(item.inicio_en)}</time>
                        <span className="min-w-0 flex-1 basis-36 break-words text-xs md:text-base"><strong>{item.cliente_nombre}</strong> <span className="text-xs text-muted md:text-sm">· {item.servicio_nombre}</span></span>
                        <AppointmentStatusBadge status={item.estado} label={appointmentLabels[item.estado]} />
                      </li>)}
                    </ul> : <p className="mt-3 text-sm text-muted" role="status">{upcoming ? "No tienes citas próximas." : "Consultando próximas citas…"}</p>}
                  </motion.section>
                </motion.div>
              </>}
              {view === "agenda" && <>
                <div className="mb-3 flex flex-wrap items-end justify-between gap-2.5 md:mb-6 md:gap-4">
                  <div><h1 className="font-editorial text-xl italic md:text-3xl">Mi Agenda</h1>
                    <p className="mt-2 hidden text-sm text-muted md:block">{dateLabel(viewedDate)}</p></div>
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="grid min-w-0 max-w-full gap-1 text-sm font-bold">
                      <span className="sr-only md:not-sr-only">Fecha de la agenda</span>
                      <input type="date" min="0001-01-01" max="9999-12-31" className="admin-input bg-card text-foreground max-md:h-11 max-md:rounded-xl max-md:border-border/50 max-md:px-2.5 max-md:py-1" value={viewedDate}
                        onChange={event => {
                          if (event.currentTarget.validity.valid) { setAgendaError(""); setAgendaDate(event.currentTarget.value); }
                        }} />
                    </label>
                    <button type="button" onClick={() => { setAgendaError(""); setAgendaDate(""); }} className="admin-action min-h-11 text-xs md:min-h-10 md:text-sm">Hoy</button>
                  </div>
                </div>
                {agendaError ? <div className={surface}><p role="alert" className="text-negative">{agendaError}</p>
                  <button type="button" className="admin-action mt-3" onClick={refresh}>Reintentar</button></div>
                  : agendaItems?.length ? <>
                  <ul aria-label="Citas de mi agenda" className="flex flex-col gap-2.5 md:hidden">
                    {agendaItems.map(item => <li key={item.id} className={`${surface} space-y-1.5`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <time className="font-bold text-accent" dateTime={item.inicio_en}>{appointmentTime(item.inicio_en)}</time>
                        <AppointmentStatusBadge status={item.estado} label={appointmentLabels[item.estado]} />
                      </div>
                      <div className="[overflow-wrap:anywhere]">
                        <p className="text-sm font-bold">{item.cliente_nombre}</p>
                        <p className="text-xs text-muted">{item.servicio_nombre}</p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {canOpen(item) && <button type="button" onClick={() => openPassport(item)} className="admin-action min-h-11 text-xs">
                          Ver cita <ArrowUpRight size={16} aria-hidden="true" />
                        </button>}
                        {cancellationButton(item)}
                      </div>
                    </li>)}
                  </ul>
                  <ul className="hidden divide-y divide-border border-y border-border md:block">
                  {agendaItems.map(item => <li key={item.id}
                    className="flex flex-wrap items-center gap-x-3 border-l-2 border-l-transparent hover:border-l-accent-terracotta focus-within:border-l-accent-terracotta">
                    <button type="button" disabled={!canOpen(item)} onClick={() => openPassport(item)}
                      className="flex min-w-0 flex-1 basis-60 flex-wrap items-center gap-x-5 gap-y-2 px-2 py-4 text-left enabled:hover:bg-card focus-visible:outline-accent">
                      <time className="shrink-0 font-display text-2xl text-accent" dateTime={item.inicio_en}>{appointmentTime(item.inicio_en)}</time>
                      <span className="min-w-0 flex-1 basis-32 break-words"><strong className="block">{item.cliente_nombre}</strong><span className="text-sm text-muted">{item.servicio_nombre}</span></span>
                      <AppointmentStatusBadge status={item.estado} label={appointmentLabels[item.estado]} />
                      {canOpen(item) && <ArrowUpRight size={16} aria-hidden="true" />}
                    </button>
                    {cancellationButton(item)}
                  </li>)}
                </ul></> : agendaItems ? <p className={surface} role="status">No tienes citas para esta fecha.</p>
                  : <PanelRowsSkeleton label="Consultando agenda" />}
              </>}
              {view === "earnings" && <>
                <h1 className="font-editorial text-xl italic md:text-3xl">Mis Ganancias</h1>
                <p className="mb-6 mt-2 text-sm text-muted">Comisiones de cortes finalizados · semana desde el lunes</p>
                <div className={surface}>
                  <dl className="grid gap-6 sm:grid-cols-2">
                    <div><dt className={label}>Hoy</dt><dd className="mt-3 break-words font-display text-5xl">{stats ? money(stats.comisiones_hoy) : "—"}</dd></div>
                    <div><dt className={label}>Esta semana</dt><dd className="mt-3 break-words font-display text-5xl">{stats ? money(stats.comisiones_semana) : "—"}</dd></div>
                  </dl>
                  {stats && totalWeek > 0 && <><div aria-hidden="true" className="mt-6 h-2 overflow-hidden rounded bg-foreground/10"><div className="h-full bg-accent-gold" style={{ width: `${todayShare}%` }} /></div>
                    <p className="mt-2 text-sm text-muted">Hoy generaste el {Math.round(todayShare)} % de la comisión de esta semana.</p></>}
                </div>
              </>}
              {view === "profile" && <>
                <h1 className="mb-6 font-editorial text-xl italic md:text-3xl">Mi Perfil</h1>
                <div className={`${surface} space-y-7`}>
                  <ProfileAvatar name={profile.nombre} url={profile.avatar_url ?? profile.foto_url} token={token}
                    onChange={url => setProfile(current => current && { ...current, avatar_url: url })} onUnauthorized={leave} />
                  <form onSubmit={saveProfile} className="space-y-4 border-t border-border pt-6">
                    <label className="block text-sm font-bold">Biografía<textarea name="bio" maxLength={2000} rows={4} defaultValue={profile.bio ?? ""} className="admin-input mt-2" /></label>
                    <label className="block text-sm font-bold">Especialidades<input name="especialidades" maxLength={300} defaultValue={profile.especialidades ?? ""} className="admin-input mt-2" /></label>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block text-sm font-bold">Instagram<input name="instagram_url" type="url" maxLength={300} defaultValue={profile.instagram_url ?? ""} className="admin-input mt-2" /></label>
                      <label className="block text-sm font-bold">TikTok<input name="tiktok_url" type="url" maxLength={300} defaultValue={profile.tiktok_url ?? ""} className="admin-input mt-2" /></label>
                    </div>
                    <button type="submit" disabled={busy} className="admin-primary">Guardar perfil</button>
                  </form>
                </div>
              </>}
            </motion.section>
          </AnimatePresence>
        </div>}
      {selected && <BarberPassport appointment={selected} token={token} busy={busy} error={error}
        onClose={() => { setError(""); setPassportId(null); }} onChange={updateAppointment} onError={reportError} />}
      {cancelAppointment && <CancelAppointmentDialog name={cancelAppointment.cliente_nombre} reasonRequired={false}
        onClose={() => setCancelAppointment(null)} onConfirm={reason => cancelFromAgenda(cancelAppointment, reason)} />}
    </div>
  </main>;
}
