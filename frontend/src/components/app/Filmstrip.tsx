import { motion, useReducedMotion } from "framer-motion";
import type { SampledFrame } from "../../api";

// Every frame Kadr analyzed, in time order, with the ranked picks marked.
//
// The bar above each frame is its MEASURED sharpness (variance-of-Laplacian,
// computed on the backend), relative to the other analyzed frames — so the
// strip shows where the clip is crisp and where it blurs, and how the picks sit
// against that. It is a measurement, not Gemini's opinion (see the honesty rule
// in CLAUDE.md), and it is not a ranking: Kadr also weighs faces, composition
// and scene variety, so the sharpest frame is not always a pick.
function fmt(t: number) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function Filmstrip({
  sampled,
  selected,
  onSelect,
  onSeek,
}: {
  sampled: SampledFrame[];
  selected: number;                 // index of the selected pick
  onSelect: (i: number) => void;    // a pick was clicked
  onSeek: (t: number) => void;      // any other analyzed frame was clicked
}) {
  const reduce = useReducedMotion();
  if (sampled.length === 0) return null;
  const picks = sampled.filter((s) => s.rank != null).length;

  return (
    <div className="rounded-xl border border-bone/10 bg-bone/[0.02] px-4 py-3">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[11px] text-bone/45">
        <span className="font-mono uppercase tracking-[0.12em]">Analyzed frames</span>
        <span className="font-mono tabular-nums">
          {sampled.length} analyzed · {picks} picked
        </span>
      </div>

      <div className="overflow-x-auto pb-1">
        <div
          className="grid gap-1"
          style={{ gridTemplateColumns: `repeat(${sampled.length}, minmax(34px, 1fr))` }}
        >
          {sampled.map((s, i) => {
            const pick = s.rank != null;
            const on = pick && s.rank! - 1 === selected;
            const title = `${fmt(s.timestamp)} · sharpness ${s.sharpness}${pick ? ` · pick #${s.rank}` : ""}`;
            return (
              <button
                key={i}
                type="button"
                onClick={() => (pick ? onSelect(s.rank! - 1) : onSeek(s.timestamp))}
                title={title}
                aria-label={pick ? `Open pick #${s.rank} at ${fmt(s.timestamp)}` : `Go to ${fmt(s.timestamp)}`}
                aria-pressed={pick ? on : undefined}
                // Inline reset: Tailwind preflight is off, so a native button
                // would otherwise draw its own border and background.
                style={{ border: 0, background: "transparent", padding: 0 }}
                className="group flex cursor-pointer flex-col gap-1"
              >
                <span className="flex h-7 items-end">
                  <motion.span
                    className={`block w-full origin-bottom rounded-sm transition-colors ${
                      pick ? "bg-electric" : "bg-bone/20 group-hover:bg-bone/40"
                    }`}
                    style={{ height: `${Math.max(8, s.sharpness)}%` }}
                    initial={{ scaleY: reduce ? 1 : 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1], delay: 0.15 + i * 0.025 }}
                  />
                </span>
                <motion.span
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.4, delay: i * 0.025 }}
                  className={`relative block aspect-square overflow-hidden rounded-md bg-bone/[0.06] transition group-hover:-translate-y-0.5 ${
                    on
                      ? "shadow-[0_0_0_2px_#FFFFFF,0_0_0_4px_#2E6BFF]"
                      : pick
                        ? "shadow-[0_0_0_2px_#2E6BFF]"
                        : "saturate-[0.6] group-hover:saturate-100"
                  }`}
                >
                  <img
                    src={`data:image/jpeg;base64,${s.image_b64}`}
                    alt=""
                    className="block h-full w-full object-cover"
                  />
                  {pick && (
                    <span className="absolute left-0.5 top-0.5 rounded-full bg-electric px-1 text-[9px] font-semibold leading-[14px] tabular-nums text-white">
                      #{s.rank}
                    </span>
                  )}
                </motion.span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-1 flex justify-between font-mono text-[10px] tabular-nums text-bone/55">
        <span>{fmt(sampled[0].timestamp)}</span>
        <span>{fmt(sampled[sampled.length - 1].timestamp)}</span>
      </div>
      <p className="mb-0 mt-2 text-[11px] leading-relaxed text-bone/55">
        Bars show measured sharpness, relative to this clip. Kadr also weighs faces, composition and
        variety, so the sharpest frame is not always a pick.
      </p>
    </div>
  );
}
