import { useLayoutEffect, useState } from "react";

type Theme = "dark" | "light";
const themeKey = "admin_theme";

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => localStorage.getItem(themeKey) === "light" ? "light" : "dark");

  useLayoutEffect(() => {
    // Se conserva la preferencia compartida antes de pintar cada vista.
    const html = document.documentElement;
    html.classList.remove("light", "dark");
    html.classList.add(theme);
    localStorage.setItem(themeKey, theme);
    return () => html.classList.remove(theme);
  }, [theme]);

  return { theme, toggleTheme: () => setTheme(current => current === "dark" ? "light" : "dark") };
}
