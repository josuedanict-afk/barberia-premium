import { useState } from "react";
import Booking from "./pages/Booking";
import AdminDashboard from "./pages/AdminDashboard";
import TVMode from "./pages/TVMode";

function App() {
  if (window.location.pathname === "/admin") return <AdminDashboard />;
  if (window.location.pathname === "/tv") return <TVMode />;
  const [showBooking, setShowBooking] = useState(false);

  if (showBooking) return <Booking onExit={() => setShowBooking(false)} />;

  return (
    <main className="min-h-screen bg-carbon text-cream">
      <section className="flex min-h-screen flex-col items-center justify-center px-6 py-20 text-center" aria-labelledby="hero-title">
        <div className="mx-auto flex w-full max-w-5xl flex-col items-center">
          <span className="mb-5 h-px w-16 bg-gold" aria-hidden="true" />
          <p className="mb-4 font-sans text-xs font-bold uppercase tracking-[0.32em] text-gold sm:text-sm">Estilo con carácter</p>
          <h1 id="hero-title" className="font-display text-[clamp(4.5rem,15vw,11rem)] leading-[0.85] tracking-wide text-gold">BARBERÍA PREMIUM</h1>
          <p className="mt-8 max-w-xl font-sans text-base leading-relaxed text-cream sm:text-xl">Cortes precisos, atención memorable y un espacio hecho para disfrutar cada visita.</p>
          <button type="button" onClick={() => setShowBooking(true)} className="mt-10 rounded-[4px] bg-gold px-9 py-4 font-sans text-sm font-bold uppercase tracking-[0.16em] text-carbon hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold motion-safe:transition-opacity motion-safe:duration-150">Reservar Cita</button>
        </div>
      </section>
    </main>
  );
}

export default App;
