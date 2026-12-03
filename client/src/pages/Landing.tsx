import { useEffect, useRef, useState, type ReactNode } from "react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import CustomCursor from "../components/CustomCursor";

type Service = { id: number; nombre: string; duracion_min: number; precio_base: string };
type Professional = { id: number; nombre: string; bio: string | null };
type Props = { onBook: () => void };

const photo = (id: string, width: number) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=80`;
const photos = {
  hero: photo("photo-1503951914875-452162b0f3f1", 1800),
  team: [photo("photo-1605497788044-5a32c7078486", 900), photo("photo-1622287162716-f311baa1a2b8", 900)],
  gallery: [
    { src: photo("photo-1585747860715-2ba37e788b70", 1100), alt: "Interior de barbería con sillas y espejos", wide: true },
    { src: photo("photo-1599351431202-1e0f0137899a", 800), alt: "Trabajo de barbería en detalle", wide: false },
    { src: photo("photo-1605497788044-5a32c7078486", 800), alt: "Barbero trabajando con precisión", wide: false },
    { src: photo("photo-1622287162716-f311baa1a2b8", 1100), alt: "Barbero atendiendo a un cliente", wide: true },
  ],
};

const heading = "font-display text-[clamp(3rem,6vw,6.5rem)] leading-none tracking-wide break-words";
const eyebrow = "text-xs font-bold uppercase tracking-[0.3em] text-gold";
const section = "mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24";
const primary = "rounded-[4px] bg-gold px-7 py-3.5 text-sm font-bold uppercase tracking-[0.14em] text-carbon hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold motion-safe:transition-opacity";
const currency = new Intl.NumberFormat("es-VE", { style: "currency", currency: "USD" });

function Icon({ children }: { children: ReactNode }) {
  return <svg viewBox="0 0 48 48" width="48" height="48" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>;
}

const pillars = [
  { number: "01", title: "Corte de Precisión", description: "Cada línea tiene intención. Un corte pensado para tu estilo, tu ritmo y la forma en que quieres presentarte.", icon: <Icon><path d="M9 11 37 39M39 11 11 39" /><circle cx="9" cy="9" r="4" /><circle cx="39" cy="9" r="4" /><path d="M21 24h6" /></Icon> },
  { number: "02", title: "Bar & Lounge", description: "Baja el ritmo. Un lugar para hacer una pausa, conversar y disfrutar el ritual de cuidarte.", icon: <Icon><path d="M12 8h24l-3 20H15L12 8ZM19 28v11m10-11v11M15 39h18M15 15h18" /></Icon> },
  { number: "03", title: "Productos Premium", description: "El acabado continúa después del sillón. Cuidado y textura para mantener tu mejor versión cada día.", icon: <Icon><path d="M17 13h14v29H17V13ZM20 7h8v6h-8V7ZM21 23h6M21 29h6" /></Icon> },
];

const sampleReviews = [
  "Un corte cuidado hasta el último detalle. La visita se siente como un momento para uno mismo.",
  "Buen ambiente, conversación tranquila y un resultado que se ve bien incluso semanas después.",
  "El servicio tiene ese equilibrio entre precisión y comodidad que hace querer volver.",
];

function useCatalog<T>(path: string) {
  const [items, setItems] = useState<T[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    const controller = new AbortController();
    fetch(path, { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error("No se pudo cargar el catálogo");
      const data: unknown = await response.json();
      if (!Array.isArray(data)) throw new Error("Respuesta inesperada");
      setItems(data as T[]);
      setState("ready");
    }).catch(() => { if (!controller.signal.aborted) setState("error"); });
    return () => controller.abort();
  }, [path]);
  return { items, state };
}

export default function Landing({ onBook }: Props) {
  const landing = useRef<HTMLElement>(null);
  const services = useCatalog<Service>("/api/services");
  const professionals = useCatalog<Professional>("/api/professionals");
  const address = import.meta.env.VITE_BRANCH_ADDRESS?.trim();
  const whatsapp = import.meta.env.VITE_WHATSAPP_NUMBER?.replace(/\D/g, "");
  const instagram = import.meta.env.VITE_INSTAGRAM_URL?.trim();
  const facebook = import.meta.env.VITE_FACEBOOK_URL?.trim();

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let cleanup = () => {};
    const setup = () => {
      cleanup();
      cleanup = () => {};
      if (motion.matches || !landing.current) {
        console.info("Movimiento reducido activo: GSAP y Lenis desactivados");
        return;
      }
      const lenis = new Lenis({ lerp: 0.055, smoothWheel: true, anchors: true });
      lenis.on("scroll", ScrollTrigger.update);
      const tick = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      const context = gsap.context(() => {
        gsap.fromTo("[data-hero-word]", { y: -140, opacity: 0 }, { y: 0, opacity: 1, duration: 1.15, delay: 0.15, stagger: 0.2, ease: "power3.out" });
        const strokes = landing.current?.querySelectorAll<SVGGeometryElement>("[data-draw-icon] path, [data-draw-icon] circle");
        strokes?.forEach((stroke) => {
          const length = stroke.getTotalLength();
          gsap.fromTo(stroke, { strokeDasharray: length, strokeDashoffset: length }, {
            strokeDashoffset: 0, duration: 0.8, ease: "power2.out",
            scrollTrigger: { trigger: stroke.closest("article"), start: "top 80%", once: true },
          });
        });
      }, landing);
      ScrollTrigger.refresh();
      console.log("GSAP y Lenis inicializados");
      cleanup = () => { context.revert(); gsap.ticker.remove(tick); lenis.off("scroll", ScrollTrigger.update); lenis.destroy(); };
    };
    setup();
    motion.addEventListener("change", setup);
    return () => { motion.removeEventListener("change", setup); cleanup(); };
  }, []);

  return <main ref={landing} className="landing-motion min-h-screen overflow-x-hidden bg-carbon font-sans text-cream">
    <CustomCursor />
    <nav className="sticky top-0 z-30 border-b border-gold/20 bg-carbon/95 backdrop-blur-sm" aria-label="Navegación principal">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <a href="#inicio" className="min-w-0 truncate font-display text-2xl tracking-widest text-gold sm:text-3xl">BARBERÍA PREMIUM</a>
        <div className="hidden flex-nowrap items-center gap-8 whitespace-nowrap text-xs font-bold uppercase tracking-widest text-cream/80 lg:flex"><a className="hover:text-gold" href="#experiencia">Experiencia</a><a className="hover:text-gold" href="#servicios">Servicios</a><a className="hover:text-gold" href="#equipo">Equipo</a><a className="hover:text-gold" href="#galeria">Galería</a></div>
        <button type="button" onClick={onBook} className="shrink-0 rounded-[4px] border border-gold px-3 py-2 text-xs font-bold uppercase tracking-wider text-gold hover:bg-gold hover:text-carbon focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold sm:px-5">Reservar</button>
      </div>
    </nav>

    <section id="inicio" className="relative isolate flex min-h-[calc(100svh-65px)] items-center overflow-hidden px-4 py-20 sm:px-6 lg:px-8" aria-labelledby="hero-title">
      <img src={photos.hero} alt="Barbero realizando un servicio de precisión" className="absolute inset-0 -z-20 h-full w-full max-w-full object-cover grayscale" fetchPriority="high" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-carbon via-carbon/90 to-carbon/45" />
      <div className="mx-auto w-full max-w-4xl text-center">
        <p className={eyebrow}>Un ritual. Un estilo. Tu momento.</p>
        <h1 id="hero-title" className="mx-auto mt-5 max-w-4xl break-words font-display text-[clamp(3.5rem,9vw,8rem)] leading-[0.9] tracking-wide text-cream"><span className="inline-block overflow-hidden"><span data-hero-word className="inline-block">EL ARTE DE</span></span>{" "}<span className="inline-block overflow-hidden text-gold"><span data-hero-word className="inline-block">VERTE BIEN.</span></span></h1>
        <p className="mx-auto mt-8 max-w-xl text-base leading-relaxed text-cream sm:text-xl">Cortes precisos, atención memorable y un espacio hecho para disfrutar cada visita.</p>
        <div className="mt-9 flex flex-wrap items-center justify-center gap-5"><button type="button" onClick={onBook} className={primary}>Reservar Cita</button><a href="#experiencia" className="border-b border-gold pb-1 text-sm font-bold uppercase tracking-wider text-cream hover:text-gold">Descubre la experiencia</a></div>
      </div>
      <span className="absolute bottom-6 right-5 text-xs uppercase tracking-widest text-cream/75 sm:right-8">Caracas · Venezuela</span>
    </section>

    <section id="experiencia" className={section} aria-labelledby="experience-title">
      <div className="max-w-2xl"><p className={eyebrow}>Más que un corte</p><h2 id="experience-title" className={`${heading} mt-4`}>LA EXPERIENCIA</h2><p className="mt-5 text-lg leading-relaxed text-cream/75">La diferencia está en los detalles: oficio, ambiente y un cuidado que se siente desde que entras.</p></div>
      <div className="mt-12 grid gap-4 md:grid-cols-3">{pillars.map((pillar) => <article key={pillar.number} className="experience-card border-t-2 border-gold bg-[#2A2A2A] p-7 sm:p-9"><div className="flex items-start justify-between text-gold"><span data-draw-icon>{pillar.icon}</span><span className="font-display text-3xl">{pillar.number}</span></div><h3 className="mt-9 font-display text-4xl leading-none">{pillar.title}</h3><p className="mt-4 leading-relaxed text-cream/75">{pillar.description}</p></article>)}</div>
    </section>

    <section id="servicios" className="bg-[#211D1A]" aria-labelledby="services-title"><div className={section}>
      <div className="flex flex-wrap items-end justify-between gap-6"><div><p className={eyebrow}>Hecho a tu medida</p><h2 id="services-title" className={`${heading} mt-4`}>NUESTROS SERVICIOS</h2></div><p className="max-w-md leading-relaxed text-cream/75">Elige tu ritual. Cada servicio tiene tiempo para trabajar bien los detalles.</p></div>
      {services.state === "loading" ? <p role="status" className="mt-10 text-cream/75">Cargando servicios…</p> : services.state === "error" ? <p role="alert" className="mt-10 text-cream/75">No pudimos cargar los servicios en este momento.</p> : services.items.length === 0 ? <p className="mt-10 text-cream/75">Aún no hay servicios disponibles.</p> : <div className="mt-11 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{services.items.map((service, index) => <article key={service.id} className="flex min-h-64 flex-col border-t-[3px] border-gold bg-[#2A2A2A] p-7"><span className="font-display text-3xl text-gold">{String(index + 1).padStart(2, "0")}</span><h3 className="mt-6 font-display text-4xl leading-none">{service.nombre}</h3><p className="mt-3 text-sm uppercase tracking-widest text-cream/65">{service.duracion_min} minutos</p><div className="mt-auto flex items-end justify-between gap-3 border-t border-cream/15 pt-6"><strong className="text-xl text-gold">{currency.format(Number(service.precio_base))}</strong><button type="button" onClick={onBook} className="text-sm font-bold uppercase tracking-wider text-cream hover:text-gold">Reservar →</button></div></article>)}</div>}
    </div></section>

    <section id="equipo" className={section} aria-labelledby="team-title"><p className={eyebrow}>Manos expertas</p><h2 id="team-title" className={`${heading} mt-4`}>CONOCE AL EQUIPO</h2><p className="mt-5 max-w-2xl text-cream/75">Profesionales que entienden que un buen corte empieza escuchando. Fotografías referenciales del oficio.</p>
      {professionals.state === "loading" ? <p role="status" className="mt-10 text-cream/75">Cargando equipo…</p> : professionals.state === "error" ? <p role="alert" className="mt-10 text-cream/75">No pudimos cargar el equipo en este momento.</p> : professionals.items.length === 0 ? <p className="mt-10 text-cream/75">Pronto conocerás a nuestro equipo.</p> : <div className="mt-11 grid gap-6 sm:grid-cols-2">{professionals.items.map((person, index) => <article key={person.id} className="group overflow-hidden bg-[#2A2A2A]"><div className="aspect-[4/3] overflow-hidden"><img src={photos.team[index % photos.team.length]} alt="Barbero trabajando; fotografía referencial" loading="lazy" className="h-full w-full object-cover grayscale sepia-[.25]" /></div><div className="border-t border-gold/40 p-6"><p className="text-xs uppercase tracking-widest text-gold">Profesional · Corte y estilo</p><h3 className="mt-2 font-display text-4xl">{person.nombre}</h3><p className="mt-2 text-sm leading-relaxed text-cream/70">{person.bio || "Atención personalizada en cada detalle."}</p></div></article>)}</div>}
    </section>

    <section id="galeria" className="bg-[#211D1A]" aria-labelledby="gallery-title"><div className={section}><div className="flex flex-wrap items-end justify-between gap-6"><div><p className={eyebrow}>Detalles que hablan</p><h2 id="gallery-title" className={`${heading} mt-4`}>GALERÍA / PORTAFOLIO</h2></div><p className="text-sm text-cream/65">Imágenes editoriales de referencia.</p></div><div className="mt-11 grid auto-rows-[220px] grid-cols-2 gap-3 sm:auto-rows-[300px] lg:grid-cols-4">{photos.gallery.map((item, index) => <figure key={item.src} className={`gallery-card relative overflow-hidden bg-[#2A2A2A] ${item.wide ? "col-span-2" : "col-span-1"}`}><img src={item.src} alt={item.alt} loading="lazy" className="gallery-image h-full w-full object-cover grayscale sepia-[.25]" /><div className="gallery-overlay absolute inset-0 bg-gradient-to-t from-carbon via-carbon/75 to-transparent opacity-0" /><figcaption className="gallery-caption absolute bottom-4 left-4 right-4 text-cream opacity-0"><span className="block text-xs font-bold uppercase tracking-widest text-gold">Imagen referencial · {professionals.items[index % professionals.items.length]?.nombre ?? "Barbería Premium"}</span><span className="mt-2 block font-display text-2xl sm:text-3xl">{item.alt}</span></figcaption></figure>)}</div></div></section>

    <section id="testimonios" className="bg-cream text-[#1F1A17]" aria-labelledby="reviews-title"><div className={section}><p className="text-xs font-bold uppercase tracking-[0.3em] text-whiskey">La voz de la experiencia</p><h2 id="reviews-title" className={`${heading} mt-4`}>LO QUE SE SIENTE</h2><p className="mt-4 text-sm text-[#1F1A17]/75">Reseñas de muestra para visualizar esta sección.</p><div className="mt-11 grid gap-4 md:grid-cols-3">{sampleReviews.map((review, index) => <blockquote key={review} className="flex flex-col border-t-2 border-whiskey bg-[#EBE4D8] p-6 sm:p-8"><span aria-label="Cinco estrellas" className="text-2xl tracking-[0.18em] text-whiskey">★★★★★</span><p className="mt-6 text-lg leading-relaxed">“{review}”</p><footer className="mt-auto pt-8 text-xs font-bold uppercase tracking-widest text-[#1F1A17]/75">Cliente de muestra {index + 1}</footer></blockquote>)}</div></div></section>

    <footer className="bg-carbon" aria-label="Información de la barbería"><div className={`${section} pb-10`}><div className="grid gap-12 border-b border-gold/25 pb-14 md:grid-cols-2 lg:grid-cols-4"><div className="lg:col-span-2"><p className="font-display text-5xl leading-none text-gold">BARBERÍA PREMIUM</p><p className="mt-5 max-w-sm leading-relaxed text-cream/70">El oficio de verte bien, en un espacio para disfrutar cada visita.</p><button type="button" onClick={onBook} className={`${primary} mt-7`}>Reservar Cita</button></div><div><h2 className="text-xs font-bold uppercase tracking-widest text-gold">Ubicación y horario</h2><p className="mt-5 leading-relaxed text-cream/80">{address || "Caracas, Venezuela · Dirección por confirmar"}</p><p className="mt-3 leading-relaxed text-cream/80">Lunes a sábado<br />09:00 – 18:00</p></div><div><h2 className="text-xs font-bold uppercase tracking-widest text-gold">Conversemos</h2>{whatsapp ? <a className="mt-5 inline-block rounded-[4px] border border-gold px-5 py-3 font-bold text-gold hover:bg-gold hover:text-carbon" href={`https://wa.me/${whatsapp}?text=${encodeURIComponent("Hola, quiero reservar una cita.")}`} target="_blank" rel="noopener noreferrer">WhatsApp ↗</a> : <button type="button" disabled className="mt-5 rounded-[4px] border border-gold/40 px-5 py-3 text-gold/70">WhatsApp · Próximamente</button>}<div className="mt-6 flex flex-wrap gap-4 text-sm">{instagram ? <a className="text-cream/80 hover:text-gold" href={instagram} target="_blank" rel="noopener noreferrer">Instagram ↗</a> : <span className="text-cream/50">Instagram</span>}{facebook ? <a className="text-cream/80 hover:text-gold" href={facebook} target="_blank" rel="noopener noreferrer">Facebook ↗</a> : <span className="text-cream/50">Facebook</span>}</div></div></div><p className="pt-7 text-xs uppercase tracking-wider text-cream/55">© {new Date().getFullYear()} Barbería Premium</p></div></footer>
  </main>;
}
