import { useEffect, useState, type FormEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Banknote, LockKeyhole, Printer, Scale, Wallet } from "lucide-react";
import type { PrintReceipt } from "../components/AdminReceipt";
import { adminJson, branchDateTime, branchDay, paymentMethods, type Notify, type OperationsContext } from "../lib/admin";

type Closure = { id: number; efectivo_esperado: string; efectivo_contado: string; diferencia: string; total_cobrado: string; cerrado_en: string; observacion: string | null };
type Cash = {
  methods: { metodo: string; cantidad: number; monto: string; propinas: string }[];
  total_cobrado: string; efectivo_esperado: string; closure: Closure | null;
};
const money = new Intl.NumberFormat("es-VE", { style: "currency", currency: "USD", currencyDisplay: "code" });
const amount = (value: string | number) => money.format(Number(value));
const countedPattern = /^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/;

export default function AdminCaja({ token, canClose, branch, notify, printReceipt }: {
  token: string; canClose: boolean; branch: string | null; notify: Notify; printReceipt: PrintReceipt;
}) {
  const [zone, setZone] = useState("");
  const [date, setDate] = useState("");
  const [cash, setCash] = useState<Cash | null>(null);
  const [counted, setCounted] = useState("");
  const [observation, setObservation] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const reduced = useReducedMotion();
  const normalized = counted.trim().replace(",", ".");
  const validCount = countedPattern.test(normalized);
  const expected = cash?.closure?.efectivo_esperado ?? cash?.efectivo_esperado;
  // La diferencia se calcula en centavos. El cierre impreso usa la cifra persistida por la API.
  const difference = cash?.closure ? Number(cash.closure.diferencia)
    : expected !== undefined && validCount ? (Math.round(Number(normalized) * 100) - Math.round(Number(expected) * 100)) / 100 : null;
  const variance = difference === null ? "" : difference < 0 ? "Faltante" : difference > 0 ? "Sobrante" : "Caja cuadrada";
  const differenceColor = difference === null ? "text-admin-text" : difference < 0 ? "text-admin-negative" : "text-admin-positive";

  useEffect(() => {
    if (zone) return;
    const controller = new AbortController();
    adminJson<OperationsContext>(token, "/api/admin/operations/context", { signal: controller.signal })
      .then(context => {
        if (controller.signal.aborted) return;
        setZone(context.zona_horaria);
        setDate(branchDay(context.zona_horaria));
      }).catch((cause: Error) => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [token, zone, retry]);

  useEffect(() => {
    if (!date) return;
    const controller = new AbortController();
    adminJson<Cash>(token, `/api/admin/cash/${date}`, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setCash(result); })
      .catch((cause: Error) => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [token, date, retry]);

  async function close(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canClose || !cash || cash.closure || !validCount || saving) return;
    if (!window.confirm(`¿Confirmar el cierre de caja del ${date}? El cierre queda registrado de forma definitiva.`)) return;
    setSaving(true);
    try {
      const { closure } = await adminJson<{ closure: Closure }>(token, `/api/admin/cash/${date}/close`, {
        method: "POST", body: JSON.stringify({ efectivo_contado: normalized, observacion: observation }),
      });
      setCash(previous => previous && { ...previous, closure });
      notify("success", "Caja cerrada correctamente.");
    } catch (cause) {
      notify("error", cause instanceof Error ? cause.message : "No se pudo cerrar la caja.");
      setRetry(value => value + 1);
    } finally { setSaving(false); }
  }

  function printClosure(closure: Closure) {
    printReceipt({
      title: "Cierre de caja", reference: `Cierre #${closure.id} · Jornada ${date}`,
      date: branchDateTime(closure.cerrado_en, zone), branch,
      rows: [
        ["Efectivo esperado", amount(closure.efectivo_esperado)], ["Efectivo contado", amount(closure.efectivo_contado)],
        ["Diferencia", amount(closure.diferencia)], ...(closure.observacion ? [["Observación", closure.observacion] as const] : []),
      ],
      total: amount(closure.total_cobrado),
    });
  }

  return <section aria-labelledby="cash-title">
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <h2 id="cash-title" className="font-display text-4xl tracking-wide">Caja diaria</h2>
      <label className="grid gap-1 text-sm font-bold">Fecha de caja
        <input className="admin-input" type="date" value={date} disabled={!zone || saving}
          onChange={event => { setCash(null); setError(""); setCounted(""); setObservation(""); setDate(event.target.value); }} />
      </label>
    </header>
    {error ? <div className="admin-surface space-y-3 p-5"><p role="alert" className="text-admin-negative">{error}</p>
      <button type="button" className="admin-action" onClick={() => { setError(""); setRetry(value => value + 1); }}>Reintentar</button>
    </div> : !cash ? <p role="status" className="text-admin-muted">{date || !zone ? "Cargando caja…" : "Selecciona una fecha para consultar la caja."}</p> : <>
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        {([
          ["Ingresos totales", amount(cash.closure?.total_cobrado ?? cash.total_cobrado), Wallet, "text-admin-text", "Incluye propinas"],
          ["Efectivo esperado", amount(expected ?? "0"), Banknote, "text-admin-text", "Cobros en efectivo"],
          ["Diferencia", difference === null ? "—" : amount(difference), Scale, differenceColor, variance],
        ] as const).map(([label, value, Icon, color, hint], index) =>
          <motion.div key={label} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduced ? 0 : 0.22, delay: reduced ? 0 : index * 0.045 }} className="admin-surface min-w-0 p-4 sm:p-5">
            <p className="flex items-center gap-2 text-sm font-bold text-admin-muted"><Icon aria-hidden="true" size={18} className="shrink-0 text-admin-accent" />{label}</p>
            <p aria-live={label === "Diferencia" ? "polite" : undefined} className={`mt-3 break-words font-display text-3xl leading-none tabular-nums xl:text-4xl ${color}`}>{value}</p>
            {hint && <p className={`mt-2 text-xs ${label === "Diferencia" ? color : "text-admin-muted"}`}>{hint}</p>}
          </motion.div>)}
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <section className="admin-surface p-5"><h3 className="font-display text-2xl tracking-wide">Cobros por método</h3>
          {cash.methods.length === 0 ? <p className="mt-4 text-sm text-admin-muted">No hay cobros para esta fecha.</p>
            : <ul className="mt-2 divide-y divide-admin-border">{cash.methods.map(method =>
              <li key={method.metodo} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div><p className="font-bold">{paymentMethods[method.metodo] ?? method.metodo}</p><p className="text-admin-muted">{method.cantidad} {method.cantidad === 1 ? "cobro" : "cobros"}</p></div>
                <div className="text-right tabular-nums"><p>{amount(method.monto)}</p><p className="text-xs text-admin-muted">Propinas {amount(method.propinas)}</p></div>
              </li>)}</ul>}
        </section>
        <section className="admin-surface p-5">
          <h3 className="font-display text-2xl tracking-wide">{cash.closure ? "Cierre registrado" : "Cierre de caja"}</h3>
          {cash.closure ? <>
            <p className="mt-2 text-sm text-admin-muted">{branchDateTime(cash.closure.cerrado_en, zone)} · Contado {amount(cash.closure.efectivo_contado)}</p>
            <button type="button" className="admin-action mt-5" onClick={() => { if (cash.closure) printClosure(cash.closure); }}>
              <Printer aria-hidden="true" size={17} /> Imprimir ticket
            </button>
          </> : canClose ? <form onSubmit={close} className="mt-4 grid gap-4">
            <label className="grid gap-2 text-sm font-bold">Efectivo contado (USD)
              <input className="admin-input text-lg tabular-nums" inputMode="decimal" value={counted} placeholder="0,00" required maxLength={13}
                aria-invalid={Boolean(counted) && !validCount} onChange={event => setCounted(event.target.value)} />
            </label>
            {!!counted && !validCount && <p className="text-sm text-admin-negative">Usa un importe positivo o cero, con hasta dos decimales.</p>}
            <label className="grid gap-2 text-sm font-bold">Observación<textarea className="admin-input" rows={2} maxLength={1000} value={observation} onChange={event => setObservation(event.target.value)} /></label>
            <button type="submit" disabled={!validCount || saving} className="admin-primary justify-self-start"><LockKeyhole aria-hidden="true" size={16} />{saving ? "Cerrando…" : "Cerrar caja"}</button>
          </form> : <p className="mt-3 text-sm text-admin-muted">El cierre lo registra administración.</p>}
        </section>
      </div>
    </>}
  </section>;
}
