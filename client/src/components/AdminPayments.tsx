import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import type { PrintReceipt } from "./AdminReceipt";
import { branchDateTime, paymentMethods } from "../lib/admin";

type Payment = {
  id: number; pagado_en: string; cliente: string | null; servicio: string | null;
  metodo: string; monto: string; propina: string; moneda: string; zona_horaria: string;
};

export default function AdminPayments({ token, branch, printReceipt }: { token: string; branch: string | null; printReceipt: PrintReceipt }) {
  const [payments, setPayments] = useState<Payment[] | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    // Se carga el historial al abrir la vista para incluir los cobros recientes.
    const controller = new AbortController();
    fetch("/api/admin/payments", { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error("No se pudo cargar el historial de cobros.");
        const data = await response.json() as { payments: Payment[] };
        if (!controller.signal.aborted) setPayments(data.payments);
      }).catch(() => {
        if (!controller.signal.aborted) setError("No se pudo cargar el historial de cobros.");
      });
    return () => controller.abort();
  }, [token, retry]);

  return <section aria-labelledby="payments-title">
    <h2 id="payments-title" className="mb-6 font-display text-4xl tracking-wide">Finanzas y cobros</h2>
    {error ? <div className="admin-surface space-y-3 p-5"><p role="alert" className="text-admin-negative">{error}</p>
      <button onClick={() => { setError(""); setRetry(value => value + 1); }} className="admin-action">Reintentar</button></div>
      : payments === null ? <p role="status">Cargando cobros…</p>
      : payments.length === 0 ? <p>No hay cobros registrados en esta sucursal.</p>
      : <div tabIndex={0} role="region" aria-label="Historial de cobros" className="admin-surface overflow-x-auto focus-visible:outline-admin-accent">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-admin-border bg-gold/10 text-xs uppercase tracking-wider text-admin-accent"><tr>
            {["Fecha", "Cliente", "Servicio", "Método", "Monto", "Propina", "Ticket"].map(label => <th scope="col" key={label} className="px-4 py-3">{label}</th>)}
          </tr></thead>
          <tbody>{payments.map(payment => <tr key={payment.id} className="border-b border-admin-border last:border-0 hover:bg-gold/5">
            <td className="whitespace-nowrap px-4 py-3">{branchDateTime(payment.pagado_en, payment.zona_horaria)}</td>
            <td className="px-4 py-3">{payment.cliente ?? "—"}</td>
            <td className="px-4 py-3">{payment.servicio ?? "—"}</td>
            <td className="whitespace-nowrap px-4 py-3">{paymentMethods[payment.metodo] ?? payment.metodo}</td>
            <td className="whitespace-nowrap px-4 py-3 tabular-nums">{payment.moneda} {payment.monto}</td>
            <td className="whitespace-nowrap px-4 py-3 tabular-nums">{payment.moneda} {payment.propina}</td>
            <td className="px-4 py-3"><button type="button" className="admin-action whitespace-nowrap" aria-label={`Imprimir ticket del pago ${payment.id}`} onClick={() => {
              // Cada comprobante usa los importes y la fecha del pago histórico.
              const cents = Math.round(Number(payment.monto) * 100) + Math.round(Number(payment.propina) * 100);
              printReceipt({
                title: "Ticket de venta", reference: `Pago #${payment.id}`, date: branchDateTime(payment.pagado_en, payment.zona_horaria), branch,
                rows: [["Cliente", payment.cliente ?? "Sin cliente asociado"], ["Servicio", payment.servicio ?? "Sin servicio asociado"],
                  ["Método", paymentMethods[payment.metodo] ?? payment.metodo], ["Monto", `${payment.moneda} ${payment.monto}`], ["Propina", `${payment.moneda} ${payment.propina}`]],
                total: `${payment.moneda} ${(cents / 100).toFixed(2)}`,
              });
            }}><Printer aria-hidden="true" size={17} /> Imprimir ticket</button></td>
          </tr>)}</tbody>
        </table>
      </div>}
  </section>;
}
