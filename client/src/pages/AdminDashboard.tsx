import { useEffect, useRef, useState, type FormEvent } from "react";
import AdminOperations from "./AdminOperations";

type Appointment = {
  id: number;
  cliente_nombre: string;
  cliente_telefono: string | null;
  servicio_nombre: string;
  profesional_nombre: string;
  inicio_en: string;
  fin_en: string;
  estado: string;
  precio_aplicado: string;
  zona_horaria: string;
};
type Stats = { total_citas_hoy: number; citas_pendientes: number; ingresos_estimados: string };
type Toast = { kind: "success" | "error"; message: string };

const badge: Record<string, string> = {
  pendiente: "border-gold text-gold",
  confirmada: "border-cream text-cream",
  en_atencion: "border-whiskey bg-whiskey text-cream",
  completada: "border-stone-400 text-stone-300",
  cancelada: "border-[#C1292E] text-[#e27175]",
  no_asistio: "border-stone-500 text-stone-400",
};

function hour(value: string, timeZone: string) {
  return new Intl.DateTimeFormat("es-VE", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone }).format(new Date(value));
}

const nextAction: Record<string, { label: string; state: string }> = {
  pendiente: { label: "Confirmar", state: "confirmada" },
  confirmada: { label: "Check-in", state: "en_atencion" },
};

export default function AdminDashboard() {
  const [token, setToken] = useState(() => sessionStorage.getItem("staff_token") ?? "");
  const [loginNotice, setLoginNotice] = useState(() => sessionStorage.getItem("staff_login_notice") ?? "");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [statsError, setStatsError] = useState("");
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [paymentAppointment, setPaymentAppointment] = useState<Appointment | null>(null);
  const [tip, setTip] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState("efectivo");
  const [paymentError, setPaymentError] = useState("");
  const [paying, setPaying] = useState(false);

  useEffect(() => { sessionStorage.removeItem("staff_login_notice"); }, []);
  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  function showToast(kind: Toast["kind"], message: string) {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ kind, message });
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }

  async function refreshStats(activeToken: string, signal?: AbortSignal) {
    try {
      const response = await fetch("/api/admin/stats/today", { headers: { Authorization: `Bearer ${activeToken}` }, signal });
      if (!response.ok) throw new Error("No se pudieron cargar las estadísticas.");
      setStats(await response.json() as Stats);
      setStatsError("");
    } catch (cause) {
      if (!signal?.aborted) { setStatsError(cause instanceof Error ? cause.message : "Error de conexión."); setStats(null); }
    }
  }

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    setLoading(true);
    void refreshStats(token, controller.signal);
    fetch("/api/admin/appointments/today", { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(response.status === 401 ? "La sesión venció. Ingresa de nuevo." : "No se pudieron cargar las citas.");
        return response.json() as Promise<{ appointments: Appointment[] }>;
      })
      .then((data) => { setAppointments(data.appointments); setError(""); })
      .catch((cause: unknown) => { if (!controller.signal.aborted) { const message = cause instanceof Error ? cause.message : "Error de conexión."; setError(message); showToast("error", message); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [token]);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    try {
      const response = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
      if (!response.ok) throw new Error("Credenciales inválidas.");
      const data = await response.json() as { token: string };
      const profile = await fetch("/api/auth/me", { headers: { Authorization: `Bearer ${data.token}` } });
      const identity = await profile.json() as { user?: { rol: string } };
      if (!profile.ok || !identity.user || !["admin", "recepcion", "profesional"].includes(identity.user.rol)) throw new Error("Esta cuenta no tiene acceso al panel.");
      sessionStorage.setItem("staff_token", data.token);
      setToken(data.token);
      setPassword("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Error de conexión."); }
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
      setAppointments((current) => current.map((appointment) => appointment.id === data.appointment.id ? { ...appointment, estado: data.appointment.estado } : appointment));
      void refreshStats(token);
      showToast("success", action.state === "en_atencion" ? "Check-in registrado." : "Cita confirmada.");
    } catch (cause) { const message = cause instanceof Error ? cause.message : "Error de conexión."; setError(message); showToast("error", message); }
    finally { setUpdatingId(null); }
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
      setAppointments((current) => current.map((item) => item.id === data.appointment!.id ? { ...item, estado: data.appointment!.estado } : item));
      setPaymentAppointment(null);
      setTip("0");
      void refreshStats(token);
      showToast("success", "Cobro registrado correctamente.");
    } catch (cause) { const message = cause instanceof Error ? cause.message : "Error de conexión."; setPaymentError(message); showToast("error", message); }
    finally { setPaying(false); }
  }

  const filteredAppointments = appointments.filter((item) => item.cliente_nombre.toLocaleLowerCase("es").includes(search.trim().toLocaleLowerCase("es")));

  return <main className="min-h-screen bg-carbon px-4 py-8 font-sans text-cream sm:px-8">
    <div className="mx-auto max-w-6xl">
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-gold/30 pb-4">
        <div><p className="text-xs font-bold uppercase tracking-[0.3em] text-gold">Barbería Premium · Staff</p><h1 className="mt-2 font-display text-5xl text-cream">Citas de hoy</h1></div>
        <a className="text-sm text-gold underline-offset-4 hover:underline" href="/">Volver al inicio</a>
      </header>
      {loginNotice && <div role="status" className="mb-5 flex items-center justify-between gap-4 rounded-[4px] border border-gold/40 bg-whiskey/20 px-4 py-3 text-sm text-cream"><span>{loginNotice}</span><button type="button" onClick={() => setLoginNotice("")} aria-label="Cerrar aviso" className="text-xl text-gold hover:text-cream">×</button></div>}
      {!token ? <form onSubmit={login} className="max-w-md space-y-4 rounded-[6px] border border-gold/30 bg-[#2A2A2A] p-6">
        <h2 className="font-display text-3xl">Acceso de staff</h2>
        <label className="block text-sm">Correo<input required type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 w-full rounded-[4px] border border-stone-600 bg-carbon p-3 text-cream" /></label>
        <label className="block text-sm">Contraseña<input required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 w-full rounded-[4px] border border-stone-600 bg-carbon p-3 text-cream" /></label>
        <button className="rounded-[4px] bg-gold px-5 py-3 font-bold text-carbon hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">Ingresar</button>
      </form> : <>
        <div className="mb-6 flex items-center justify-end"><button className="text-sm text-gold hover:underline" onClick={() => { sessionStorage.removeItem("staff_token"); setToken(""); setAppointments([]); setStats(null); }}>Cerrar sesión</button></div>
        <section aria-label="Resumen del día" className="mb-8 grid gap-3 sm:grid-cols-3">
          {([ ["Citas hoy", stats?.total_citas_hoy], ["Pendientes", stats?.citas_pendientes], ["Ingresos estimados", stats ? `USD ${stats.ingresos_estimados}` : undefined] ] as const).map(([label, value], index) =>
            <div key={label} className="admin-stat rounded-[6px] border border-gold/20 bg-[#2A2A2A] px-5 py-4" style={{ animationDelay: `${index * 80}ms` }}><p className="text-xs font-bold uppercase tracking-[0.16em] text-stone-300">{label}</p><p className="mt-2 font-display text-4xl leading-none text-gold" aria-label={`${label}: ${value ?? "cargando"}`}>{value ?? "—"}</p></div>)}
        </section>
        {statsError && <p role="alert" className="mb-5 text-sm text-[#e27175]">{statsError}</p>}
        <section aria-labelledby="agenda-title">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><h2 id="agenda-title" className="font-display text-3xl text-cream">Agenda</h2><p className="text-sm text-stone-300">{filteredAppointments.length} de {appointments.length} citas</p></div><label className="text-sm text-stone-300">Buscar cliente<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nombre del cliente" className="login-input mt-1 block w-full min-w-0 rounded-[4px] border border-gold/30 bg-[#2A2A2A] px-3 py-2 text-cream outline-none placeholder:text-stone-400 sm:w-64" /></label></div>
          {loading ? <p role="status" className="rounded-[4px] bg-[#2A2A2A] p-6">Cargando citas…</p> : appointments.length === 0 && !error ? <p className="rounded-[4px] bg-[#2A2A2A] p-6">No hay citas para hoy.</p> : filteredAppointments.length === 0 ? <p className="rounded-[4px] bg-[#2A2A2A] p-6">No hay clientes que coincidan con la búsqueda.</p> : <div className="overflow-hidden rounded-[6px] border border-gold/20 bg-[#2A2A2A]"><table className="w-full text-left text-sm"><thead className="hidden border-b border-gold/30 text-xs uppercase tracking-widest text-gold md:table-header-group"><tr>{["Hora", "Cliente", "Servicio", "Profesional", "Estado", "Acción"].map((label) => <th key={label} scope="col" className="px-4 py-3">{label}</th>)}</tr></thead><tbody>{filteredAppointments.map((item, index) => <tr key={item.id} className="admin-row block border-b border-l-2 border-l-transparent border-stone-700 p-4 last:border-b-0 hover:border-l-gold hover:bg-gold/5 md:table-row md:p-0" style={{ animationDelay: `${Math.min(index, 10) * 45}ms` }}><td className="block whitespace-nowrap py-1 font-bold md:table-cell md:px-4 md:py-3">{hour(item.inicio_en, item.zona_horaria)}–{hour(item.fin_en, item.zona_horaria)}</td><td className="block py-1 md:table-cell md:px-4 md:py-3">{item.cliente_nombre}<span className="block text-xs text-stone-300">{item.cliente_telefono}</span></td><td className="block py-1 md:table-cell md:px-4 md:py-3"><span className="mr-2 text-stone-400 md:hidden">Servicio:</span>{item.servicio_nombre}</td><td className="block py-1 md:table-cell md:px-4 md:py-3"><span className="mr-2 text-stone-400 md:hidden">Profesional:</span>{item.profesional_nombre}</td><td className="block py-1 md:table-cell md:px-4 md:py-3"><span className={`inline-block rounded-[4px] border px-2 py-1 text-xs font-bold uppercase ${badge[item.estado] ?? "border-stone-500 text-stone-300"}`}>{item.estado.replace("_", " ")}</span></td><td className="block pt-2 md:table-cell md:px-4 md:py-3">{nextAction[item.estado] ? <button type="button" disabled={updatingId !== null} onClick={() => updateStatus(item)} className="whitespace-nowrap rounded-[4px] border border-gold px-3 py-2 text-gold hover:bg-gold hover:text-carbon focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:cursor-wait disabled:opacity-60">{updatingId === item.id ? "Guardando…" : nextAction[item.estado].label}</button> : item.estado === "en_atencion" ? <button type="button" onClick={() => { setPaymentAppointment(item); setTip("0"); setPaymentMethod("efectivo"); setPaymentError(""); }} className="whitespace-nowrap rounded-[4px] border border-gold px-3 py-2 text-gold hover:bg-gold hover:text-carbon focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">Completar y Cobrar</button> : <span className="text-stone-400">{item.estado === "completada" ? "✓" : "—"}</span>}</td></tr>)}</tbody></table></div>}
        </section>
        <AdminOperations token={token} />
      </>}
      {error && <p role="alert" className="mt-4 rounded-[4px] border border-[#C1292E] p-4 text-[#e27175]">{error}</p>}
      {toast && <div role={toast.kind === "error" ? "alert" : "status"} className={`admin-toast fixed right-4 top-4 z-[60] max-w-sm rounded-[4px] border bg-[#2A2A2A] px-5 py-3 shadow-2xl ${toast.kind === "error" ? "border-[#C1292E] text-[#e27175]" : "border-gold text-cream"}`}>{toast.message}</div>}
      {paymentAppointment && <div className="admin-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
        <div role="dialog" aria-modal="true" aria-labelledby="payment-title" className="admin-modal-dialog max-h-[90vh] w-full max-w-md overflow-y-auto rounded-[6px] border border-gold bg-[#2A2A2A] p-5 shadow-[0_20px_80px_rgba(0,0,0,.6)] sm:p-7">
          <h2 id="payment-title" className="font-display text-4xl text-gold">Cobrar cita</h2>
          <p className="mt-2 text-cream">{paymentAppointment.cliente_nombre} · {paymentAppointment.servicio_nombre}</p>
          <div className="mt-5 border-y border-gold/30 py-4"><p className="text-xs uppercase tracking-[0.2em] text-stone-300">Total del servicio</p><p className="mt-1 font-display text-5xl leading-none text-gold">USD {paymentAppointment.precio_aplicado}</p></div>
          <form onSubmit={pay} className="mt-5 space-y-4">
            <label className="block text-sm font-bold">Propina<input required type="number" min="0" max="9999999999.99" step="0.01" inputMode="decimal" value={tip} onChange={(event) => setTip(event.target.value)} className="login-input mt-1 w-full rounded-[4px] border border-stone-500 bg-carbon p-3 text-cream outline-none" /></label>
            <fieldset><legend className="mb-2 text-sm font-bold">Método de pago</legend><div className="grid grid-cols-3 gap-2">{([["efectivo", "Efectivo"], ["transferencia", "Pago Móvil"], ["tarjeta", "Tarjeta"]] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={paymentMethod === value} onClick={() => setPaymentMethod(value)} className={`min-h-12 rounded-[4px] border px-2 py-2 text-xs font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold sm:text-sm ${paymentMethod === value ? "border-gold bg-gold text-carbon" : "border-gold/40 text-cream hover:border-gold"}`}>{label}</button>)}</div></fieldset>
            {paymentError && <p role="alert" className="text-[#e27175]">{paymentError}</p>}
            <div className="flex flex-wrap gap-3 pt-2"><button type="submit" disabled={paying} className="rounded-[4px] bg-gold px-5 py-3 font-bold text-carbon hover:opacity-85 disabled:opacity-60">{paying ? "Procesando…" : "Confirmar Cobro"}</button><button type="button" disabled={paying} onClick={() => setPaymentAppointment(null)} className="rounded-[4px] border border-cream px-5 py-3 text-cream hover:border-gold hover:text-gold disabled:opacity-60">Cancelar</button></div>
          </form>
        </div>
      </div>}
    </div>
  </main>;
}
