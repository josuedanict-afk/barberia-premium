import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import Booking, { type BookingSelection } from "../pages/Booking";
import type { Professional, Service } from "./BookingChoices";

type Resolved = { selection?: BookingSelection; notice?: string };

export default function ClientRepeatBooking({ serviceId, professionalId, onExit }: {
  serviceId: number; professionalId: number; onExit: () => void;
}) {
  const [resolved, setResolved] = useState<Resolved | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const fetchList = async <T,>(path: string) => {
      const response = await fetch(path, { signal: controller.signal });
      if (!response.ok) throw new Error("No pudimos consultar el catálogo.");
      const data: unknown = await response.json();
      if (!Array.isArray(data)) throw new Error("El catálogo no está disponible.");
      return data as T[];
    };
    // Un servicio o un profesional retirado devuelve al primer paso que requiere elección.
    Promise.all([fetchList<Service>("/api/services"), fetchList<Professional>("/api/professionals")])
      .then(([services, professionals]) => {
        if (controller.signal.aborted) return;
        const service = services.find(item => item.id === serviceId);
        if (!service) {
          setResolved({ notice: "El servicio anterior ya no está disponible. Elige otro servicio." }); return;
        }
        const professional = professionals.find(item => item.id === professionalId && item.sucursal_id === service.sucursal_id);
        setResolved({ selection: { service, professional }, notice: professional ? undefined : "El barbero anterior ya no está disponible. Elige otro profesional." });
      }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [serviceId, professionalId, retry]);

  if (resolved) return <Booking {...resolved} onExit={onExit} exitLabel="Volver a mis citas" />;
  return <main className="client-shell min-h-screen bg-background px-4 py-12 text-foreground">
    <div className="admin-surface mx-auto max-w-md space-y-4 p-6">
      <p role={error ? "alert" : "status"}>{error ? "No pudimos consultar el catálogo para repetir la reserva." : "Consultando el servicio y el barbero…"}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="admin-action" onClick={onExit}><ArrowLeft aria-hidden="true" size={17} /> Volver a mis citas</button>
        {error && <button type="button" className="admin-primary" onClick={() => { setError(false); setRetry(n => n + 1); }}>Reintentar</button>}
      </div>
    </div>
  </main>;
}
