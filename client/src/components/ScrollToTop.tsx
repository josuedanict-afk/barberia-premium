import { useEffect, useState, type RefObject } from "react";
import type Lenis from "lenis";

export default function ScrollToTop({ lenis }: { lenis: RefObject<Lenis | null> }) {
  const [visible, setVisible] = useState(() => window.scrollY >= 400);

  useEffect(() => {
    const check = () => setVisible(window.scrollY >= 400);
    check();
    window.addEventListener("scroll", check, { passive: true });
    return () => window.removeEventListener("scroll", check);
  }, []);

  if (!visible) return null;
  function returnToTop() {
    if (lenis.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      lenis.current.scrollTo(0, { duration: 1.5 });
    } else {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }

  return <button type="button" onClick={returnToTop} aria-label="Volver arriba" title="Volver arriba"
    className="fixed bottom-5 left-5 z-40 grid h-12 w-12 place-items-center rounded-full border border-gold bg-carbon text-gold shadow-lg hover:bg-gold hover:text-carbon focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold sm:bottom-7 sm:left-7">
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 19V5m-7 7 7-7 7 7" />
    </svg>
  </button>;
}
