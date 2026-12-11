import { useEffect, useState, type RefObject } from "react";
import { ArrowUp } from "lucide-react";
import type Lenis from "lenis";

export default function ScrollToTop({ lenis }: { lenis: RefObject<Lenis | null> }) {
  const [visible, setVisible] = useState(() => window.scrollY >= 400);

  useEffect(() => {
    const check = () => setVisible(window.scrollY >= 400);
    check();
    window.addEventListener("scroll", check, { passive: true });
    return () => window.removeEventListener("scroll", check);
  }, []);

  function returnToTop() {
    if (lenis.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      lenis.current.scrollTo(0, { duration: 1.5 });
    } else {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }

  // El botón permanece montado para que la opacidad pueda animarse en ambas direcciones.
  return <button type="button" onClick={returnToTop} aria-label="Volver arriba" title="Volver arriba" disabled={!visible} aria-hidden={!visible}
    className={`fixed bottom-5 left-5 z-40 grid h-12 w-12 place-items-center rounded-full border border-accent-gold bg-background text-accent shadow-lg hover:bg-accent-gold hover:text-on-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent motion-safe:transition-opacity motion-safe:duration-300 sm:bottom-7 sm:left-7 ${visible ? "opacity-100" : "pointer-events-none opacity-0"}`}>
    <ArrowUp aria-hidden="true" size={22} strokeWidth={1.5} />
  </button>;
}
