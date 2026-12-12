import { useState } from "react";

export type Service = { id: number; sucursal_id: number; nombre: string; duracion_min: number; precio_base: string };
export type Professional = { id: number; sucursal_id: number; nombre: string; bio: string | null; foto_url: string | null; especialidades: string | null };
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const card = "group min-w-0 rounded-xl border border-gold/20 bg-[#282421] text-left shadow-sm hover:border-gold focus-visible:outline-gold aria-pressed:border-gold aria-pressed:ring-1 aria-pressed:ring-gold md:rounded-md md:border-gold/30 md:shadow-none";

export function ServiceChoices({ services, selected, choose }: { services: Service[]; selected?: number; choose: (s: Service) => void }) {
  return <div className="grid gap-2.5 sm:grid-cols-2 md:gap-4">{services.map(service => (
    <button type="button" key={service.id} aria-pressed={selected === service.id} onClick={() => choose(service)}
      className={card + " flex min-h-16 items-center justify-between gap-3 bg-gradient-to-br from-whiskey/15 to-transparent p-4 md:min-h-48 md:flex-col md:items-start md:gap-0 md:p-8"}>
      <span className="min-w-0 font-display text-2xl leading-none text-cream [overflow-wrap:anywhere] md:text-4xl">{service.nombre}</span>
      <span className="flex shrink-0 flex-col-reverse items-end gap-1 md:mt-6 md:w-full md:flex-row md:items-baseline md:justify-between md:gap-0 md:border-t md:border-gold/20 md:pt-3">
        <span className="text-xs text-cream/75 md:text-sm">{service.duracion_min} min</span>
        <span className="font-display text-xl leading-none tracking-wide text-gold md:text-3xl md:leading-9">{usd.format(Number(service.precio_base))}</span>
      </span>
    </button>
  ))}</div>;
}

function Portrait({ person }: { person: Professional }) {
  const [failed, setFailed] = useState(false);
  return <span aria-hidden="true" className="relative block aspect-square overflow-hidden rounded-full bg-[#332d27] md:rounded-none">
    <span className="absolute inset-0 grid place-items-center font-display text-2xl text-gold/75 md:text-5xl">
      {person.nombre.split(/\s+/).slice(0, 2).map(word => word[0]).join("")}
    </span>
    {person.foto_url && !failed && <img src={person.foto_url} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)}
      className="relative h-full w-full object-cover grayscale motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:scale-105" />}
  </span>;
}

export function BarberChoices({ people, selected, choose }: { people: Professional[]; selected: Professional | null | undefined; choose: (p: Professional | null) => void }) {
  if (!people.length) return <p>No hay profesionales disponibles para este servicio.</p>;
  return <div className="space-y-2.5 md:space-y-4">
    <button type="button" aria-pressed={selected === null} onClick={() => choose(null)} className={card + " flex w-full items-center justify-between gap-3 px-4 py-3 md:px-5 md:py-4"}>
      <span><span className="block font-display text-xl text-gold md:text-2xl">Cualquiera disponible</span>
        <span className="text-xs text-cream/75 md:text-sm">Ver los horarios de todo el equipo.</span></span>
      <span aria-hidden="true" className="text-xl text-gold">→</span>
    </button>
    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-4 lg:grid-cols-4">
      {people.map(person => <button type="button" key={person.id} aria-pressed={selected?.id === person.id}
        onClick={() => choose(person)} className={card + " flex items-center gap-3 overflow-hidden p-4 md:flex-col md:items-stretch md:gap-0 md:p-0"}>
        <span className="block w-16 shrink-0 md:w-full"><Portrait person={person} /></span>
        <span className="block min-w-0 [overflow-wrap:anywhere] md:p-4">
          <span className="block font-display text-xl leading-tight md:text-3xl">{person.nombre}</span>
          {person.especialidades && <span className="mt-0.5 block text-xs font-bold text-gold md:mt-2 md:text-sm">{person.especialidades.split(",").map(tag => tag.trim()).filter(Boolean).join(" · ")}</span>}
          {person.bio && <span className="mt-1 block text-xs leading-snug text-cream/75 md:mt-3 md:text-sm md:leading-relaxed">{person.bio}</span>}
        </span>
      </button>)}
    </div>
  </div>;
}
