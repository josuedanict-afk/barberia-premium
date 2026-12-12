import { X } from "lucide-react";

export default function SheetCloseButton({ onClose, disabled }: { onClose: () => void; disabled: boolean }) {
  return <button type="button" aria-label="Cerrar diálogo" onClick={onClose} disabled={disabled}
    className="sheet-close absolute right-2 top-1 grid size-11 place-items-center rounded-xl text-current hover:bg-accent-gold/10 focus-visible:outline-accent disabled:opacity-50 md:hidden">
    <X aria-hidden="true" size={19} strokeWidth={1.5} />
  </button>;
}
