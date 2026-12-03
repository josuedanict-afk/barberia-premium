import { useEffect, useRef, useState } from "react";
import gsap from "gsap";

type Client = { nombre: string; email: string | null; rol: string };
type Appointment = { id: number; inicio_en: string; estado: string; servicio: string; profesional: string; zona_horaria: string };
type Toast = { kind: "success" | "error"; message: string };

const badges: Record<string, string> = {
  pendiente: "border-gold bg-gold/10 text-gold",
  confirmada: "border-cream bg-cream/10 text-cream",
  en_atencion: "border-whiskey bg-whiskey/40 text-cream",
  completada: "border-stone-400 bg-stone-400/10 text-stone-300",
  cancelada: "border-[#C1292E] text-[#F07A7D]",
  no_asistio: "border-stone-500 text-stone-300",
};

function dateLabel(value: string, zone: string) {
  return new Intl.DateTimeFormat("es-VE", { timeZone: zone, weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

export default function ClientPortal() {
  const [client, setClient] = useState<Client | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const cardsRef = useRef<HTMLDivElement>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function showToast(kind: Toast["kind"], message: string) {
    setToast({ kind, message });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  useEffect(() => {
    const notice = sessionStorage.getItem("client_welcome_notice");
    if (notice) {
      sessionStorage.removeItem("client_welcome_notice");
      showToast("success", notice);
    }
  }, []);

  useEffect(() => {
    const token = localStorage.getItem("client_token");
    if (!token) { setLoading(false); return; }
    const controller = new AbortController();
    const headers = { Authorization: `Bearer ${token}` };
    async function load() {
      try {
        const profileResponse = await fetch("/api/auth/me", { headers, signal: controller.signal });
        const profile: { user?: Client } = await profileResponse.json();
        if (profileResponse.ok && profile.user && ["admin", "recepcion", "profesional"].includes(profile.user.rol)) {
          localStorage.removeItem("client_token");
          sessionStorage.setItem("staff_token", token!);
          sessionStorage.setItem("staff_login_notice", "Esta cuenta usa el Panel de Administración.");
          window.location.assign("/admin");
          return;
        }
        if (!profileResponse.ok || profile.user?.rol !== "cliente") {
          localStorage.removeItem("client_token");
          throw new Error("Tu sesión terminó. Inicia sesión nuevamente.");
        }
        setClient(profile.user);
        const response = await fetch("/api/me/appointments", { headers, signal: controller.signal });
        const data: { appointments?: Appointment[]; error?: string } = await response.json();
        if (!response.ok || !Array.isArray(data.appointments)) throw new Error(data.error || "No pudimos cargar tus citas.");
        setAppointments(data.appointments);
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "No pudimos cargar tu cuenta.");
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (loading || !appointments.length || !cardsRef.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const context = gsap.context(() => {
      gsap.fromTo("[data-appointment-card]", { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.45, stagger: 0.09, ease: "power2.out", clearProps: "all" });
    }, cardsRef);
    return () => context.revert();
  }, [loading, appointments.length]);

  async function cancelAppointment() {
    const target = cancelTarget;
    const token = localStorage.getItem("client_token");
    if (!target || !token || cancelling) return;
    setCancelling(true);
    try {
      const response = await fetch(`/api/me/appointments/${target.id}/cancel`, { method: "PATCH", headers: { Authorization: `Bearer ${token}` } });
      const result: { appointment?: { id: number; estado: string }; error?: string } = await response.json();
      if (!response.ok || !result.appointment) throw new Error(result.error || "No pudimos cancelar la cita.");
      setAppointments((items) => items.map((item) => item.id === target.id ? { ...item, estado: result.appointment!.estado } : item));
      setCancelTarget(null);
      showToast("success", "Tu cita se canceló correctamente.");
    } catch (reason) { showToast("error", reason instanceof Error ? reason.message : "No pudimos cancelar la cita."); }
    finally { setCancelling(false); }
  }

  return <main className="min-h-screen bg-carbon px-4 py-8 font-sans text-cream sm:px-6">
    {toast && <div role={toast.kind === "error" ? "alert" : "status"} className={`vip-toast fixed right-4 top-4 z-[70] max-w-sm rounded-[4px] border bg-[#2A2A2A] px-5 py-4 text-sm shadow-xl sm:right-8 ${toast.kind === "success" ? "border-emerald-500 text-emerald-200" : "border-[#C1292E] text-cream"}`}>{toast.message}</div>}
    <div className="mx-auto max-w-6xl">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-gold/30 pb-6"><a href="/" className="font-display text-2xl tracking-widest text-gold sm:text-3xl">BARBERÍA PREMIUM</a><div className="flex items-center gap-5"><a href="/" className="text-sm text-gold hover:text-cream">Volver al inicio</a>{client && <button type="button" onClick={() => { localStorage.removeItem("client_token"); window.location.assign("/"); }} className="text-sm text-cream/70 hover:text-gold">Cerrar sesión</button>}</div></header>
      <div className="py-10 sm:py-14"><p className="text-xs font-bold uppercase tracking-[0.3em] text-gold">Tu espacio privado</p><h1 className="mt-3 font-display text-6xl leading-none sm:text-7xl">BIENVENIDO{client ? `, ${client.nombre.split(" ")[0]?.toUpperCase()}` : ""}</h1><p className="mt-4 max-w-2xl text-cream/65">Cada visita cuenta. Aquí puedes consultar tus citas y tu pasaporte de estilo.</p></div>
      {loading ? <p role="status" className="border-t border-gold/30 py-8 text-cream/70">Cargando tu experiencia…</p> : !client ? <div className="border-t border-gold/30 py-8"><p role="alert" className="text-cream/80">{error || "Inicia sesión desde la página principal para ver tu cuenta."}</p><a href="/" className="mt-6 inline-block rounded-[4px] border border-gold px-5 py-3 font-bold text-gold hover:bg-gold hover:text-carbon">Ir al inicio</a></div> : <>
        {error && <p role="alert" className="mb-6 border-l-2 border-[#C1292E] pl-4 text-cream">{error}</p>}
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.6fr)_minmax(300px,1fr)] lg:items-start">
          <section aria-labelledby="appointments-title"><div className="mb-6 flex items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.25em] text-gold">Tu agenda</p><h2 id="appointments-title" className="mt-2 font-display text-5xl">MIS CITAS</h2></div><span className="text-sm text-cream/55">{appointments.length} en total</span></div>
            {appointments.length === 0 ? <div className="border-t-2 border-gold bg-[#2A2A2A] p-7"><p className="font-display text-3xl">TU PRÓXIMA EXPERIENCIA TE ESPERA</p><p className="mt-3 text-cream/65">Aún no tienes citas en tu cuenta.</p><a href="/" className="mt-6 inline-block border-b border-gold pb-1 text-sm font-bold text-gold">Explorar servicios</a></div> : <div ref={cardsRef} className="space-y-4">{appointments.map((item) => {
              const canCancel = ["pendiente", "confirmada"].includes(item.estado) && new Date(item.inicio_en).getTime() > Date.now() + 2 * 60 * 60 * 1000;
              return <article key={item.id} data-appointment-card className="rounded-[4px] border border-gold/20 border-l-[3px] border-l-gold bg-[#2A2A2A] p-5 shadow-lg shadow-black/10 sm:p-7"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-gold">Reserva #{item.id}</p><h3 className="mt-2 font-display text-3xl leading-none sm:text-4xl">{item.servicio}</h3></div><span className={`rounded-[4px] border px-2.5 py-1 text-xs font-bold uppercase tracking-wider ${badges[item.estado] ?? "border-stone-500 text-stone-300"}`}>{item.estado.replace("_", " ")}</span></div><div className="mt-6 grid gap-4 border-t border-cream/10 pt-5 sm:grid-cols-2"><div><p className="text-xs uppercase tracking-widest text-cream/50">Profesional</p><p className="mt-1 text-cream">{item.profesional}</p></div><div><p className="text-xs uppercase tracking-widest text-cream/50">Fecha y hora</p><p className="mt-1 capitalize text-cream">{dateLabel(item.inicio_en, item.zona_horaria)}</p></div></div>{canCancel && <button type="button" onClick={() => setCancelTarget(item)} className="mt-6 rounded-[4px] border border-[#C1292E]/60 px-4 py-2 text-xs font-bold uppercase tracking-wider text-cream/75 hover:border-[#C1292E] hover:text-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C1292E]">Cancelar cita</button>}</article>;
            })}</div>}
          </section>
          <section aria-labelledby="passport-title" className="relative overflow-hidden rounded-[6px] border border-gold/70 bg-[#211D1A] p-7 shadow-[0_20px_60px_rgba(0,0,0,0.3)] sm:p-9" style={{ backgroundImage: "radial-gradient(circle at 90% 10%, rgba(201,169,110,.12), transparent 45%), repeating-linear-gradient(135deg, transparent 0 18px, rgba(201,169,110,.025) 18px 19px)" }}><div className="absolute inset-3 rounded-[4px] border border-gold/20" aria-hidden="true" /><div className="relative"><p className="text-xs font-bold uppercase tracking-[0.25em] text-gold">Barbería Premium · VIP</p><h2 id="passport-title" className="mt-5 font-display text-5xl leading-none text-cream">PASAPORTE<br /><span className="text-gold">DE ESTILO</span></h2><p className="mt-8 border-b border-gold/35 pb-5 font-display text-4xl uppercase tracking-wide">{client.nombre}</p><dl className="space-y-5 pt-6"><div><dt className="text-xs font-bold uppercase tracking-widest text-gold">Corte Preferido</dt><dd className="mt-2 text-cream/65">Por definir en tu próxima visita</dd></div><div><dt className="text-xs font-bold uppercase tracking-widest text-gold">Productos Favoritos</dt><dd className="mt-2 text-cream/65">Aún no registrados</dd></div><div><dt className="text-xs font-bold uppercase tracking-widest text-gold">Notas del Barbero</dt><dd className="mt-2 text-cream/65">Tu profesional añadirá recomendaciones aquí.</dd></div></dl><p className="mt-8 text-xs uppercase tracking-wider text-cream/40">Vista de muestra · datos por completar</p></div></section>
        </div>
      </>}
    </div>
    {cancelTarget && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-carbon/85 p-4 backdrop-blur-sm"><section role="dialog" aria-modal="true" aria-labelledby="cancel-title" className="w-full max-w-md rounded-[6px] border border-gold/40 bg-[#2A2A2A] p-7 shadow-2xl"><p className="text-xs font-bold uppercase tracking-[0.25em] text-gold">Confirmación</p><h2 id="cancel-title" className="mt-3 font-display text-4xl">CANCELAR CITA</h2><p className="mt-4 leading-relaxed text-cream/75">¿Quieres cancelar tu cita de {cancelTarget.servicio}? Esta acción no se puede deshacer.</p><div className="mt-7 flex flex-wrap justify-end gap-3"><button type="button" disabled={cancelling} onClick={() => setCancelTarget(null)} className="rounded-[4px] border border-gold/50 px-4 py-2 text-gold hover:border-gold">Volver</button><button type="button" disabled={cancelling} onClick={() => void cancelAppointment()} className="rounded-[4px] bg-[#C1292E] px-4 py-2 font-bold text-cream disabled:opacity-60">{cancelling ? "Cancelando…" : "Sí, cancelar"}</button></div></section></div>}
  </main>;
}
