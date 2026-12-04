import { useEffect, useState, type FormEvent } from "react";

type Context = { zona_horaria: string; rol: string; professionals: { id: number; nombre: string }[] };
type Block = { id: number; profesional_nombre: string | null; inicio_en: string; fin_en: string; motivo: string };
type Cash = { methods: { metodo: string; cantidad: number; monto: string; propinas: string }[]; total_cobrado: string; efectivo_esperado: string; closure: { efectivo_contado: string; diferencia: string; cerrado_en: string } | null };

export default function AdminOperations({ token }: { token: string }) {
  const [context, setContext] = useState<Context | null>(null);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [cash, setCash] = useState<Cash | null>(null);
  const [date, setDate] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [professional, setProfessional] = useState("");
  const [reason, setReason] = useState("");
  const [counted, setCounted] = useState("");
  const [observation, setObservation] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const headers = { Authorization: `Bearer ${token}` };

  async function readJson<T>(url: string, options?: RequestInit): Promise<T> {
    const response = await fetch(url, { ...options, headers: { ...headers, "Content-Type": "application/json", ...options?.headers } });
    const data = await response.json() as T & { error?: string };
    if (!response.ok) throw new Error(data.error ?? "No se pudo completar la operación.");
    return data;
  }

  async function reloadBlocks() {
    const result = await readJson<{ blocks: Block[] }>("/api/admin/blocks");
    setBlocks(result.blocks);
  }

  async function reloadCash(day: string) {
    const result = await readJson<Cash>(`/api/admin/cash/${day}`);
    setCash(result);
  }

  useEffect(() => {
    let active = true;
    readJson<Context>("/api/admin/operations/context").then((data) => {
      if (!active) return;
      setContext(data);
      const parts = new Intl.DateTimeFormat("en-CA", { timeZone: data.zona_horaria, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
      const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
      setDate(`${part("year")}-${part("month")}-${part("day")}`);
    }).catch((error: unknown) => { if (active) setMessage(error instanceof Error ? error.message : "Error de conexión."); });
    void reloadBlocks().catch((error: unknown) => { if (active) setMessage(error instanceof Error ? error.message : "Error de conexión."); });
    return () => { active = false; };
  }, [token]);

  useEffect(() => { if (date && context?.rol !== "profesional") void reloadCash(date).catch((error: unknown) => setMessage(error instanceof Error ? error.message : "Error de conexión.")); }, [date, context?.rol]);

  function localToIso(value: string) {
    if (!context || !value) throw new Error("Fecha inválida.");
    const reference = new Date(`${value.slice(0, 10)}T12:00:00Z`);
    const offset = new Intl.DateTimeFormat("en-US", { timeZone: context.zona_horaria, timeZoneName: "longOffset" }).formatToParts(reference).find((item) => item.type === "timeZoneName")?.value.replace("GMT", "") || "Z";
    return new Date(`${value}:00${offset}`).toISOString();
  }

  async function createBlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      await readJson("/api/admin/blocks", { method: "POST", body: JSON.stringify({ profesional_id: professional ? Number(professional) : null, inicio_en: localToIso(start), fin_en: localToIso(end), motivo: reason }) });
      setStart(""); setEnd(""); setReason(""); setMessage("Bloqueo guardado."); await reloadBlocks();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Error de conexión."); } finally { setBusy(false); }
  }

  async function removeBlock(id: number) {
    if (!window.confirm("¿Retirar este bloqueo de agenda?")) return;
    setBusy(true); setMessage("");
    try { await readJson(`/api/admin/blocks/${id}`, { method: "DELETE" }); setMessage("Bloqueo retirado."); await reloadBlocks(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Error de conexión."); } finally { setBusy(false); }
  }

  async function closeCash(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!window.confirm(`¿Confirmar el cierre de caja del ${date}? No se puede modificar después.`)) return;
    setBusy(true); setMessage("");
    try {
      await readJson(`/api/admin/cash/${date}/close`, { method: "POST", body: JSON.stringify({ efectivo_contado: counted, observacion: observation }) });
      setMessage("Caja cerrada correctamente."); await reloadCash(date);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Error de conexión."); } finally { setBusy(false); }
  }

  const input = "login-input w-full rounded-[4px] border border-gold/40 bg-carbon px-3 py-2 text-cream outline-none";
  const button = "rounded-[4px] border border-gold px-4 py-2 font-bold text-gold hover:bg-gold hover:text-carbon focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold disabled:opacity-50";
  return <div className="mt-10 grid gap-6 lg:grid-cols-2">
    <section className="rounded-[6px] border border-gold/20 bg-[#2A2A2A] p-5" aria-labelledby="blocks-title">
      <h2 id="blocks-title" className="font-display text-3xl text-gold">Bloqueos de agenda</h2>
      {context && context.rol !== "profesional" && <form onSubmit={createBlock} className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Inicio<input required type="datetime-local" value={start} onChange={(event) => setStart(event.target.value)} className={input} /></label>
        <label className="text-sm">Fin<input required type="datetime-local" value={end} onChange={(event) => setEnd(event.target.value)} className={input} /></label>
        <label className="text-sm">Profesional<select value={professional} onChange={(event) => setProfessional(event.target.value)} className={input}><option value="">Toda la sucursal</option>{context.professionals.map((item) => <option value={item.id} key={item.id}>{item.nombre}</option>)}</select></label>
        <label className="text-sm">Motivo<input required maxLength={240} value={reason} onChange={(event) => setReason(event.target.value)} className={input} /></label>
        <button disabled={busy} className={button + " sm:col-span-2"}>Crear bloqueo</button>
      </form>}
      <div className="mt-5 space-y-2">{blocks.length === 0 ? <p className="text-sm text-stone-300">No hay bloqueos próximos.</p> : blocks.map((block) => <div key={block.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-gold/20 py-3 text-sm"><div><strong className="text-gold">{block.motivo}</strong><p>{block.profesional_nombre ?? "Toda la sucursal"} · {new Date(block.inicio_en).toLocaleString("es-VE", { timeZone: context?.zona_horaria })} – {new Date(block.fin_en).toLocaleString("es-VE", { timeZone: context?.zona_horaria })}</p></div>{context?.rol !== "profesional" && <button disabled={busy} onClick={() => removeBlock(block.id)} className={button}>Retirar</button>}</div>)}</div>
    </section>
    {context?.rol !== "profesional" && <section className="rounded-[6px] border border-gold/20 bg-[#2A2A2A] p-5" aria-labelledby="cash-title">
      <h2 id="cash-title" className="font-display text-3xl text-gold">Caja diaria</h2>
      <label className="mt-4 block text-sm">Fecha<input type="date" value={date} onChange={(event) => setDate(event.target.value)} className={input} /></label>
      {cash && <><div className="mt-4 space-y-2 text-sm">{cash.methods.length ? cash.methods.map((method) => <div key={method.metodo} className="flex justify-between border-b border-gold/20 py-2"><span className="capitalize">{method.metodo} · {method.cantidad} cobros</span><span>USD {method.monto} · propinas {method.propinas}</span></div>) : <p>No hay cobros para este día.</p>}</div><div className="mt-4 flex justify-between text-gold"><strong>Total cobrado</strong><strong>USD {cash.total_cobrado}</strong></div><p className="mt-1 text-sm">Efectivo esperado: USD {cash.efectivo_esperado}</p>
        {cash.closure ? <p className="mt-4 border-t border-gold/30 pt-3 text-sm">Caja cerrada · Contado USD {cash.closure.efectivo_contado} · Diferencia USD {cash.closure.diferencia}</p> : context?.rol === "admin" && <form onSubmit={closeCash} className="mt-5 space-y-3 border-t border-gold/30 pt-4"><label className="block text-sm">Efectivo contado<input required inputMode="decimal" pattern="[0-9]+([.][0-9]{1,2})?" value={counted} onChange={(event) => setCounted(event.target.value)} className={input} /></label><label className="block text-sm">Observación<input maxLength={1000} value={observation} onChange={(event) => setObservation(event.target.value)} className={input} /></label><button disabled={busy} className={button}>Cerrar caja</button></form>}
      </>}
    </section>}
    {message && <p role="status" className="lg:col-span-2 text-sm text-gold">{message}</p>}
  </div>;
}
