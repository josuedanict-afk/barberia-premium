export default function PanelRowsSkeleton({ label }: { label: string }) {
  return <div role="status" aria-label={label} className="flex flex-col gap-4 md:gap-0 md:divide-y md:divide-border md:rounded-md md:border md:border-border md:bg-card">
    {[0, 1, 2].map(row => (
      <div key={row} aria-hidden="true" className="grid grid-cols-2 items-center gap-3 rounded-md border border-border bg-card p-4 motion-safe:animate-pulse md:grid-cols-5 md:rounded-none md:border-0 md:bg-transparent">
        <span className="h-3 w-20 max-w-full rounded bg-foreground/15" />
        <span className="h-5 w-16 max-w-full justify-self-end rounded bg-foreground/15 md:justify-self-auto" />
        <span className="col-span-2 h-4 w-2/3 rounded bg-foreground/15 md:col-span-1" />
        <span className="col-span-2 h-3 w-1/2 rounded bg-foreground/15 md:col-span-1" />
        <span className="col-span-2 mt-1 h-9 w-28 max-w-full rounded bg-foreground/15 md:col-span-1 md:mt-0 md:h-3" />
      </div>
    ))}
  </div>;
}
