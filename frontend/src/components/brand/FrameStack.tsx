import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";

// The Kadr 3D mark: a stack of slide mounts that fans open while the one chosen
// frame lifts out. Modelled and rendered in Blender (frontend/brand/frame_stack.py)
// to sprite sheets, so it needs no 3D library at runtime: a canvas just draws
// the cell for the current progress.
//
//   progress 0 = closed stack, 1 = fanned open with the chosen frame raised.
//
// Two sheets: a small one for the upload box and the analyzing status, and a
// large one (`hd`) for the landing hero, where the mark is shown big enough
// that the small sheet looks soft on high-density screens.
const SHEETS = {
  sd: { src: "/brand/frame-stack.webp", cols: 6, rows: 6 },      // 440 px cells
  hd: { src: "/brand/frame-stack-hd.webp", cols: 5, rows: 5 },   // 800 px cells
} as const;

const cache: Partial<Record<keyof typeof SHEETS, Promise<HTMLImageElement>>> = {};
function loadSheet(key: keyof typeof SHEETS) {
  cache[key] ??= new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = SHEETS[key].src;
  });
  return cache[key]!;
}

type Mode =
  | "open"      // animate open once, then rest
  | "pointer"   // open, then follow the pointer across the window
  | "loop"      // breathe open and closed (used while analyzing)
  | "hover";    // rest closed; `active` opens it

export default function FrameStack({
  mode = "open",
  active = false,
  hd = false,
  className = "",
}: {
  mode?: Mode;
  active?: boolean;
  hd?: boolean;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const canvas = useRef<HTMLCanvasElement>(null);
  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let alive = true;
    let cur = 0;
    let pointer = 1;
    let drawn = -1;
    const t0 = performance.now();

    const onMove = (e: PointerEvent) => {
      pointer = 0.3 + 0.7 * Math.min(1, Math.max(0, e.clientX / window.innerWidth));
    };
    if (mode === "pointer" && !reduce) window.addEventListener("pointermove", onMove, { passive: true });

    const key = hd ? "hd" : "sd";
    const { cols: COLS, rows: ROWS } = SHEETS[key];
    const FRAMES = COLS * ROWS;
    loadSheet(key)
      .then((img) => {
        if (!alive) return;
        const cw = img.naturalWidth / COLS;
        const ch = img.naturalHeight / ROWS;
        el.width = cw;
        el.height = ch;
        const draw = (p: number) => {
          const f = Math.round(Math.min(1, Math.max(0, p)) * (FRAMES - 1));
          if (f === drawn) return;
          drawn = f;
          ctx.clearRect(0, 0, cw, ch);
          ctx.drawImage(img, (f % COLS) * cw, Math.floor(f / COLS) * ch, cw, ch, 0, 0, cw, ch);
        };
        const target = (now: number) => {
          if (mode === "loop") return 0.5 - 0.5 * Math.cos(((now - t0) / 2600) * Math.PI * 2);
          if (mode === "hover") return activeRef.current ? 1 : 0.18;
          if (mode === "pointer") return pointer;
          return 1;
        };
        if (reduce) {
          draw(mode === "hover" ? 0.18 : 1);
          return;
        }
        const tick = (now: number) => {
          if (!alive) return;
          const t = target(now);
          cur = mode === "loop" ? t : cur + (t - cur) * 0.085;
          draw(cur);
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      })
      .catch(() => {
        /* decorative: if the sheet fails to load the space stays empty */
      });

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
    };
  }, [mode, reduce, hd]);

  return <canvas ref={canvas} aria-hidden="true" className={`block aspect-square ${className}`} />;
}
