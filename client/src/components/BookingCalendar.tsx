import { useState } from "react";
import { calendarMonth, caracasToday, dateLabel } from "../lib/bookingDate";

type Props = { value: string; onSelect: (date: string) => void };
const nav = "h-11 w-11 rounded border border-gold/40 text-2xl text-gold enabled:hover:border-gold disabled:opacity-25";

export default function BookingCalendar({ value, onSelect }: Props) {
  const today = caracasToday();
  const [month, setMonth] = useState(() => (value || today).slice(0, 7));
  const calendar = calendarMonth(month);
  return (
    <div className="mx-auto max-w-md rounded-md border border-gold/30 bg-[#23201e] p-3 sm:p-6">
      <div className="mb-5 flex items-center justify-between">
        <button type="button" aria-label="Mes anterior" className={nav} disabled={month <= today.slice(0, 7)} onClick={() => setMonth(calendar.previous)}>‹</button>
        <h2 aria-live="polite" className="font-display text-3xl uppercase text-cream">{calendar.label}</h2>
        <button type="button" aria-label="Mes siguiente" className={nav} onClick={() => setMonth(calendar.next)}>›</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map(day => <span key={day} className="pb-2 text-xs font-bold uppercase text-gold">{day}</span>)}
        {calendar.days.map((day, i) => (
          <button type="button" key={day} disabled={day < today} aria-label={dateLabel(day)} aria-pressed={day === value}
            aria-current={day === today ? "date" : undefined} style={i === 0 ? { gridColumnStart: calendar.leading + 1 } : undefined}
            onClick={() => onSelect(day)} className={`h-11 rounded-sm font-bold enabled:hover:bg-gold enabled:hover:text-black disabled:opacity-30 ${day === value ? "bg-gold text-black" : "bg-carbon text-cream"} ${day === today ? "ring-1 ring-inset ring-gold" : ""}`}>
            {i + 1}
          </button>
        ))}
      </div>
    </div>
  );
}
