import { Moon, Sun } from "lucide-react";

export default function ThemeToggle({ theme, onToggle }: { theme: "dark" | "light"; onToggle: () => void }) {
  const Icon = theme === "dark" ? Sun : Moon;
  const label = theme === "dark" ? "Activar tema claro" : "Activar tema oscuro";
  return <button type="button" aria-label={label} title={label} onClick={onToggle}
    className="grid h-9 w-9 shrink-0 place-items-center rounded border border-border bg-background/60 text-accent hover:bg-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:h-10 sm:w-10">
    <Icon key={theme} aria-hidden="true" size={18} className="theme-toggle-icon" />
  </button>;
}
