import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

export default function CustomCursor() {
  const cursor = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const move = (event: PointerEvent) => {
      if (!finePointer.matches || reducedMotion.matches || !cursor.current) return;
      cursor.current.style.transform = `translate3d(${event.clientX - 8}px, ${event.clientY - 8}px, 0)`;
      cursor.current.style.opacity = "1";
    };
    const hide = () => { if (cursor.current) cursor.current.style.opacity = "0"; };
    window.addEventListener("pointermove", move);
    document.addEventListener("pointerleave", hide);
    finePointer.addEventListener("change", hide);
    reducedMotion.addEventListener("change", hide);
    return () => {
      window.removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", hide);
      finePointer.removeEventListener("change", hide);
      reducedMotion.removeEventListener("change", hide);
    };
  }, []);

  return createPortal(<span ref={cursor} aria-hidden="true" className="pointer-events-none fixed left-0 top-0 z-[9999] h-4 w-4 rounded-full border-2 border-carbon bg-gold opacity-0 shadow-[0_0_0_6px_rgba(201,169,110,0.3)]" />, document.body);
}
