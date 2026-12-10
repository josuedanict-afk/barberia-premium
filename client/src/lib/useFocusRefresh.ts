import { useEffect, useState } from "react";

export function useFocusRefresh(enabled: boolean) {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    // Solo las vistas activas solicitan nuevos datos al recuperar el foco.
    const refresh = () => setRevision(value => value + 1);
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [enabled]);
  return revision;
}
