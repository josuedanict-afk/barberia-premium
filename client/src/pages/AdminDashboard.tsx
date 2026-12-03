import { useEffect, useState, type FormEvent } from "react";

type Appointment = {
  id: number;
  cliente_nombre: string;
  cliente_telefono: string | null;
  servicio_nombre: string;
  profesional_nombre: string;
  inicio_en: string;
  fin_en: string;
  estado: string;
  zona_horaria: string;
};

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
  en_atencion: { label: "Completar", state: "completada" },
};

export default function AdminDashboard() {
  const [token, setToken] = useState(() => sessionStorage.getItem("staff_token") ?? "");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    setLoading(true);
    fetch("/api/admin/appointments/today", { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(response.status === 401 ? "La sesión venció. Ingresa de nuevo." : "No se pudieron cargar las citas.");
        return response.json() as Promise<{ appointments: Appointment[] }>;
      })
      .then((data) => { setAppointments(data.appointments); setError(""); })
      .catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Error de conexión."); })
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
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Error de conexión."); }
    finally { setUpdatingId(null); }
  }

  return <main className="min-h-screen bg-carbon px-4 py-8 font-sans text-cream sm:px-8">
    <div className="mx-auto max-w-6xl">
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-gold/30 pb-4">
        <div><p className="text-xs font-bold uppercase tracking-[0.3em] text-gold">Barbería Premium · Staff</p><h1 className="mt-2 font-display text-5xl text-cream">Citas de hoy</h1></div>
        <a className="text-sm text-gold underline-offset-4 hover:underline" href="/">Volver al inicio</a>
      </header>
      {!token ? <form onSubmit={login} className="max-w-md space-y-4 rounded-[6px] border border-gold/30 bg-[#2A2A2A] p-6">
        <h2 className="font-display text-3xl">Acceso de staff</h2>
        <label className="block text-sm">Correo<input required type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 w-full rounded-[4px] border border-stone-600 bg-carbon p-3 text-cream" /></label>
        <label className="block text-sm">Contraseña<input required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 w-full rounded-[4px] border border-stone-600 bg-carbon p-3 text-cream" /></label>
        <button className="rounded-[4px] bg-gold px-5 py-3 font-bold text-carbon hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">Ingresar</button>
      </form> : <>
        <div className="mb-4 flex items-center justify-between"><p className="text-sm text-stone-300">{appointments.length} citas</p><button className="text-sm text-gold hover:underline" onClick={() => { sessionStorage.removeItem("staff_token"); setToken(""); setAppointments([]); }}>Cerrar sesión</button></div>
        {loading ? <p role="status" className="rounded-[4px] bg-[#2A2A2A] p-6">Cargando citas…</p> : appointments.length === 0 && !error ? <p className="rounded-[4px] bg-[#2A2A2A] p-6">No hay citas para hoy.</p> : <div className="overflow-x-auto rounded-[6px] border border-gold/20 bg-[#2A2A2A]"><table className="w-full min-w-[720px] text-left text-sm"><thead className="border-b border-gold/30 text-xs uppercase tracking-widest text-gold"><tr>{["Hora", "Cliente", "Servicio", "Profesional", "Estado", "Acción"].map((label) => <th key={label} className="px-4 py-3">{label}</th>)}</tr></thead><tbody>{appointments.map((item) => <tr key={item.id} className="border-b border-stone-700 last:border-0"><td className="whitespace-nowrap px-4 py-3 font-bold">{hour(item.inicio_en, item.zona_horaria)}–{hour(item.fin_en, item.zona_horaria)}</td><td className="px-4 py-3">{item.cliente_nombre}<span className="block text-xs text-stone-300">{item.cliente_telefono}</span></td><td className="px-4 py-3">{item.servicio_nombre}</td><td className="px-4 py-3">{item.profesional_nombre}</td><td className="px-4 py-3"><span className={`inline-block rounded-[4px] border px-2 py-1 text-xs font-bold uppercase ${badge[item.estado] ?? "border-stone-500 text-stone-300"}`}>{item.estado.replace("_", " ")}</span></td><td className="px-4 py-3">{nextAction[item.estado] ? <button type="button" disabled={updatingId !== null} onClick={() => updateStatus(item)} className="whitespace-nowrap rounded-[4px] border border-gold px-3 py-2 text-gold hover:bg-gold hover:text-carbon focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:cursor-wait disabled:opacity-60">{updatingId === item.id ? <span role="status" className="inline-flex items-center gap-2"><span aria-hidden="true" className="h-3 w-3 motion-safe:animate-spin rounded-full border-2 border-gold border-t-transparent" />Guardando…</span> : nextAction[item.estado].label}</button> : <span className="text-stone-400">—</span>}</td></tr>)}</tbody></table></div>}
      </>}
      {error && <p role="alert" className="mt-4 rounded-[4px] border border-[#C1292E] p-4 text-[#e27175]">{error}</p>}
    </div>
  </main>;
}
