export default function Logo() {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 text-accent sm:gap-2 sm:whitespace-nowrap">
      {/* El nombre acompaña al símbolo decorativo y da nombre al enlace. */}
      <svg aria-hidden="true" viewBox="0 0 28 28" className="h-5 w-5 shrink-0 sm:h-7 sm:w-7"
        fill="none" stroke="#C9A96E" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="7" cy="21" r="3.5" />
        <circle cx="21" cy="21" r="3.5" />
        <path d="M9.6 18.6 23 5M18.4 18.6 5 5" />
      </svg>
      <span className="font-display text-base leading-none tracking-wide sm:text-3xl sm:tracking-widest">BARBERÍA PREMIUM</span>
    </span>
  );
}
