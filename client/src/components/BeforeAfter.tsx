import { useId, useState } from "react";
import { ChevronsLeftRight } from "lucide-react";
import before from "../assets/corte-antes.jpg";
import after from "../assets/corte-despues.jpg";

export default function BeforeAfter() {
  const [position, setPosition] = useState(50);
  const labelId = useId();

  return (
    <figure data-experience-reveal className="min-w-0">
      <div className="relative isolate aspect-[4/3] overflow-hidden border border-accent-gold/45 bg-card focus-within:outline focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-accent md:aspect-square">
        {/* El rango nativo admite teclado y gestos táctiles. La capa superior se recorta sin mover el retrato. */}
        <img src={before} alt="Antes: cabello ondulado crecido y barba sin perfilar" loading="lazy" decoding="async"
          className="absolute inset-0 h-full w-full object-cover" />
        <img src={after} alt="Después: degradado bajo y barba perfilada" loading="lazy" decoding="async"
          className="absolute inset-0 h-full w-full object-cover" style={{ clipPath: `inset(0 0 0 ${position}%)` }} />
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-accent-gold" style={{ left: `${position}%` }} />
        <span aria-hidden="true" className="pointer-events-none absolute top-1/2 grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-accent-gold bg-photo-surface text-accent-gold shadow-lg"
          style={{ left: `clamp(1.375rem, ${position}%, 100% - 1.375rem)` }}>
          <ChevronsLeftRight size={22} strokeWidth={1.5} />
        </span>
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-3 bottom-3 flex justify-between text-xs font-bold uppercase tracking-widest text-photo-foreground">
          <span className="bg-photo-surface/90 px-3 py-1">Antes</span>
          <span className="bg-photo-surface/90 px-3 py-1">Después</span>
        </div>
        <input type="range" min={0} max={100} value={position} aria-labelledby={labelId}
          aria-valuetext={`${100 - position}% de la imagen después del corte`}
          onChange={event => setPosition(event.currentTarget.valueAsNumber)}
          className="absolute inset-0 h-full w-full cursor-ew-resize touch-pan-y opacity-0" />
      </div>
      <figcaption className="mt-4 flex flex-wrap justify-between gap-x-3 gap-y-1 border-b border-border pb-3 text-sm text-muted">
        <span id={labelId}>Desliza para ver la transformación</span>
        <span>Imágenes de demostración</span>
      </figcaption>
    </figure>
  );
}
