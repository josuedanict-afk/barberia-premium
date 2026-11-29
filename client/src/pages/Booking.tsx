import { useEffect, useState } from "react";

type Service = {
  id: number;
  nombre: string;
  duracion_min: number;
  precio_base: string;
};

type Professional = {
  id: number;
  nombre: string;
  bio: string | null;
};

type BookingProps = { onExit: () => void };
type LoadState = "loading" | "ready" | "error";

const currency = new Intl.NumberFormat("es-VE", { style: "currency", currency: "USD" });

function Booking({ onExit }: BookingProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [services, setServices] = useState<Service[]>([]);
  const [professionals, setProfessionals] = useState<Professional[]>([]);
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [selectedProfessional, setSelectedProfessional] = useState<Professional | null | undefined>(undefined);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (step === 3) return;
    const controller = new AbortController();
    const url = step === 1 ? "/api/services" : "/api/professionals";
    fetch(url, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("No se pudo cargar el catálogo");
        const data: unknown = await response.json();
        if (!Array.isArray(data)) throw new Error("Respuesta inesperada del servidor");
        if (step === 1) setServices(data as Service[]);
        else setProfessionals(data as Professional[]);
        setLoadState("ready");
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") return;
        setLoadState("error");
      });
    return () => controller.abort();
  }, [step, retry]);

  function chooseService(service: Service) {
    setSelectedService(service);
    setSelectedProfessional(undefined);
    setLoadState("loading");
    setStep(2);
  }

  function returnToServices() {
    setSelectedProfessional(undefined);
    setLoadState("loading");
    setStep(1);
  }

  function chooseProfessional(professional: Professional | null) {
    setSelectedProfessional(professional);
    setStep(3);
  }

  const title = step === 1 ? "ELIGE TU SERVICIO" : step === 2 ? "ELIGE TU PROFESIONAL" : "ELECCIÓN LISTA";

  return (
    <main className="min-h-screen bg-carbon px-5 py-8 font-sans text-cream sm:px-8 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center justify-between gap-4 border-b border-gold/30 pb-6">
          <button type="button" onClick={onExit} className="font-display text-2xl tracking-wider text-gold hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold motion-safe:transition-opacity">BARBERÍA PREMIUM</button>
          <button type="button" onClick={step === 1 ? onExit : step === 2 ? returnToServices : () => setStep(2)} className="rounded-[4px] border border-gold/60 px-4 py-2 text-sm text-cream hover:border-gold hover:text-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold motion-safe:transition-colors">{step === 1 ? "Volver al inicio" : step === 2 ? "Volver a servicios" : "Volver a profesionales"}</button>
        </header>

        <div className="mt-12 sm:mt-16">
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold">{step === 3 ? "Selección completada" : `Reserva tu cita · Paso ${step} de 2`}</p>
          <h1 className="mt-3 font-display text-5xl leading-none tracking-wide text-gold sm:text-7xl">{title}</h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-cream/80">
            {step === 1 ? "Elige la experiencia que mejor va contigo." : step === 2 ? `Servicio seleccionado: ${selectedService?.nombre ?? ""}. Elige quién te atenderá.` : "Servicio y profesional seleccionados. La elección de fecha y hora llegará en el siguiente paso."}
          </p>
          <div className="mt-8 flex gap-2" aria-label={step === 3 ? "Dos pasos completados" : `Paso ${step} de 2`}>
            <span className="h-1.5 flex-1 rounded-[4px] bg-gold" />
            <span className={`h-1.5 flex-1 rounded-[4px] ${step >= 2 ? "bg-gold" : "bg-cream/20"}`} />
          </div>
        </div>

        <section className="mt-10" aria-live="polite">
          {step !== 3 && loadState === "loading" && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Cargando opciones">
              {[1, 2, 3].map((item) => <div key={item} className="h-44 rounded-[4px] border border-gold/15 bg-cream/5 p-6"><div className="h-7 w-2/3 rounded bg-cream/10 motion-safe:animate-pulse" /><div className="mt-6 h-4 w-1/2 rounded bg-cream/10 motion-safe:animate-pulse" /><div className="mt-3 h-4 w-1/3 rounded bg-cream/10 motion-safe:animate-pulse" /></div>)}
            </div>
          )}

          {step !== 3 && loadState === "error" && (
            <div role="alert" className="rounded-[4px] border border-gold/40 bg-cream/5 p-6">
              <p>No pudimos cargar las opciones. Comprueba tu conexión e inténtalo de nuevo.</p>
              <button type="button" onClick={() => { setLoadState("loading"); setRetry((value) => value + 1); }} className="mt-5 rounded-[4px] bg-gold px-5 py-3 font-bold text-carbon hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold motion-safe:transition-opacity">Reintentar</button>
            </div>
          )}

          {loadState === "ready" && step === 1 && (services.length === 0 ? (
            <p className="rounded-[4px] border border-gold/30 p-6">No hay servicios disponibles por ahora.</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {services.map((service) => (
                <button key={service.id} type="button" onClick={() => chooseService(service)} className="group flex min-h-44 flex-col items-start rounded-[4px] border border-gold/30 bg-cream/5 p-6 text-left hover:border-gold hover:bg-whiskey/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold motion-safe:transition-colors">
                  <span className="font-display text-3xl tracking-wide text-gold">{service.nombre}</span>
                  <span className="mt-auto pt-7 text-sm text-cream/75">{service.duracion_min} min</span>
                  <span className="mt-2 font-bold text-cream">{currency.format(Number(service.precio_base))}</span>
                </button>
              ))}
            </div>
          ))}

          {loadState === "ready" && step === 2 && (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <button type="button" onClick={() => chooseProfessional(null)} className="flex min-h-44 flex-col items-start rounded-[4px] border border-gold/30 bg-cream/5 p-6 text-left hover:border-gold hover:bg-whiskey/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold motion-safe:transition-colors">
                  <span className="font-display text-3xl tracking-wide text-gold">Cualquiera disponible</span>
                  <span className="mt-auto pt-7 text-sm text-cream/75">Te asignaremos un profesional disponible.</span>
                </button>
                {professionals.map((professional) => (
                  <button key={professional.id} type="button" onClick={() => chooseProfessional(professional)} className="flex min-h-44 flex-col items-start rounded-[4px] border border-gold/30 bg-cream/5 p-6 text-left hover:border-gold hover:bg-whiskey/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold motion-safe:transition-colors">
                    <span className="font-display text-3xl tracking-wide text-gold">{professional.nombre}</span>
                    <span className="mt-auto pt-7 text-sm leading-relaxed text-cream/75">{professional.bio?.trim() || "Especialista en cortes y cuidado personal."}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 3 && selectedProfessional !== undefined && (
            <div role="status" className="max-w-xl rounded-[4px] border border-gold/50 bg-whiskey/20 p-6 text-cream">
              <p className="text-sm uppercase tracking-[0.2em] text-gold">Tu selección</p>
              <p className="mt-4 font-display text-3xl text-gold">{selectedService?.nombre}</p>
              <p className="mt-2">{selectedProfessional?.nombre ?? "Cualquiera disponible"}</p>
              <p className="mt-6 text-sm text-cream/80">El siguiente paso será elegir fecha y hora.</p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default Booking;
