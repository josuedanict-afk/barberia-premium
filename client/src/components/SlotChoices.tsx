import { useState } from "react";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { Check, Clock, CloudSun, Lock, Sun } from "lucide-react";
import { time12 } from "../lib/bookingDate";

const slotGroups = [
  { id: "morning", label: "Mañana", icon: Sun },
  { id: "afternoon", label: "Tarde", icon: CloudSun },
];
const slotList: Variants = { visible: { transition: { staggerChildren: 0.035 } } };
const slotEntry: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.2, ease: "easeOut" } },
};
const slotPress: Variants = {
  rest: { scale: 1, y: 0 },
  picked: { scale: [1, 1.06, 1], y: 0, transition: { duration: 0.18, ease: "easeInOut" } },
};

export default function SlotChoices({ slots, available, selected, choose, selectOnly = false }: {
  slots: string[]; available: ReadonlySet<string>; selected: string; choose: (s: string) => void; selectOnly?: boolean;
}) {
  const reducedMotion = useReducedMotion();
  const [pending, setPending] = useState("");

  function select(slot: string) {
    if (pending || !available.has(slot)) return;
    if (reducedMotion || selectOnly) choose(slot);
    else setPending(slot);
  }

  return <div className="mx-auto max-w-2xl space-y-3 md:space-y-6">
    {slots.some(slot => !available.has(slot)) && <p className="flex items-center justify-center gap-2 text-xs text-muted md:text-sm">
      <Lock aria-hidden="true" size={16} className="shrink-0" /> Los horarios con candado no están disponibles.
    </p>}
    {slotGroups.map(({ id, label, icon: PeriodIcon }) => {
      const times = slots.filter(slot => (slot < "12:00") === (id === "morning"));
      return <section key={id} aria-labelledby={`slot-${id}`} className="rounded-xl border border-border/50 bg-foreground/[.025] p-2.5 shadow-sm md:rounded-md md:border-border md:p-6 md:shadow-none">
        <h2 id={`slot-${id}`} className="mb-2 flex items-center justify-center gap-1.5 border-b border-border/50 pb-2 font-display text-lg uppercase tracking-widest text-accent md:mb-4 md:gap-2 md:border-border md:pb-3 md:text-2xl">
          <PeriodIcon aria-hidden="true" size={20} strokeWidth={1.5} /> {label}
        </h2>
        {times.length ? <motion.ul className="grid grid-cols-3 gap-1.5 md:flex md:flex-wrap md:justify-center md:gap-4"
          variants={slotList} initial={reducedMotion ? false : "hidden"} animate="visible">
          {times.map(slot => {
            const blocked = !available.has(slot);
            const pressed = !blocked && (pending || selected) === slot;
            const Icon = blocked ? Lock : pressed ? Check : Clock;
            const [hour, period] = time12(slot).split(" ");
            return <motion.li key={slot} variants={reducedMotion ? undefined : slotEntry}
              className="min-w-0 md:w-36">
              <motion.button type="button" disabled={blocked} aria-pressed={blocked ? undefined : pressed}
                aria-disabled={!blocked && pending !== "" ? true : undefined}
                onClick={() => select(slot)} variants={slotPress} initial={false}
                animate={pending === slot ? "picked" : "rest"}
                whileHover={!reducedMotion && !blocked && !pending ? { y: -2, scale: 1.02, transition: { duration: 0.15 } } : undefined}
                onAnimationComplete={animation => { if (animation === "picked" && pending === slot) choose(slot); }}
                className="flex h-11 min-w-11 w-full items-center justify-center gap-0.5 whitespace-nowrap rounded-xl border border-border/60 bg-card px-0.5 text-sm font-bold tabular-nums text-foreground enabled:hover:border-gold enabled:hover:bg-gold enabled:hover:text-carbon focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:border-border disabled:bg-foreground/10 disabled:text-muted aria-pressed:border-gold aria-pressed:bg-gold aria-pressed:text-carbon md:h-12 md:gap-2 md:rounded md:border-muted/75 md:px-2">
                <Icon aria-hidden="true" size={16} className="size-3 shrink-0 md:size-4" />
                <span>{hour} <span className="text-[10px] md:text-sm">{period}</span></span>
                {blocked && <span className="sr-only"> · Horario no disponible</span>}
              </motion.button>
            </motion.li>;
          })}
        </motion.ul> : <p className="text-center text-sm text-muted">Sin horarios disponibles.</p>}
      </section>;
    })}
  </div>;
}
