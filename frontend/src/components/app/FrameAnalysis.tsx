import { motion } from "framer-motion";
import { Sparkles, Download, Wand2, Check } from "lucide-react";
import type { BestFrame } from "../../api";
import { FRAME_EDITOR } from "../../features";

// Full-width inline analysis panel for the selected frame.
//
// Two clearly-separated kinds of information:
//  - "Why Kadr picked this" = Gemini's subjective interpretation (labeled AI).
//  - "Measured metrics" = deterministic values computed from the pixels
//    (pure Pillow on the backend). We never invent numbers; the metric section
//    only renders when the backend supplied real values.
function ts(t?: number) {
  if (t == null) return "n/a";
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function exposureLabel(v: number) {
  return v < 60 ? "Dark" : v > 200 ? "Bright" : "Balanced";
}

function MetricBar({ label, value }: { label: string; value: number }) {
  const w = Math.max(0, Math.min(100, value));
  return (
    <div className="flex items-center gap-3">
      <span className="w-24 shrink-0 text-[11px] text-bone/45">{label}</span>
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-bone/[0.08]">
        <motion.span
          className="block h-full rounded-full bg-electric"
          initial={false}
          animate={{ width: `${w}%` }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        />
      </span>
      <span className="w-7 shrink-0 text-right text-[11px] tabular-nums text-bone/60">{value}</span>
    </div>
  );
}

export default function FrameAnalysis({
  frame,
  rank,
  total,
  onDownload,
  onEdit,
}: {
  frame: BestFrame | null;
  rank: number;
  total: number;
  onDownload: () => void;
  onEdit: () => void;
}) {
  if (!frame) {
    return (
      <div className="rounded-2xl border border-bone/10 bg-ash p-6 text-sm text-bone/45">
        Select a frame to see why Kadr chose it.
      </div>
    );
  }

  const metrics = frame.metrics;

  return (
    <div className="rounded-2xl border border-bone/10 bg-ash p-6">
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="whitespace-nowrap font-mono text-[11px] uppercase tracking-[0.16em] text-bone/60">Frame analysis</span>
        <motion.span
          key={rank}
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 500, damping: 24 }}
          className="rounded-full bg-electric px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white"
        >
          #{rank}
        </motion.span>
        <span className="whitespace-nowrap text-sm text-bone/55">
          {rank === 1 ? "Kadr's top pick" : `Ranked #${rank}`} of {total}
        </span>
      </div>

      <div className="grid gap-6 md:grid-cols-[1.15fr_1fr]">
        {/* Why — Gemini's subjective read */}
        <div>
          <p className="mb-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-bone/45">
            <Sparkles size={12} /> Why Kadr picked this
            <span className="normal-case tracking-normal text-bone/50">· AI interpretation</span>
          </p>
          <motion.p
            key={rank}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="text-[15px] leading-relaxed text-bone/80"
          >
            {frame.reason || "This frame ranked among the strongest moments in the clip."}
          </motion.p>

          <div className="mt-5 grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-bone/45">Scene</p>
              <p className="mt-0.5 text-bone/80">{frame.scene?.label || "n/a"}</p>
            </div>
            <div>
              <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-bone/45">Timestamp</p>
              <p className="mt-0.5 font-mono text-bone/80">{ts(frame.timestamp)}</p>
            </div>
          </div>
        </div>

        {/* Measured metrics — deterministic, computed from the pixels */}
        <div className="rounded-xl border border-bone/10 bg-bone/[0.02] p-4">
          <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-bone/45">Measured metrics</p>
          {metrics ? (
            <>
              <p className="mt-0.5 text-[11px] text-bone/55">
                Computed from the pixels · sharpness is relative to this clip · distinctness is how
                different the frame looks from the other picks.
              </p>
              <div className="mt-3 space-y-2.5">
                <MetricBar label="Sharpness" value={metrics.sharpness} />
                <MetricBar label="Distinctness" value={metrics.uniqueness} />
                <div className="flex items-center gap-3">
                  <span className="w-24 shrink-0 text-[11px] text-bone/45">Exposure</span>
                  <span className="flex-1 text-[11px] text-bone/70">
                    {exposureLabel(metrics.exposure)}
                    <span className="text-bone/40"> · {metrics.exposure}/255</span>
                  </span>
                </div>
              </div>
              {frame.evidence && frame.evidence.length > 0 && (
                <ul className="mt-3 space-y-1 border-t border-bone/[0.08] pt-3 text-[11px] leading-relaxed text-bone/60">
                  {frame.evidence.map((e, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <Check size={12} className="mt-0.5 shrink-0 text-ember" /> {e}
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="mt-2 text-[11px] text-bone/55">Not available for this result.</p>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-bone/10 pt-5">
        <button
          onClick={onDownload}
          className="flex items-center gap-2 rounded-full bg-ember px-4 py-2 text-sm font-semibold text-ink transition hover:bg-[#26262B]"
        >
          <Download size={14} /> Export frame
        </button>
        {FRAME_EDITOR && (
          <button
            onClick={onEdit}
            className="flex items-center gap-2 rounded-full border border-bone/15 bg-transparent px-4 py-2 text-sm text-bone/80 transition hover:border-bone/35 hover:text-bone"
          >
            <Wand2 size={14} /> Resize / Expand
          </button>
        )}
      </div>
    </div>
  );
}
