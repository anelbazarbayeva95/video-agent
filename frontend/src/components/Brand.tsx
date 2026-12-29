// "Frame K" monogram: the bracket is a viewfinder corner mark (the frame), and
// the electric chevron is the cut that turns it into a K. Paired with the
// tracked-out wordmark.

export function KadrMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 58 58" fill="none" aria-hidden="true">
      <path d="M9 6h17v9h-8v28h8v9H9z" fill="#111114" />
      <path d="M49 6 30 29l19 23H37L21 32v-6L37 6z" fill="#2E6BFF" />
    </svg>
  );
}

export function KadrWordmark({ size = 22 }: { size?: number }) {
  return (
    <span className="group/brand flex items-center gap-2.5 text-bone">
      <span className="flex transition-transform duration-300 ease-k-ease group-hover/brand:-rotate-6 group-hover/brand:scale-110">
        <KadrMark size={size} />
      </span>
      <span className="pl-0.5 text-sm font-bold uppercase tracking-brand">Kadr</span>
    </span>
  );
}
