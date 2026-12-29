import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { BestFrame } from "../../api";
import { frameSrc } from "../../api";
import AssetCard from "./AssetCard";

// The ranked Best Frames grid — the centerpiece of the results page. Clicking a
// card selects it (updates the inspector: video, timeline, analysis). Download
// exports that single frame.
function ts(t?: number) {
  if (t == null) return undefined;
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function RankedFrames({
  frames,
  selected,
  loading,
  onSelect,
  onDownload,
}: {
  frames: BestFrame[];
  selected: number;
  loading: boolean;
  onSelect: (i: number) => void;
  onDownload: (i: number) => void;
}) {
  // Every frame of a clip shares one aspect ratio, so read it off the first
  // image and size the cards to it — otherwise a 16:9 frame sits letterboxed
  // in a square card. Clamped so a vertical clip doesn't make towering cards.
  const reduce = useReducedMotion();
  const first = frames[0] ? frameSrc(frames[0]) : null;
  const [aspect, setAspect] = useState("16 / 9");
  useEffect(() => {
    if (!first) return;
    const img = new Image();
    img.onload = () => {
      const r = Math.max(3 / 4, Math.min(16 / 9, img.naturalWidth / img.naturalHeight));
      setAspect(`${r.toFixed(4)} / 1`);
    };
    img.src = first;
  }, [first]);

  return (
    <section>
      <div className="mb-3 flex items-baseline gap-3">
        <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-bone/60">Best Frames</h3>
        {frames.length > 0 && <span className="text-[11px] text-bone/55">{frames.length} ranked</span>}
        {frames.length > 1 && (
          <span className="ml-auto hidden items-center gap-1 text-[11px] text-bone/45 lg:flex">
            <kbd className="rounded border border-bone/15 px-1 font-mono text-[10px]">←</kbd>
            <kbd className="rounded border border-bone/15 px-1 font-mono text-[10px]">→</kbd>
            to step through
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {loading && frames.length === 0
          ? Array.from({ length: 4 }).map((_, i) => (
              <AssetCard key={i} label="Analyzing…" status="generating" aspect={aspect} />
            ))
          : frames.map((f, i) => {
              const url = frameSrc(f);
              return (
                <motion.div
                  key={url.slice(-48) + i}
                  initial={{ opacity: 0, y: reduce ? 0 : 18, scale: reduce ? 1 : 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1], delay: 0.06 * i }}
                >
                <AssetCard
                  label={f.label || "Moment"}
                  sublabel={ts(f.timestamp)}
                  rank={i + 1}
                  imageUrl={url}
                  status="ready"
                  aspect={aspect}
                  selected={i === selected}
                  onOpen={() => onSelect(i)}
                  onDownload={() => onDownload(i)}
                />
                </motion.div>
              );
            })}
      </div>
    </section>
  );
}
