import { useEffect, useRef, useState } from "react";

type QueueItem = {
  nombre_privado: string;
  servicio: string;
  profesional: string;
  estado: "confirmada" | "en_atencion";
  hora_inicio: string;
};

function itemKey(item: QueueItem) {
  return `${item.nombre_privado}|${item.servicio}|${item.profesional}|${item.hora_inicio}`;
}

export default function TVMode() {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [newlyAttending, setNewlyAttending] = useState<string[]>([]);
  const previous = useRef<Map<string, QueueItem["estado"]>>(new Map());

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let pending = false;
    let pulseTimer: ReturnType<typeof setTimeout> | undefined;

    async function refresh() {
      if (pending) return;
      pending = true;
      try {
        const response = await fetch("/api/public/queue/today", { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("No se pudo cargar la sala");
        const items = await response.json() as QueueItem[];
        if (!active) return;
        const changed = items.filter((item) => item.estado === "en_atencion" && previous.current.get(itemKey(item)) === "confirmada").map(itemKey);
        previous.current = new Map(items.map((item) => [itemKey(item), item.estado]));
        setQueue(items);
        setError(false);
        if (changed.length) {
          setNewlyAttending(changed);
          if (pulseTimer) clearTimeout(pulseTimer);
          pulseTimer = setTimeout(() => setNewlyAttending([]), 900);
        }
      } catch {
        if (active) setError(true);
      } finally {
        pending = false;
        if (active) setLoading(false);
      }
    }

    void refresh();
    const interval = setInterval(() => { void refresh(); }, 30_000);
    return () => { active = false; controller.abort(); clearInterval(interval); if (pulseTimer) clearTimeout(pulseTimer); };
  }, []);

  return <main className="min-h-screen bg-carbon px-[4vw] py-[4vh] font-sans text-cream" aria-labelledby="tv-title">
    <div className="mx-auto max-w-[1800px]">
      <header className="mb-[5vh] border-b-2 border-gold pb-[3vh]">
        <p className="text-[clamp(1rem,1.8vw,2rem)] font-bold uppercase tracking-[0.25em] text-gold">Barbería Premium</p>
        <h1 id="tv-title" className="mt-2 font-display text-[clamp(4rem,8vw,10rem)] leading-none tracking-wide">Turnos de hoy</h1>
      </header>
      {loading ? <p className="font-display text-[clamp(2.5rem,4vw,5rem)] text-gold">Cargando turnos…</p>
        : queue.length === 0 ? <p className="font-display text-[clamp(2.5rem,4vw,5rem)] text-cream">No hay turnos en espera o atención.</p>
          : <ul className="space-y-[2vh]">{queue.map((item, index) => <li key={`${itemKey(item)}|${index}`} className={`tv-queue-row grid gap-2 border-l-[6px] bg-[#2A2A2A] px-[2vw] py-[2vh] sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto] sm:items-center sm:gap-[2vw] ${item.estado === "en_atencion" ? "border-gold" : "border-cream/60"} ${newlyAttending.includes(itemKey(item)) ? "tv-queue-pulse" : ""}`}>
            <p className="font-display text-[clamp(2.4rem,4.5vw,6rem)] leading-none text-gold">{item.nombre_privado}</p>
            <p className="font-display text-[clamp(1.9rem,3.3vw,4.5rem)] leading-none">{item.servicio}</p>
            <p className="text-[clamp(1.25rem,2vw,2.7rem)] font-bold">{item.profesional}</p>
            <div className="sm:text-right"><p className={`text-[clamp(1.1rem,1.8vw,2.4rem)] font-black uppercase tracking-wide ${item.estado === "en_atencion" ? "text-gold" : "text-cream"}`}>{item.estado === "en_atencion" ? "En atención" : "Confirmada"}</p><p className="text-[clamp(1.1rem,1.7vw,2.2rem)] text-cream">{item.hora_inicio}</p></div>
          </li>)}</ul>}
      {error && <p role="status" className="mt-6 text-[clamp(1.2rem,2vw,2.5rem)] text-gold">Sin conexión. Los turnos se actualizarán automáticamente.</p>}
    </div>
  </main>;
}
