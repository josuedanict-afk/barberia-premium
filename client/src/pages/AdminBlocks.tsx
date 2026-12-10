import { useEffect, useState, type FormEvent } from "react";
import { CalendarRange, ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { adminJson, branchDateTime, branchDay, type Notify, type OperationsContext } from "../lib/admin";
import { calendarMonth } from "../lib/bookingDate";

type Block = { id: string | number; profesional_nombre: string | null; inicio_en: string; fin_en: string; motivo: string };
type DateRange = { start: string; end: string };
const shortDate = new Intl.DateTimeFormat("es-VE", { dateStyle: "medium", timeZone: "UTC" });

function dayLabel(value: string) {
  return shortDate.format(new Date(`${value}T12:00:00Z`));
}

function RangeCalendar({ today, range, onChange }: { today: string; range: DateRange; onChange: (range: DateRange) => void }) {
  const [month, setMonth] = useState(range.start.slice(0, 7));
  const [editing, setEditing] = useState<keyof DateRange>("start");
  const calendar = calendarMonth(month);

  function choose(day: string) {
    if (editing === "start") {
      onChange({ start: day, end: day > range.end ? day : range.end });
      setEditing("end");
    } else {
      onChange({ ...range, end: day });
      setEditing("start");
    }
  }

  return <fieldset className="min-w-0">
    <legend className="mb-3 text-sm font-bold">Fechas del bloqueo</legend>
    <div className="mb-3 grid grid-cols-2 gap-2">
      {([["start", "Inicio"], ["end", "Fin"]] as const).map(([key, label]) =>
        <button type="button" key={key} aria-pressed={editing === key} onClick={() => { setEditing(key); setMonth(range[key].slice(0, 7)); }}
          className="rounded border border-admin-border px-2 py-2 text-left text-xs aria-pressed:border-admin-accent aria-pressed:bg-gold/15 focus-visible:outline-admin-accent">
          <span className="block text-admin-muted">{label}</span><strong className="mt-1 block text-sm">{dayLabel(range[key])}</strong>
        </button>)}
    </div>
    <div className="rounded border border-admin-border bg-admin-bg p-2 sm:p-3">
      <div className="mb-2 flex items-center justify-between gap-1">
        <button type="button" aria-label="Mes anterior" disabled={month <= today.slice(0, 7)} onClick={() => setMonth(calendar.previous)}
          className="admin-action aspect-square !p-2"><ChevronLeft aria-hidden="true" size={17} /></button>
        <p aria-live="polite" className="text-center text-sm font-bold capitalize">{calendar.label}</p>
        <button type="button" aria-label="Mes siguiente" onClick={() => setMonth(calendar.next)}
          className="admin-action aspect-square !p-2"><ChevronRight aria-hidden="true" size={17} /></button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"].map(day => <span key={day} className="py-1 text-xs text-admin-muted">{day}</span>)}
        {calendar.days.map((day, index) =>
          <button type="button" key={day} aria-label={dayLabel(day)} aria-current={day === today ? "date" : undefined}
            aria-pressed={day === range[editing]} disabled={day < today || (editing === "end" && day < range.start)}
            onClick={() => choose(day)} style={index === 0 ? { gridColumnStart: calendar.leading + 1 } : undefined}
            className={`h-9 rounded text-sm font-bold focus-visible:outline-admin-accent enabled:hover:bg-gold/30 disabled:opacity-30
              ${day === range.start || day === range.end ? "bg-gold text-carbon" : day > range.start && day < range.end ? "bg-gold/20" : ""}`}>
            {index + 1}
          </button>)}
      </div>
    </div>
  </fieldset>;
}

function localToIso(day: string, time: string, zone: string) {
  const wall = `${day}T${time}`;
  const utc = Date.parse(wall + ":00Z");
  if (!Number.isFinite(utc)) throw new Error("Selecciona una fecha y una hora válidas.");
  const offset = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" });
  const localTime = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  // Se comprueba la hora resultante para detectar saltos del reloj de la sucursal.
  const reference = new Date(utc);
  const parseOffset = (at: Date) => offset.formatToParts(at).find(item => item.type === "timeZoneName")?.value.slice(3) || "Z";
  const first = new Date(wall + ":00" + parseOffset(reference));
  const result = new Date(wall + ":00" + parseOffset(first));
  if (branchDay(zone, result) !== day || localTime.format(result) !== time) throw new Error("La hora seleccionada no existe en la zona horaria de la sucursal.");
  return result.toISOString();
}

export default function AdminBlocks({ token, canEdit, notify }: { token: string; canEdit: boolean; notify: Notify }) {
  const [context, setContext] = useState<OperationsContext | null>(null);
  const [blocks, setBlocks] = useState<Block[] | null>(null);
  const [range, setRange] = useState<DateRange>({ start: "", end: "" });
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [professional, setProfessional] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    Promise.all([
      adminJson<OperationsContext>(token, "/api/admin/operations/context", options),
      adminJson<{ blocks: Block[] }>(token, "/api/admin/blocks", options),
    ]).then(([data, list]) => {
      if (controller.signal.aborted) return;
      const today = branchDay(data.zona_horaria);
      setContext(data);
      setRange(previous => previous.start ? previous : { start: today, end: today });
      setBlocks(list.blocks);
    }).catch((cause: Error) => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [token, retry]);

  async function createBlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!context || busy || !canEdit) return;
    setBusy(true);
    try {
      const inicio_en = localToIso(range.start, startTime, context.zona_horaria);
      const fin_en = localToIso(range.end, endTime, context.zona_horaria);
      if (fin_en <= inicio_en) throw new Error("El fin debe ser posterior al inicio.");
      await adminJson(token, "/api/admin/blocks", { method: "POST", body: JSON.stringify({ profesional_id: professional ? Number(professional) : null, inicio_en, fin_en, motivo: reason.trim() }) });
      setReason(""); setStartTime(""); setEndTime("");
      setRetry(value => value + 1);
      notify("success", "Bloqueo guardado.");
    } catch (cause) { notify("error", cause instanceof Error ? cause.message : "No se pudo crear el bloqueo."); }
    finally { setBusy(false); }
  }

  async function removeBlock(block: Block) {
    if (busy || !canEdit || !window.confirm(`¿Eliminar el bloqueo «${block.motivo}»?`)) return;
    setBusy(true);
    try {
      await adminJson(token, `/api/admin/blocks/${block.id}`, { method: "DELETE" });
      setBlocks(current => current?.filter(item => item.id !== block.id) ?? null);
      // La API conserva la auditoría del retiro.
      setRetry(value => value + 1);
      notify("success", "Bloqueo eliminado.");
    } catch (cause) { notify("error", cause instanceof Error ? cause.message : "No se pudo eliminar el bloqueo."); }
    finally { setBusy(false); }
  }

  return <section aria-labelledby="blocks-title">
    <h2 id="blocks-title" className="mb-6 font-display text-4xl tracking-wide">Bloqueos de agenda</h2>
    {error && <div role="alert" className="admin-surface mb-4 flex flex-wrap items-center justify-between gap-3 p-4 text-admin-negative">
      <p>{error}</p><button type="button" className="admin-action" onClick={() => { setError(""); setRetry(value => value + 1); }}>Reintentar</button>
    </div>}
    {context && canEdit && <div className="admin-surface mx-auto max-w-4xl p-4 sm:p-6">
      <h3 className="mb-4 flex items-center gap-2 font-display text-2xl tracking-wide"><CalendarRange aria-hidden="true" size={22} className="text-admin-accent" /> Nuevo bloqueo</h3>
      <form onSubmit={createBlock} className="grid items-start gap-6 sm:grid-cols-2">
        <RangeCalendar today={branchDay(context.zona_horaria)} range={range} onChange={setRange} />
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-2">
            <label className="grid min-w-0 gap-2 text-sm font-bold">Hora de inicio<input className="admin-input" type="time" required value={startTime} onChange={event => setStartTime(event.target.value)} /></label>
            <label className="grid min-w-0 gap-2 text-sm font-bold">Hora de fin<input className="admin-input" type="time" required value={endTime} onChange={event => setEndTime(event.target.value)} /></label>
          </div>
          <label className="grid gap-2 text-sm font-bold">Profesional<select className="admin-input" value={professional} onChange={event => setProfessional(event.target.value)}>
            <option value="">Toda la sucursal</option>{context.professionals.map(item => <option value={item.id} key={item.id}>{item.nombre}</option>)}
          </select></label>
          <label className="grid gap-2 text-sm font-bold">Motivo<textarea className="admin-input" rows={2} required maxLength={240} value={reason} onChange={event => setReason(event.target.value)} /></label>
          <button type="submit" disabled={busy || !reason.trim()} className="admin-primary justify-self-start"><Plus aria-hidden="true" size={17} />{busy ? "Procesando…" : "Crear bloqueo"}</button>
        </div>
      </form>
    </div>}
    <div className="admin-surface mx-auto mt-5 max-w-4xl p-4 sm:p-6">
      <h3 className="font-display text-2xl tracking-wide">Bloqueos próximos</h3>
      {!blocks || !context ? !error && <p role="status" className="mt-3 text-sm text-admin-muted">Cargando bloqueos…</p>
        : blocks.length === 0 ? <p className="mt-3 text-sm text-admin-muted">No hay bloqueos próximos.</p>
        : <ul className="mt-2 divide-y divide-admin-border">{blocks.map(block => <li key={block.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="min-w-0 break-words text-sm">
            <p className="font-bold">{block.motivo}</p>
            <p className="mt-1 text-admin-muted">{block.profesional_nombre ?? "Toda la sucursal"} · {branchDateTime(block.inicio_en, context.zona_horaria)} – {branchDateTime(block.fin_en, context.zona_horaria)}</p>
          </div>
          {canEdit && <button type="button" disabled={busy} onClick={() => void removeBlock(block)} className="admin-action !text-admin-negative">
            <Trash2 aria-hidden="true" size={16} /> Eliminar bloqueo
          </button>}
        </li>)}</ul>}
    </div>
  </section>;
}
