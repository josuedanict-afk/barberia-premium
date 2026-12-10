import { useState } from "react";
import { time12 } from "../lib/bookingDate";

export type Service = { id: number; sucursal_id: number; nombre: string; duracion_min: number; precio_base: string };
export type Professional = { id: number; sucursal_id: number; nombre: string; bio: string | null; foto_url: string | null; especialidades: string | null };
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const card = "group rounded-md border border-gold/30 bg-[#282421] text-left hover:border-gold focus-visible:outline-gold aria-pressed:border-gold aria-pressed:ring-1 aria-pressed:ring-gold";

export function ServiceChoices({ services, selected, choose }: { services: Service[]; selected?: number; choose: (s: Service) => void }) {
  return <div className="grid gap-4 sm:grid-cols-2">{services.map(service => (
    <button type="button" key={service.id} aria-pressed={selected === service.id} onClick={() => choose(service)}
      className={card + " flex min-h-40 flex-col justify-between bg-gradient-to-br from-whiskey/15 to-transparent p-6 sm:min-h-48 sm:p-8"}>
      <span className="font-display text-4xl leading-none text-cream">{service.nombre}</span>
      <span className="mt-6 flex w-full items-baseline justify-between border-t border-gold/20 pt-3">
        <span className="text-sm text-cream/75">{service.duracion_min} min</span>
        <span className="font-display text-3xl tracking-wide text-gold">{usd.format(Number(service.precio_base))}</span>
      </span>
    </button>
  ))}</div>;
}

function Portrait({ person }: { person: Professional }) {
  const [failed, setFailed] = useState(false);
  return <span aria-hidden="true" className="relative block aspect-square overflow-hidden bg-[#332d27]">
    <span className="absolute inset-0 grid place-items-center font-display text-5xl text-gold/75">
      {person.nombre.split(/\s+/).slice(0, 2).map(word => word[0]).join("")}
    </span>
    {person.foto_url && !failed && <img src={person.foto_url} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)}
      className="relative h-full w-full object-cover grayscale motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:scale-105" />}
  </span>;
}

export function BarberChoices({ people, selected, choose }: { people: Professional[]; selected: Professional | null | undefined; choose: (p: Professional | null) => void }) {
  if (!people.length) return <p>No hay profesionales disponibles para este servicio.</p>;
  return <div className="space-y-4">
    <button type="button" aria-pressed={selected === null} onClick={() => choose(null)} className={card + " flex w-full items-center justify-between gap-3 px-5 py-4"}>
      <span><span className="block font-display text-2xl text-gold">Cualquiera disponible</span>
        <span className="text-sm text-cream/75">Ver los horarios de todo el equipo.</span></span>
      <span aria-hidden="true" className="text-xl text-gold">→</span>
    </button>
    <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 lg:grid-cols-4">
      {people.map(person => <button type="button" key={person.id} aria-pressed={selected?.id === person.id}
        onClick={() => choose(person)} className={card + " flex flex-col overflow-hidden"}>
        <span className="block w-full"><Portrait person={person} /></span>
        <span className="block p-4">
          <span className="block font-display text-3xl leading-tight">{person.nombre}</span>
          {person.especialidades && <span className="mt-2 block text-sm font-bold text-gold">{person.especialidades.split(",").map(tag => tag.trim()).filter(Boolean).join(" · ")}</span>}
          {person.bio && <span className="mt-3 block text-sm leading-relaxed text-cream/75">{person.bio}</span>}
        </span>
      </button>)}
    </div>
  </div>;
}

export function SlotChoices({ slots, selected, choose }: { slots: string[]; selected: string; choose: (s: string) => void }) {
  return <div className="mx-auto max-w-2xl space-y-6">
    {["MAÑANA", "TARDE"].map((label, i) => {
      const times = slots.filter(slot => (slot < "12:00") === (i === 0));
      return <section key={label} aria-label={label}>
        <h2 className="mb-3 border-b border-gold/30 pb-2 font-display text-2xl tracking-wider text-gold">{label}</h2>
        {times.length ? <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{times.map(slot =>
          <button type="button" key={slot} aria-pressed={slot === selected} onClick={() => choose(slot)}
            className="min-h-12 rounded border border-gold/40 bg-[#252322] px-2 font-bold tabular-nums hover:border-gold hover:text-gold aria-pressed:border-gold">
            {time12(slot)}
          </button>)}</div> : <p className="text-sm text-cream/65">Sin horarios disponibles.</p>}
      </section>;
    })}
  </div>;
}
