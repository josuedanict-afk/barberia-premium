import type { LucideIcon } from "lucide-react";

type Item<Id extends string> = { id: Id; label: string; icon: LucideIcon };

export default function MobilePanelNav<Id extends string>({ items, active, onChange }: {
  items: readonly Item<Id>[];
  active: Id;
  onChange: (id: Id) => void;
}) {
  return <nav aria-label="Navegación móvil del panel" className="mobile-bottom-bar mobile-panel-nav">
    <div className="mx-auto flex h-14 w-full max-w-lg items-center px-1">
      {items.map(({ id, label, icon: Icon }) =>
        <button key={id} type="button" aria-current={active === id ? "page" : undefined}
          className="flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1 text-center text-[10px] font-bold leading-tight text-muted focus-visible:outline-accent aria-[current=page]:bg-accent-gold/15 aria-[current=page]:text-accent"
          onClick={() => { onChange(id); window.scrollTo({ top: 0, behavior: "instant" }); }}>
          <Icon aria-hidden="true" size={17} strokeWidth={1.4} />
          <span>{label}</span>
        </button>)}
    </div>
  </nav>;
}
