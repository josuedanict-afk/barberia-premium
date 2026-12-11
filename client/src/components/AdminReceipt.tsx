import { useEffect, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { Scissors } from "lucide-react";

type Receipt = {
  title: string; reference: string; date: string; branch: string | null;
  rows: ReadonlyArray<readonly [string, string]>; total: string;
};

export type PrintReceipt = (receipt: Receipt) => void;

export function useAdminReceipt() {
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  useEffect(() => {
    const clear = () => setReceipt(null);
    window.addEventListener("afterprint", clear);
    return () => window.removeEventListener("afterprint", clear);
  }, []);

  function printReceipt(value: Receipt) {
    // La hoja de impresión debe encontrar el recibo en el DOM al abrir el diálogo.
    flushSync(() => setReceipt(value));
    window.print();
  }

  const documentToPrint = receipt && createPortal(
    <article className="admin-receipt" aria-label={receipt.title}>
      <header className="text-center">
        <div className="flex items-center justify-center gap-2 font-display text-2xl tracking-wide">
          <Scissors aria-hidden="true" size={22} className="text-accent-whiskey" /> Barbería Premium
        </div>
        {receipt.branch && <p className="text-sm">{receipt.branch}</p>}
        <h2 className="mt-3 text-lg font-bold">{receipt.title}</h2>
        <p className="mt-1 text-xs">{receipt.reference}</p>
        <p className="text-xs">{receipt.date}</p>
      </header>
      <dl className="space-y-2 text-sm">{receipt.rows.map(([label, value]) =>
        <div key={label} className="flex justify-between gap-3"><dt>{label}</dt><dd className="min-w-0 break-words text-right">{value}</dd></div>)}</dl>
      <p className="flex justify-between gap-3 font-bold"><span>Total</span><span>{receipt.total}</span></p>
    </article>, document.body);

  return { printReceipt, documentToPrint };
}
