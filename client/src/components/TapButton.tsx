import { useSyncExternalStore } from "react";
import { motion, type HTMLMotionProps } from "framer-motion";

const preference = window.matchMedia("(prefers-reduced-motion: no-preference)");

function subscribe(notify: () => void) {
  preference.addEventListener("change", notify);
  return () => preference.removeEventListener("change", notify);
}

export function useMotionAllowed() {
  return useSyncExternalStore(subscribe, () => preference.matches);
}

export function TapButton(props: HTMLMotionProps<"button">) {
  const allowed = useMotionAllowed();
  return <motion.button {...props} whileTap={allowed && !props.disabled ? { scale: 0.96 } : undefined}
    transition={{ type: "tween", duration: allowed ? 0.12 : 0, ease: "easeOut" }} />;
}
