import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRightLeft, ArrowUpRight, CalendarDays, CalendarOff, Check, Clock3, CreditCard, LogOut, Moon, Search, Scissors, Shield, Sun, UserRound, Users, Wallet, X } from "lucide-react";
import AdminBlocks from "./AdminBlocks";
import AdminCaja from "./AdminCaja";
import AdminProfile from "./AdminProfile";
import AdminUsers from "./AdminUsers";
import AdminPayments from "../components/AdminPayments";
import MobilePanelNav from "../components/MobilePanelNav";
import PanelRowsSkeleton from "../components/PanelRowsSkeleton";
import SheetCloseButton from "../components/SheetCloseButton";
import AppointmentStatusBadge from "../components/AppointmentStatusBadge";
import CancelAppointmentDialog, { canCancelFutureAppointment } from "../components/CancelAppointmentDialog";
import { useAdminReceipt } from "../components/AdminReceipt";
import { adminJson, branchDay, staffRoles, type OperationsContext, type StaffProfile } from "../lib/admin";
import { useTheme } from "../lib/useTheme";
import { useFocusRefresh } from "../lib/useFocusRefresh";

type Appointment = {
  id: number;
  cliente_nombre: string;
  cliente_telefono: string | null;
  servicio_nombre: string;
  profesional_id: number;
  profesional_nombre: string;
  inicio_en: string;
  fin_en: string;
  estado: string;
  estado_confirmacion: "pendiente" | "confirmada" | "expirada";
  fecha_local: string;
  por_confirmar: boolean;
  cobrada: boolean;
  precio_aplicado: string;
  zona_horaria: string;
};
type Toast = { kind: "success" | "error"; message: string };
type StaffSessionProfile = Omit<StaffProfile, "telefono" | "avatar_url"> & { telefono?: string | null; avatar_url?: string | null };
// Los tokens de staff se validan en su propia ruta, con los tres roles del panel.
const profileEndpoint = "/api/admin/profile";
const views = [
  ["agenda", "Agenda", CalendarDays], ["payments", "Finanzas / Cobros", CreditCard], ["blocks", "Bloqueos", CalendarOff],
  ["cash", "Caja", Wallet], ["users", "Usuarios", Users], ["profile", "Perfil", UserRound],
] as const;

function isStaffProfile(value: unknown): value is StaffSessionProfile {
  if (typeof value !== "object" || value === null) return false;
  const { nombre, email, telefono, avatar_url, rol, sucursal } = value as Partial<StaffProfile>;
  return typeof nombre === "string" && (email === null || typeof email === "string") &&
    (telefono === undefined || telefono === null || typeof telefono === "string") &&
    (avatar_url === undefined || avatar_url === null || typeof avatar_url === "string") &&
    (rol === "admin" || rol === "recepcion" || rol === "profesional") &&
    (sucursal === null || typeof sucursal === "string");
}

const statusLabels: Record<string, string> = {
  pendiente: "Pendiente", confirmada: "Confirmada", en_atencion: "En atención",
  completada: "Completada", cancelada: "Cancelada", no_asistio: "No asistió",
};

function hour(value: string, timeZone: string) {
  return new Intl.DateTimeFormat("es-VE", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone }).format(new Date(value));
}

const nextAction: Record<string, { label: string; state: string }> = {
  confirmada: { label: "Check-in", state: "en_atencion" },
};

function awaitingConfirmation(item: Appointment, now: number) {
  return item.por_confirmar && Date.parse(item.inicio_en) > now;
}

function ReassignDialog({ item, token, saving, onClose, onConfirm }: {
  item: Appointment;
  token: string;
  saving: boolean;
  onClose: () => void;
  onConfirm: (id: number) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [options, setOptions] = useState<OperationsContext["professionals"] | null>(null);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    adminJson<OperationsContext>(token, "/api/admin/operations/context", { signal: controller.signal })
      .then(data => setOptions(data.professionals.filter(person => person.id !== item.profesional_id)))
      .catch(() => { if (!controller.signal.aborted) setError("No se pudo cargar la lista de barberos."); });
    return () => controller.abort();
  }, [token, item.profesional_id]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !selected) return;
    setError("");
    try { await onConfirm(Number(selected)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "No se pudo reasignar la cita."); }
  }

  return <dialog ref={dialog} aria-labelledby="reassign-title" aria-describedby="reassign-summary"
    onCancel={event => { event.preventDefault(); if (!saving) onClose(); }}
    className="admin-surface admin-modal-dialog responsive-dialog text-foreground backdrop:bg-photo-surface/80 md:max-w-md">
    <SheetCloseButton onClose={onClose} disabled={saving} />
    <h2 id="reassign-title" className="flex items-center gap-2 pr-9 font-display text-2xl text-accent md:text-3xl">
      <ArrowRightLeft aria-hidden="true" size={22} strokeWidth={1.5} /> Reasignar barbero
    </h2>
    <div id="reassign-summary" className="my-4 space-y-1 rounded-md border border-border bg-accent-gold/5 p-3 text-sm [overflow-wrap:anywhere]">
      <p>Cita de <strong>{item.cliente_nombre}</strong> para {item.servicio_nombre} a las <strong>{hour(item.inicio_en, item.zona_horaria)}</strong></p>
      <p className="text-muted">Actualmente asignado a: <strong className="text-accent">{item.profesional_nombre}</strong></p>
    </div>
    <form onSubmit={submit} className="space-y-4">
      {options === null ? !error && <p role="status" className="text-sm text-muted">Cargando barberos…</p>
        : options.length === 0 ? <p role="status" className="text-sm text-muted">No hay otros barberos activos en esta sucursal.</p>
        : <label className="grid gap-1 text-sm font-bold">Nuevo barbero
          <select required className="admin-input min-h-11 min-w-0" disabled={saving} value={selected}
            onChange={event => { setSelected(event.target.value); setError(""); }}>
            <option value="" disabled>Selecciona un barbero</option>
            {options.map(person => <option key={person.id} value={person.id}>{person.nombre}</option>)}
          </select>
        </label>}
      {error && <p role="alert" className="text-sm text-negative [overflow-wrap:anywhere]">{error}</p>}
      <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
        <button type="button" className="admin-action" disabled={saving} onClick={onClose}>Cancelar</button>
        <button type="submit" className="admin-primary" disabled={saving || !selected} aria-busy={saving}>
          {saving ? "Reasignando…" : "Confirmar Reasignación"}
        </button>
      </div>
    </form>
  </dialog>;
}

export default function AdminDashboard() {
  const { theme, toggleTheme } = useTheme();
  const reducedMotion = useReducedMotion();
  const { printReceipt, documentToPrint } = useAdminReceipt();
  const [token, setToken] = useState(() => localStorage.getItem("staff_token") ?? sessionStorage.getItem("staff_token") ?? "");
  const [profile, setProfile] = useState<StaffProfile | null>(null);
  const validated = profile !== null;
  const [view, setView] = useState<(typeof views)[number][0]>("agenda");
  const [sessionError, setSessionError] = useState("");
  const [sessionRetry, setSessionRetry] = useState(0);
  const [loggingIn, setLoggingIn] = useState(false);
  const [closingSession, setClosingSession] = useState(false);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loginNotice, setLoginNotice] = useState(() => sessionStorage.getItem("staff_login_notice") ?? "");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [manualAppointment, setManualAppointment] = useState<Appointment | null>(null);
  const [cancelAppointment, setCancelAppointment] = useState<Appointment | null>(null);
  const [reassignment, setReassignment] = useState<Appointment | null>(null);
  const [manualError, setManualError] = useState("");
  const manualDialog = useRef<HTMLDialogElement>(null);
  const paymentDialog = useRef<HTMLDialogElement>(null);
  const [agendaNow, setAgendaNow] = useState(Date.now);
  const branchToday = branchDay(profile?.zona_horaria ?? "America/Caracas", new Date(agendaNow));
  const defaultPeriod = !dateFrom && !dateTo;
  const queryFrom = defaultPeriod ? branchToday : dateFrom;
  const [paymentAppointment, setPaymentAppointment] = useState<Appointment | null>(null);
  const [tip, setTip] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState("efectivo");
  const [paymentError, setPaymentError] = useState("");
  const [paying, setPaying] = useState(false);
  const updatingAgenda = updatingId !== null || paying;
  const focusRefresh = useFocusRefresh(validated && view === "agenda" && !updatingAgenda);

  useEffect(() => { sessionStorage.removeItem("staff_login_notice"); }, []);
  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  useEffect(() => {
    if (!validated || view !== "agenda") return;
    setAgendaNow(Date.now());
    const timer = setInterval(() => setAgendaNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, [validated, view]);

  useLayoutEffect(() => {
    // El diálogo nativo mantiene el foco dentro de la acción activa.
    const dialog = manualDialog.current ?? paymentDialog.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, [manualAppointment, paymentAppointment]);

  useEffect(() => {
    if (!token) return;
    const syncLogout = (event: StorageEvent) => {
      if (event.key === "staff_token" && event.storageArea === localStorage && event.oldValue === token && !event.newValue) resetSession();
    };
    window.addEventListener("storage", syncLogout);
    return () => window.removeEventListener("storage", syncLogout);
  }, [token]);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    let status: number | null = null;
    let data: unknown = null;
    // El panel espera la validación del servidor antes de cargar datos de la sucursal.
    fetch(profileEndpoint, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal, cache: "no-store" })
      .then(async response => {
        status = response.status;
        const body = await response.text().catch(() => "");
        if (controller.signal.aborted) return;
        // Los errores del proxy o de un backend anterior también pueden llegar en HTML.
        data = body.slice(0, 500);
        if (response.headers.get("content-type")?.includes("application/json")) {
          try { data = JSON.parse(body) as unknown; } catch { /* El texto sirve para diagnosticar una respuesta inválida. */ }
        }
        if (response.status === 401 || response.status === 403) {
          console.error("El servidor rechazó la sesión de staff.", { endpoint: profileEndpoint, status, data });
          rejectSession(response.status);
          return;
        }
        if (!response.ok) throw new Error("Error HTTP al validar el perfil.");
        if (typeof data !== "object" || data === null || !("user" in data) || !isStaffProfile(data.user)) {
          throw new Error("El servidor devolvió un perfil de staff inválido.");
        }
        localStorage.setItem("staff_token", token);
        sessionStorage.removeItem("staff_token");
        if (data.user.rol === "profesional") {
          localStorage.setItem("staff_panel", "/barber");
          window.location.replace("/barber");
          return;
        }
        localStorage.setItem("staff_panel", "/admin");
        setSessionError("");
        setProfile({ ...data.user, telefono: data.user.telefono ?? null, avatar_url: data.user.avatar_url ?? null });
      }).catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        console.error("No se pudo validar la sesión de staff.", { endpoint: profileEndpoint, status, data, cause });
        setSessionError(status === 404
          ? "El servidor no tiene disponible la validación del panel. Actualiza el backend e inténtalo de nuevo."
          : "No pudimos validar tu sesión con el servidor. Inténtalo de nuevo en unos instantes.");
      });
    return () => controller.abort();
  }, [token, sessionRetry]);

  function showToast(kind: Toast["kind"], message: string) {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ kind, message });
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }

  function notifyStaff(kind: Toast["kind"], message: string) {
    // Una petición anterior puede terminar después de cerrar sesión.
    if (localStorage.getItem("staff_token") === token) showToast(kind, message);
  }

  useEffect(() => {
    if (!token || !validated || view !== "agenda" || updatingAgenda) return;
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (queryFrom) params.set("from", queryFrom);
    if (dateTo) params.set("to", dateTo);
    if (statusFilter) params.set("status", statusFilter);
    setLoading(true);
    setError("");
    fetch(`/api/admin/appointments/today?${params}`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (controller.signal.aborted) return;
        if (response.status === 401 || response.status === 403) {
          controller.abort();
          rejectSession(response.status);
          return;
        }
        if (!response.ok) throw new Error("No se pudieron cargar las citas.");
        const data = await response.json() as { appointments: Appointment[] };
        if (!controller.signal.aborted) { setAppointments(data.appointments); setAgendaNow(Date.now()); setError(""); }
      })
      .catch((cause: unknown) => { if (!controller.signal.aborted) { const message = cause instanceof Error ? cause.message : "Error de conexión."; setAppointments([]); setError(message); showToast("error", message); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [token, validated, view, focusRefresh, updatingAgenda, queryFrom, dateTo, statusFilter]);

  function resetSession() {
    if (localStorage.getItem("staff_token") === token) localStorage.removeItem("staff_token");
    if (sessionStorage.getItem("staff_token") === token) sessionStorage.removeItem("staff_token");
    setLoginNotice("");
    setToken("");
    setProfile(null);
    setAppointments([]);
    setDateFrom("");
    setDateTo("");
    setStatusFilter("");
    setSearch("");
    setLoading(true);
    setSessionError("");
    setError("");
    setToast(null);
    setPaymentAppointment(null);
    setManualAppointment(null);
    setCancelAppointment(null);
    setReassignment(null);
    setManualError("");
    setView("agenda");
  }

  function logout() {
    if (!token || closingSession) return;
    setClosingSession(true);
    if (localStorage.getItem("staff_token") === token) localStorage.removeItem("staff_panel");
    resetSession();
    // La solicitud de revocación puede continuar durante la navegación.
    void fetch("/api/auth/staff/logout", {
      method: "POST", headers: { Authorization: `Bearer ${token}` }, keepalive: true,
    }).catch(() => {});
    window.location.replace("/");
  }

  function rejectSession(status = 401) {
    resetSession();
    setError(status === 403 ? "Esta cuenta no tiene acceso al panel." : "La sesión venció. Ingresa de nuevo.");
  }

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loggingIn) return;
    setLoggingIn(true);
    setError("");
    try {
      const response = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
      if (!response.ok) throw new Error("Credenciales inválidas.");
      const data = await response.json() as { token: string };
      setToken(data.token);
      setPassword("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Error de conexión."); }
    finally { setLoggingIn(false); }
  }

  async function updateStatus(item: Appointment) {
    const action = nextAction[item.estado];
    if (!action || updatingId !== null) return;
    const id = item.id;
    setUpdatingId(item.id);
    setError("");
    try {
      const response = await fetch(`/api/admin/appointments/${id}/status`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ nuevo_estado: action.state }),
      });
      if (!response.headers.get("content-type")?.includes("application/json")) {
        throw new Error(response.status === 404
          ? "La ruta de cambio de estado no está disponible. Reinicia el backend para cargar la versión actual."
          : `El servidor devolvió una respuesta inesperada (${response.status}).`);
      }
      if (!response.ok) {
        const data = await response.json() as { error?: string };
        throw new Error(data.error ?? "No se pudo actualizar la cita.");
      }
      const data = await response.json() as { appointment: { id: number; estado: string } };
      setAppointments(current => current.map(appointment => appointment.id === data.appointment.id ? {
        ...appointment,
        estado: data.appointment.estado,
        por_confirmar: data.appointment.estado === "confirmada" && appointment.por_confirmar,
      } : appointment));
      showToast("success", action.state === "en_atencion" ? "Check-in registrado." : "Cita confirmada.");
    } catch (cause) { const message = cause instanceof Error ? cause.message : "Error de conexión."; setError(message); showToast("error", message); }
    finally { setUpdatingId(null); }
  }

  async function reassign(item: Appointment, professionalId: number) {
    setUpdatingId(item.id);
    try {
      const { appointment } = await adminJson<{ appointment: Pick<Appointment, "profesional_id" | "profesional_nombre"> }>(
        token, `/api/admin/appointments/${item.id}/reassign`, {
          method: "PATCH", body: JSON.stringify({ new_professional_id: professionalId }),
        });
      if (localStorage.getItem("staff_token") !== token) return;
      setAppointments(current => current.map(row => row.id === item.id ? { ...row, ...appointment } : row));
      setReassignment(null);
      showToast("success", `Cita reasignada a ${appointment.profesional_nombre}.`);
    } finally { setUpdatingId(null); }
  }

  async function cancelFromAgenda(item: Appointment, reason: string) {
    setUpdatingId(item.id);
    try {
      await adminJson(token, `/api/admin/appointments/${item.id}/status`, {
        method: "PATCH", body: JSON.stringify({ nuevo_estado: "cancelada", motivo: reason }),
      });
      setAppointments(current => current.map(row => row.id === item.id ? { ...row, estado: "cancelada", por_confirmar: false } : row));
      showToast("success", "Cita cancelada.");
    } finally { setUpdatingId(null); }
  }

  async function confirmManually(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!manualAppointment || updatingId !== null) return;
    setUpdatingId(manualAppointment.id);
    setManualError("");
    try {
      const { appointment } = await adminJson<{ appointment: Pick<Appointment, "id" | "estado" | "estado_confirmacion"> }>(
        token, `/api/appointments/${manualAppointment.id}/confirm`, { method: "POST" });
      if (localStorage.getItem("staff_token") !== token) return;
      setAppointments(current => current.map(item => item.id === appointment.id ? {
        ...item, ...appointment, por_confirmar: false,
      } : item));
      setManualAppointment(null);
      showToast("success", "Cita confirmada manualmente.");
    } catch (cause) {
      setManualError(cause instanceof Error ? cause.message : "No pudimos confirmar la cita.");
    } finally { setUpdatingId(null); }
  }

  async function pay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!paymentAppointment || paying) return;
    if (!/^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/.test(tip)) { setPaymentError("Ingresa una propina válida con máximo dos decimales."); return; }
    setPaying(true);
    setPaymentError("");
    try {
      const response = await fetch(`/api/admin/appointments/${paymentAppointment.id}/pay`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ metodo_pago: paymentMethod, propina: Number(tip) }),
      });
      if (!response.headers.get("content-type")?.includes("application/json")) throw new Error("El servidor devolvió una respuesta inesperada. Reinicia el backend.");
      const data = await response.json() as { error?: string; appointment?: { id: number; estado: string } };
      if (!response.ok || !data.appointment) throw new Error(data.error ?? "No se pudo registrar el cobro.");
      setAppointments((current) => current.map((item) => item.id === data.appointment!.id ? { ...item, estado: data.appointment!.estado, cobrada: true } : item));
      setPaymentAppointment(null);
      setTip("0");
      showToast("success", "Cobro registrado correctamente.");
    } catch (cause) { const message = cause instanceof Error ? cause.message : "Error de conexión."; setPaymentError(message); showToast("error", message); }
    finally { setPaying(false); }
  }

  const normalizedSearch = search.trim().toLocaleLowerCase("es");
  const onlyToday = dateFrom === branchToday && dateTo === branchToday;
  const periodLabel = defaultPeriod ? "Hoy y próximas" : onlyToday ? "Hoy" : "Periodo seleccionado";
  const filteredAppointments = appointments.filter(item => item.cliente_nombre.toLocaleLowerCase("es").includes(normalizedSearch));
  // El resumen se calcula a partir de las mismas filas que están visibles en la agenda.
  const pendingCount = filteredAppointments.filter(item => awaitingConfirmation(item, agendaNow)).length;
  const estimatedCents = filteredAppointments.reduce((total, item) =>
    item.estado === "cancelada" ? total : total + Math.round(Number(item.precio_aplicado) * 100), 0);
  const summaryReady = !loading && (!error || appointments.length > 0);
  const canManageConfirmation = profile?.rol === "admin" || profile?.rol === "recepcion";
  const visibleViews = views.filter(([id]) => {
    if (id === "users") return profile?.rol === "admin";
    return profile?.rol !== "profesional" || (id !== "cash" && id !== "payments");
  });

  function agendaActions(item: Appointment) {
    const canManual = canManageConfirmation && (awaitingConfirmation(item, agendaNow) ||
      (item.estado === "pendiente" && Date.parse(item.inicio_en) > agendaNow));
    const canCancel = canManageConfirmation && (canCancelFutureAppointment(item, agendaNow) ||
      (profile?.rol === "admin" && item.estado === "en_atencion"));
    const action = nextAction[item.estado];
    return <div className="flex flex-wrap items-center gap-2">
      {canManual && <button type="button" disabled={updatingId !== null} title="Confirmar Manualmente"
        aria-label={`Confirmar Manualmente la cita de ${item.cliente_nombre}`}
        onClick={() => { setManualError(""); setManualAppointment(item); }} className="admin-action min-h-11">
        <Shield aria-hidden="true" size={17} className="shrink-0" /> Confirmar manualmente
      </button>}
      {action ? <button type="button" disabled={updatingId !== null} onClick={() => updateStatus(item)} className="admin-action min-h-11">
        {updatingId === item.id ? "Guardando…" : action.label}</button>
        : item.estado === "en_atencion" || (item.estado === "completada" && item.cobrada === false) ? <button type="button" disabled={paying}
          onClick={() => { setPaymentAppointment(item); setTip("0"); setPaymentMethod("efectivo"); setPaymentError(""); }}
          className="admin-action min-h-11">{item.estado === "completada" ? "Cobrar" : "Completar y Cobrar"}</button>
        : item.estado === "completada" ? <Check aria-label="Cobro completado" size={18} className="text-positive" />
        : !canManual && !canCancel && <span className="text-muted md:inline-block hidden">—</span>}
      {canManageConfirmation && (item.estado === "pendiente" || item.estado === "confirmada") &&
        <button type="button" className="admin-action min-h-11" disabled={updatingAgenda} aria-haspopup="dialog"
          aria-label={`Reasignar la cita de ${item.cliente_nombre}`} onClick={() => setReassignment(item)}>
          <ArrowRightLeft aria-hidden="true" size={17} strokeWidth={1.5} /> Reasignar
        </button>}
      {canCancel && <button type="button" disabled={updatingAgenda} className="admin-action admin-action-destructive min-h-11"
        onClick={() => setCancelAppointment(item)}>Cancelar cita</button>}
    </div>;
  }

  const ThemeIcon = theme === "dark" ? Sun : Moon;
  const themeLabel = theme === "dark" ? "Activar tema claro" : "Activar tema oscuro";
  const enter = reducedMotion ? false : { opacity: 0, y: 8 };

  return <main className={`admin-shell management-shell min-h-screen bg-background px-4 pt-4 font-sans text-foreground sm:px-6 md:pt-6 lg:px-8 ${profile ? "mobile-bottom-space" : "pb-4 md:pb-6"}`}>
    <div className="mx-auto max-w-screen-2xl">
      <header className="mb-7 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-accent"><Scissors aria-hidden="true" size={17} /> Barbería Premium</p>
          <h1 className="mt-2 font-display text-3xl tracking-wide md:text-5xl">Panel de gestión</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" aria-label={themeLabel} title={themeLabel} className="admin-action aspect-square" onClick={toggleTheme}>
            <motion.span key={theme} initial={reducedMotion ? false : { opacity: 0, rotate: -30 }} animate={{ opacity: 1, rotate: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.2 }}><ThemeIcon aria-hidden="true" size={19} /></motion.span>
          </button>
          <a className="admin-action" href="/">Ver sitio público <ArrowUpRight aria-hidden="true" size={15} /></a>
          {profile && <button type="button" className="admin-action min-h-11 md:hidden" aria-label="Cerrar sesión"
            onClick={() => void logout()} disabled={closingSession}><LogOut aria-hidden="true" size={17} /></button>}
        </div>
      </header>
      {profile && loginNotice && <div role="status" className="admin-surface mb-5 flex items-center justify-between gap-4 px-4 py-2 text-sm text-positive"><span>{loginNotice}</span><button type="button" onClick={() => setLoginNotice("")} aria-label="Cerrar aviso" className="admin-action"><X aria-hidden="true" size={17} /></button></div>}
      {!token ? <form onSubmit={login} className="admin-surface max-w-md space-y-4 p-6">
        <h2 className="font-display text-xl md:text-3xl">Acceso de staff</h2>
        <label className="block text-sm">Correo<input required type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} className="admin-input mt-1" /></label>
        <label className="block text-sm">Contraseña<input required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="admin-input mt-1" /></label>
        <button disabled={loggingIn} className="admin-primary">{loggingIn ? "Ingresando…" : "Ingresar"}</button>
      </form> : !profile ? <div className="space-y-4">
        <p role={sessionError ? "alert" : "status"} className={sessionError ? "text-negative" : undefined}>{sessionError || "Validando sesión…"}</p>
        {sessionError && <button onClick={() => { setSessionError(""); setSessionRetry(value => value + 1); }} className="admin-action mr-2">Reintentar</button>}
        {sessionError && <button onClick={() => void logout()} disabled={closingSession} className="admin-action"><LogOut aria-hidden="true" size={16} /> {closingSession ? "Cerrando sesión…" : "Cerrar sesión"}</button>}
      </div> : <div className="grid items-start gap-5 md:grid-cols-[10.5rem_minmax(0,1fr)] lg:grid-cols-[13.5rem_minmax(0,1fr)] xl:gap-8">
        <nav aria-label="Vistas del panel" className="admin-surface sticky top-6 hidden flex-col gap-1 p-2 md:flex">
          <div className="min-w-0 border-b border-border px-3 pb-3 pt-2">
            <p className="truncate text-sm font-bold" title={profile.sucursal ?? undefined}>{profile.sucursal ?? "Sin sucursal asignada"}</p>
            <p className="mt-0.5 text-xs text-muted">{staffRoles[profile.rol]}</p>
          </div>
          {visibleViews.map(([id, label, Icon]) =>
            <button key={id} type="button" aria-current={view === id ? "page" : undefined} onClick={() => setView(id)}
              className={`flex min-h-11 items-center gap-2 rounded border-l-2 px-3 py-2.5 text-left text-sm font-bold hover:bg-accent-gold/10 focus-visible:outline-accent ${view === id ? "border-accent-gold bg-accent-gold/15 text-accent" : "border-transparent text-foreground"}`}>
              <Icon aria-hidden="true" size={17} className="shrink-0" />{label}
            </button>)}
          <button type="button" onClick={() => void logout()} disabled={closingSession} className="flex min-h-11 items-center gap-2 rounded px-3 py-2.5 text-left text-sm text-muted hover:bg-accent-gold/10 hover:text-accent focus-visible:outline-accent disabled:opacity-60 lg:mt-3">
            <LogOut aria-hidden="true" size={17} /> {closingSession ? "Cerrando sesión…" : "Cerrar sesión"}
          </button>
        </nav>
        <MobilePanelNav items={visibleViews.map(([id, label, icon]) => ({ id, label: id === "payments" ? "Finanzas" : label, icon }))}
          active={view} onChange={setView} />
        {/* La vista activa entra con opacidad y desplazamiento sin demorar la navegación. */}
        <motion.div key={view} initial={enter} animate={{ opacity: 1, y: 0 }} transition={{ duration: reducedMotion ? 0 : 0.22 }} className="min-w-0">
        {view === "agenda" && <>
        <section aria-label="Resumen de la agenda" className="mb-8 grid gap-3 sm:grid-cols-3">
          {([[onlyToday ? "Citas hoy" : "Citas del periodo", filteredAppointments.length, CalendarDays], ["Por confirmar", pendingCount, Clock3],
            ["Ingresos estimados", `USD ${(estimatedCents / 100).toFixed(2)}`, Wallet]] as const).map(([label, value, Icon], index) =>
            <motion.div key={label} initial={enter} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.22, delay: reducedMotion ? 0 : index * 0.05 }} className="admin-surface px-5 py-4">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted"><Icon aria-hidden="true" size={17} className="text-accent" />{label}</p>
              <p className="mt-2 break-words font-display text-3xl leading-none text-accent md:mt-3 md:text-4xl" aria-label={`${label}: ${summaryReady ? value : "sin datos"}`}>{summaryReady ? value : "—"}</p>
            </motion.div>)}
        </section>
        <section aria-labelledby="agenda-title">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 id="agenda-title" className="font-display text-xl tracking-wide md:text-3xl">Agenda</h2>
            {summaryReady && <p className="text-sm tabular-nums text-muted">{filteredAppointments.length} citas · {periodLabel}</p>}
          </div>
          <div className="admin-surface my-4 grid grid-cols-[minmax(0,1fr)] gap-3 p-3 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr] sm:p-4">
            <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-4">
              <button type="button" aria-pressed={defaultPeriod} className="admin-action aria-pressed:border-accent"
                onClick={() => { setDateFrom(""); setDateTo(""); }}>Hoy y próximas</button>
              <button type="button" aria-pressed={onlyToday} className="admin-action aria-pressed:border-accent"
                onClick={() => { setDateFrom(branchToday); setDateTo(branchToday); }}>Hoy</button>
            </div>
            <label className="grid gap-1 text-sm font-bold">Buscar cliente
              <span className="relative"><Search aria-hidden="true" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Nombre del cliente" className="admin-input pl-9" /></span>
            </label>
            <label className="grid gap-1 text-sm font-bold">Desde<input type="date" value={dateFrom} min="0001-01-01" max={dateTo || "9999-12-31"} onChange={event => { if (event.currentTarget.validity.valid) setDateFrom(event.currentTarget.value); }} className="admin-input" /></label>
            <label className="grid gap-1 text-sm font-bold">Hasta<input type="date" value={dateTo} min={dateFrom || "0001-01-01"} max="9999-12-31" onChange={event => { if (event.currentTarget.validity.valid) setDateTo(event.currentTarget.value); }} className="admin-input" /></label>
            <label className="grid gap-1 text-sm font-bold">Estado
              <select className="admin-input" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
                <option value="">Todas</option>
                {Object.entries(statusLabels).map(([state, label]) => <option key={state} value={state}>{label}</option>)}
              </select>
            </label>
          </div>
          {loading ? <PanelRowsSkeleton label="Cargando citas" />
            : filteredAppointments.length === 0 ? <p className="admin-surface p-5 text-muted">{error ? "La agenda no está disponible." : "No hay citas que coincidan con los filtros."}</p>
            : <>
              <ul aria-label="Citas de la agenda" className="flex flex-col gap-4 md:hidden">
                {filteredAppointments.map(item => <li key={item.id} className="admin-surface min-w-0 space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <time dateTime={item.inicio_en} className="font-bold text-accent">{hour(item.inicio_en, item.zona_horaria)}–{hour(item.fin_en, item.zona_horaria)}</time>
                      <p className="text-xs text-muted">{new Date(item.inicio_en).toLocaleDateString("es-VE", { timeZone: item.zona_horaria })}</p>
                    </div>
                    <div>
                      <AppointmentStatusBadge status={item.estado} label={statusLabels[item.estado] ?? item.estado} />
                      {awaitingConfirmation(item, agendaNow) && <p className="mt-1 text-xs text-accent">Por confirmar</p>}
                    </div>
                  </div>
                  <div className="[overflow-wrap:anywhere]">
                    <p className="font-bold">{item.cliente_nombre}</p>
                    <p className="text-sm">{item.servicio_nombre}</p>
                    <p className="mt-1 text-xs text-muted">{item.profesional_nombre}{item.cliente_telefono && " · " + item.cliente_telefono}</p>
                  </div>
                  {agendaActions(item)}
                </li>)}
              </ul>
              <div className="admin-surface hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-accent-gold/10 text-xs uppercase tracking-wider text-accent">
                    <tr>{["Fecha y hora", "Cliente", "Servicio", "Profesional", "Estado", "Acción"].map(label =>
                      <th key={label} scope="col" className="px-4 py-3">{label}</th>)}</tr>
                  </thead>
                  <tbody>{filteredAppointments.map(item => <tr key={item.id}
                    className="group border-b border-border last:border-b-0 hover:bg-accent-gold/10 focus-within:bg-accent-gold/10">
                    <td className="whitespace-nowrap border-l-2 border-l-transparent px-4 py-3 font-bold group-hover:border-l-accent-terracotta group-focus-within:border-l-accent-terracotta">
                      {new Date(item.inicio_en).toLocaleDateString("es-VE", { timeZone: item.zona_horaria })}
                      <span className="block text-xs text-muted">{hour(item.inicio_en, item.zona_horaria)}–{hour(item.fin_en, item.zona_horaria)}</span>
                    </td>
                    <td className="px-4 py-3">{item.cliente_nombre}<span className="block text-xs text-muted">{item.cliente_telefono}</span></td>
                    <td className="px-4 py-3">{item.servicio_nombre}</td>
                    <td className="px-4 py-3">{item.profesional_nombre}</td>
                    <td className="px-4 py-3">
                      <AppointmentStatusBadge status={item.estado} label={statusLabels[item.estado] ?? item.estado} />
                      {awaitingConfirmation(item, agendaNow) && <span className="mt-1 block whitespace-nowrap text-xs text-accent">Por confirmar</span>}
                    </td>
                    <td className="px-4 py-3">{agendaActions(item)}</td>
                  </tr>)}</tbody>
                </table>
              </div>
            </>}
        </section>
        </>}
        {view === "payments" && <AdminPayments token={token} branch={profile.sucursal} printReceipt={printReceipt} />}
        {view === "blocks" && <AdminBlocks token={token} canEdit={profile.rol !== "profesional"} notify={notifyStaff} />}
        {view === "cash" && <AdminCaja token={token} canClose={profile.rol === "admin"} branch={profile.sucursal} notify={notifyStaff} printReceipt={printReceipt} />}
        {view === "users" && profile.rol === "admin" && <AdminUsers token={token} timeZone={profile.zona_horaria ?? "America/Caracas"} notify={notifyStaff} />}
        {view === "profile" && <AdminProfile token={token} profile={profile} notify={notifyStaff} onUnauthorized={rejectSession}
          onAvatarChange={url => { if (localStorage.getItem("staff_token") === token) setProfile(current => current && { ...current, avatar_url: url }); }}
          onSaved={updated => { if (localStorage.getItem("staff_token") === token) setProfile(current => current && { ...updated, avatar_url: current.avatar_url }); }} />}
        </motion.div>
      </div>}
      {error && <p role="alert" className="mt-4 rounded border border-negative/50 p-4 text-negative">{error}</p>}
      {toast && <div role={toast.kind === "error" ? "alert" : "status"} className={`admin-surface admin-toast fixed right-4 top-4 z-[60] max-w-[calc(100%-2rem)] border-l-2 px-5 py-3 sm:max-w-sm ${toast.kind === "error" ? "border-l-accent-oxblood text-negative" : "border-l-accent-sage text-positive"}`}>{toast.message}</div>}
      {reassignment && <ReassignDialog item={reassignment} token={token} saving={updatingId !== null}
        onClose={() => setReassignment(null)} onConfirm={id => reassign(reassignment, id)} />}
      {cancelAppointment && <CancelAppointmentDialog name={cancelAppointment.cliente_nombre} reasonRequired={cancelAppointment.estado === "en_atencion"}
        onClose={() => setCancelAppointment(null)} onConfirm={reason => cancelFromAgenda(cancelAppointment, reason)} />}
      {manualAppointment && <dialog ref={manualDialog} aria-labelledby="admin-confirm-title" aria-describedby="admin-confirm-help"
        onCancel={event => { event.preventDefault(); if (updatingId === null) setManualAppointment(null); }}
        className="admin-surface admin-modal-dialog responsive-dialog text-foreground backdrop:bg-photo-surface/80 md:max-w-sm">
        <SheetCloseButton onClose={() => setManualAppointment(null)} disabled={updatingId !== null} />
        <h2 id="admin-confirm-title" className="flex items-center gap-2 pr-10 font-display text-xl text-accent md:pr-0 md:text-3xl">
          <Shield aria-hidden="true" size={22} className="shrink-0" /> Confirmar manualmente
        </h2>
        <p className="mt-2 text-xs text-muted [overflow-wrap:anywhere] md:text-sm">{manualAppointment.cliente_nombre} · {manualAppointment.servicio_nombre}</p>
        <p id="admin-confirm-help" className="mt-2 text-xs leading-relaxed md:mt-4 md:text-sm">¿Estás seguro de que deseas confirmar esta cita manualmente? El cliente ya no tendrá que confirmar por WhatsApp.</p>
        <form onSubmit={confirmManually} className="mt-3 space-y-2.5 md:mt-5 md:space-y-4">
          {manualError && <p role="alert" className="text-sm text-negative">{manualError}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" autoFocus disabled={updatingId !== null} onClick={() => setManualAppointment(null)} className="admin-action">Cancelar</button>
            <button type="submit" disabled={updatingId !== null} className="admin-primary">{updatingId === null ? "Sí, confirmar" : "Confirmando…"}</button>
          </div>
        </form>
      </dialog>}
      {paymentAppointment && <dialog ref={paymentDialog} aria-labelledby="payment-title"
        onCancel={event => { event.preventDefault(); if (!paying) setPaymentAppointment(null); }}
        className="admin-surface admin-modal-dialog responsive-dialog text-foreground backdrop:bg-photo-surface/80">
          <SheetCloseButton onClose={() => setPaymentAppointment(null)} disabled={paying} />
          <h2 id="payment-title" className="pr-10 font-display text-xl text-accent md:pr-0 md:text-3xl">Cobrar cita</h2>
          <p className="mt-2 text-xs [overflow-wrap:anywhere] md:text-base">{paymentAppointment.cliente_nombre} · {paymentAppointment.servicio_nombre}</p>
          <div className="mt-3 border-y border-border/50 py-2 md:mt-5 md:border-border md:py-4"><p className="text-xs uppercase tracking-wider text-muted">Total del servicio</p><p className="mt-1 break-words font-display text-2xl leading-none text-accent md:text-5xl">USD {paymentAppointment.precio_aplicado}</p></div>
          <form onSubmit={pay} className="mt-3 space-y-2.5 md:mt-5 md:space-y-4">
            <label className="block text-sm font-bold">Propina<input required type="number" min="0" max="9999999999.99" step="0.01" inputMode="decimal" value={tip} onChange={(event) => setTip(event.target.value)} className="admin-input mt-1" /></label>
            <fieldset><legend className="mb-2 text-sm font-bold">Método de pago</legend><div className="grid grid-cols-3 gap-2">{([["efectivo", "Efectivo"], ["transferencia", "Pago Móvil"], ["tarjeta", "Tarjeta"]] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={paymentMethod === value} onClick={() => setPaymentMethod(value)} className={paymentMethod === value ? "admin-primary !px-1" : "admin-action !px-1"}>{label}</button>)}</div></fieldset>
            {paymentError && <p role="alert" className="text-negative">{paymentError}</p>}
            <div className="flex flex-wrap gap-3 pt-2"><button type="submit" disabled={paying} className="admin-primary">{paying ? "Procesando…" : "Confirmar Cobro"}</button><button type="button" disabled={paying} onClick={() => setPaymentAppointment(null)} className="admin-action">Cancelar</button></div>
          </form>
      </dialog>}
    </div>
    {documentToPrint}
  </main>;
}
