const colors: Record<string, string> = {
  pendiente: "bg-[color-mix(in_srgb,var(--accent-gold)_12%,var(--card))] text-[color:var(--hero-gold)]",
  confirmada: "bg-accent-sage text-white",
  en_atencion: "bg-[color-mix(in_srgb,var(--accent-gold)_20%,var(--card))] text-foreground",
  completada: "bg-[#47423E] text-white",
  cancelada: "bg-accent-oxblood text-white",
  no_asistio: "bg-accent-oxblood text-white",
};

export default function AppointmentStatusBadge({ status, label }: { status: string; label: string }) {
  return <span data-status={status}
    className={`inline-block whitespace-nowrap rounded px-2 py-1 text-xs font-bold ${colors[status] ?? "bg-background text-muted"}`}>
    {label}
  </span>;
}
