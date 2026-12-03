import { useEffect, useState } from "react";

type Client = { nombre: string; email: string | null; rol: string };

export default function ClientPortal() {
  const [client, setClient] = useState<Client | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const token = localStorage.getItem("client_token");
    if (!token) { setLoading(false); return; }
    const controller = new AbortController();
    fetch("/api/auth/me", { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
      .then(async (response) => {
        const result: { user?: Client } = await response.json();
        if (response.ok && result.user && ["admin", "recepcion", "profesional"].includes(result.user.rol)) {
          localStorage.removeItem("client_token");
          sessionStorage.setItem("staff_token", token);
          sessionStorage.setItem("staff_login_notice", "Esta cuenta usa el Panel de Administración.");
          window.location.assign("/admin");
          return;
        }
        if (!response.ok || result.user?.rol !== "cliente") {
          localStorage.removeItem("client_token");
          throw new Error("Tu sesión terminó. Inicia sesión nuevamente.");
        }
        setClient(result.user);
      })
      .catch((reason: unknown) => {
        if (reason instanceof Error && reason.name === "AbortError") return;
        setError(reason instanceof Error ? reason.message : "No pudimos cargar tu cuenta.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  return <main className="min-h-screen bg-carbon px-4 py-10 font-sans text-cream sm:px-6">
    <div className="mx-auto max-w-4xl"><header className="flex items-center justify-between gap-4 border-b border-gold/30 pb-6"><a href="/" className="font-display text-2xl tracking-widest text-gold sm:text-3xl">BARBERÍA PREMIUM</a><a href="/" className="text-sm text-gold hover:text-cream">Volver al inicio</a></header>
      <section className="mt-12 border-t-2 border-gold bg-[#2A2A2A] p-7 sm:p-10" aria-labelledby="account-title"><p className="text-xs font-bold uppercase tracking-[0.3em] text-gold">Área de cliente</p><h1 id="account-title" className="mt-3 font-display text-5xl text-cream sm:text-6xl">MI CUENTA</h1>
        {loading ? <p role="status" className="mt-8 text-cream/70">Cargando tu cuenta…</p> : client ? <><p className="mt-8 text-xl">Hola, {client.nombre}.</p>{client.email && <p className="mt-2 text-cream/70">{client.email}</p>}<button type="button" onClick={() => { localStorage.removeItem("client_token"); window.location.assign("/"); }} className="mt-9 rounded-[4px] border border-gold px-5 py-3 text-sm font-bold text-gold hover:bg-gold hover:text-carbon">Cerrar sesión</button></> : <><p role="alert" className="mt-8 text-cream/80">{error || "Inicia sesión desde la página principal para ver tu cuenta."}</p><a href="/" className="mt-6 inline-block rounded-[4px] border border-gold px-5 py-3 text-sm font-bold text-gold hover:bg-gold hover:text-carbon">Ir al inicio</a></>}
      </section>
    </div>
  </main>;
}
