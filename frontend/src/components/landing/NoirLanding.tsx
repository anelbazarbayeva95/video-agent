import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Upload, ScanEye, Download } from "lucide-react";
import { KadrWordmark } from "../Brand";
import FrameStack from "../brand/FrameStack";
import "../app/assetpack.css";

interface Props {
  onStart: () => void;
}

const EASE = [0.22, 1, 0.36, 1] as const;

function Rank({ n }: { n: number }) {
  return (
    <span
      className={`absolute left-2 top-2 rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
        n === 1 ? "bg-electric text-white" : "bg-black/65 text-white"
      }`}
    >
      #{n}
    </span>
  );
}

function Timecode({ t }: { t: string }) {
  return (
    <span className="absolute bottom-2 right-2 rounded bg-black/60 px-1.5 py-0.5 font-mono text-[10px] tracking-wider text-white/90">
      {t}
    </span>
  );
}

const card = "relative overflow-hidden rounded-xl border border-bone/10 shadow-xl";

/* Hero visual: the 3D frame stack. It opens on load and then follows the
   pointer, with two annotations that mirror the real results screen. */
function HeroStack() {
  const reduce = useReducedMotion();
  return (
    <div className="relative mx-auto w-full min-w-0 max-w-[520px]" aria-hidden="true">
      <div className="pointer-events-none absolute inset-[12%] rounded-full bg-electric/10 blur-3xl" />
      <motion.div
        initial={{ opacity: 0, scale: reduce ? 1 : 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.9, ease: EASE, delay: 0.1 }}
      >
        <FrameStack mode="pointer" className="relative w-full" />
      </motion.div>
      <motion.span
        initial={{ opacity: 0, x: reduce ? 0 : 12 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.6, ease: EASE, delay: 1.1 }}
        className="absolute right-[13%] top-[7%] flex items-center gap-1.5 rounded-full bg-electric px-2.5 py-1 text-[11px] font-bold tabular-nums text-white shadow-lg"
      >
        #1 <span className="font-mono font-normal opacity-85">00:09</span>
      </motion.span>
      <motion.div
        initial={{ opacity: 0, y: reduce ? 0 : 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: EASE, delay: 1.3 }}
        className="absolute inset-x-[7%] bottom-[3%] mx-auto max-w-[320px] rounded-xl border border-bone/10 bg-ink/95 px-3 py-2 shadow-xl backdrop-blur"
      >
        <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-electric">Why #1</p>
        <p className="m-0 mt-0.5 text-xs leading-snug text-bone/80">
          Face sharp and forward, balanced framing, soft window light.
        </p>
      </motion.div>
    </div>
  );
}

const PICKS = [
  { n: 1, src: "/screenshots/v02-03.jpg", t: "00:09", pos: "center 30%" },
  { n: 2, src: "/screenshots/v02-05.jpg", t: "00:04", pos: "30% center" },
  { n: 3, src: "/screenshots/v02-01.jpg", t: "00:12", pos: "center 65%" },
];

/* A real source clip resolving into its ranked best frames. */
function Example() {
  const reduce = useReducedMotion();
  const reveal = (delay: number) => ({
    initial: { opacity: 0, y: reduce ? 0 : 24 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: "-60px" },
    transition: { duration: 0.7, ease: EASE, delay },
  });
  return (
    <section className="mx-auto max-w-6xl px-6 pb-20" aria-labelledby="example-heading">
      <h2 id="example-heading" className="sr-only">An example</h2>
      <div className="grid grid-cols-1 items-center gap-5 rounded-3xl border border-bone/10 bg-ash p-5 md:grid-cols-[1.15fr_auto_1.6fr] md:p-7">
        <motion.div {...reveal(0)} className={`${card} aspect-video`}>
          <img src="/screenshots/v02-06.jpg" alt="A dancer by a window, the source clip" className="absolute inset-0 h-full w-full object-cover" />
          <span className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-white">
            <span className="h-1.5 w-1.5 rounded-full bg-electric" /> Source clip
          </span>
          <Timecode t="00:16" />
          {/* scan line: Kadr reading through the clip */}
          {!reduce && <span className="kadr-scan" />}
        </motion.div>
        <motion.span {...reveal(0.15)} className="mx-auto flex h-9 w-9 rotate-90 items-center justify-center rounded-full bg-ember text-ink md:rotate-0">
          <ArrowRight size={16} />
        </motion.span>
        <div className="grid grid-cols-3 gap-3">
          {PICKS.map((p, i) => (
            <motion.div
              key={p.n}
              {...reveal(0.25 + i * 0.1)}
              whileHover={reduce ? undefined : { y: -6 }}
              className={`${card} aspect-[4/5] ${p.n === 1 ? "ring-2 ring-electric ring-offset-2 ring-offset-ash" : ""}`}
            >
              <img src={p.src} alt={`Ranked frame ${p.n}`} className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: p.pos }} />
              <Rank n={p.n} /><Timecode t={p.t} />
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

const STEPS = [
  {
    icon: Upload, title: "Upload", time: "~5 sec",
    desc: "Drop any clip: MP4, MOV or WebM, up to 31 MB. Phone footage welcome.",
  },
  {
    icon: ScanEye, title: "Analyze", time: "~30 sec",
    desc: "Frames sampled across the clip, scenes detected, and the strongest moments ranked.",
  },
  {
    icon: Download, title: "Export", time: "~5 sec",
    desc: "See why each frame was picked, then export the exact shots you want.",
  },
];

const EVALUATES = [
  { label: "Sharpness", sub: "focus & motion blur" },
  { label: "Composition", sub: "framing & balance" },
  { label: "Faces", sub: "visibility & expression" },
  { label: "Moment", sub: "scene-diverse picks" },
];

export default function NoirLanding({ onStart }: Props) {
  const reduce = useReducedMotion();
  return (
    <div className="kadr-app min-h-screen bg-ink text-bone">
      {/* Shared header container */}
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <KadrWordmark />
        <button
          onClick={onStart}
          className="rounded-full border-0 bg-ember px-5 py-2 text-sm font-semibold text-ink transition hover:bg-[#26262B]"
        >
          Get started
        </button>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-6 pb-16 pt-8 lg:grid-cols-2 lg:pt-14">
          <motion.div
            initial={{ opacity: 0, y: reduce ? 0 : 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE }}
          >
            <p className="mb-5 text-sm font-semibold uppercase tracking-[0.24em] text-bone/65">
              Best-frame intelligence
            </p>
            <h1 className="max-w-[16ch] text-5xl font-bold leading-[1.02] tracking-tight md:text-7xl" style={{ textWrap: "balance" }}>
              Find the one frame worth sharing<span className="text-electric">.</span>
            </h1>
            <p className="mt-6 max-w-[46ch] text-lg leading-relaxed text-bone/75 md:text-xl">
              Kadr scans your video from start to finish, ranks the strongest moments,
              and shows you exactly why, so you keep the one shot worth posting.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-5">
              <button
                onClick={onStart}
                className="group flex items-center gap-2 rounded-full border-0 bg-ember px-7 py-3.5 text-sm font-semibold text-ink transition hover:bg-[#26262B] active:scale-[0.97]"
              >
                Upload a video <ArrowRight size={15} className="transition-transform duration-300 ease-k-ease group-hover:translate-x-1" />
              </button>
              <span className="text-sm text-bone/60">Free · no account needed</span>
            </div>
          </motion.div>
          <HeroStack />
        </section>

        <Example />

        <div className="mx-auto max-w-6xl border-t border-bone/10 px-6" role="separator" />

        {/* How it works */}
        <section className="mx-auto max-w-6xl px-6 py-20" aria-labelledby="how-heading">
          <p className="text-sm font-semibold uppercase tracking-[0.24em] text-bone/65">How it works</p>
          <h2 id="how-heading" className="mt-4 text-4xl font-bold tracking-tight md:text-5xl">
            Three steps. Under a minute.
          </h2>
          <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <motion.div
                key={s.title}
                initial={{ opacity: 0, y: reduce ? 0 : 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ duration: 0.6, ease: EASE, delay: i * 0.08 }}
                className="rounded-2xl border border-bone/10 bg-ash p-6"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-bone/10 bg-ink text-ember">
                    <s.icon size={18} />
                  </span>
                  <span className="font-mono text-xs text-bone/60">{s.time}</span>
                </div>
                <h3 className="mt-5 text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-bone/70">{s.desc}</p>
              </motion.div>
            ))}
          </div>
        </section>

        <div className="mx-auto max-w-6xl border-t border-bone/10 px-6" role="separator" />

        {/* What it evaluates */}
        <section className="mx-auto max-w-6xl px-6 py-20" aria-labelledby="eval-heading">
          <p className="text-sm font-semibold uppercase tracking-[0.24em] text-bone/65">What Kadr evaluates</p>
          <h2 id="eval-heading" className="mt-4 max-w-[22ch] text-4xl font-bold tracking-tight md:text-5xl">
            Every pick, ranked and explained.
          </h2>
          <div className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-bone/10 bg-bone/10 md:grid-cols-4">
            {EVALUATES.map((a, i) => (
              <motion.div
                key={a.label}
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ duration: 0.6, ease: EASE, delay: i * 0.07 }}
                className="group bg-ash p-6 transition-colors duration-300 hover:bg-ink"
              >
                <span className="mb-4 block h-1 w-6 rounded-full bg-bone/15 transition-all duration-300 ease-k-ease group-hover:w-12 group-hover:bg-electric" />
                <p className="m-0 text-lg font-semibold text-ember">{a.label}</p>
                <p className="m-0 mt-1 text-sm text-bone/65">{a.sub}</p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* CTA — compact, contained band */}
        <section className="mx-auto max-w-6xl px-6 pb-20">
          <div className="flex flex-col items-center gap-5 rounded-3xl border border-bone/10 bg-ash px-6 py-14 text-center">
            <h2 className="mx-auto max-w-[18ch] text-3xl font-bold tracking-tight md:text-4xl" style={{ textWrap: "balance" }}>
              Your best frame is already in the footage.
            </h2>
            <button
              onClick={onStart}
              className="group inline-flex items-center gap-2 rounded-full border-0 bg-ember px-8 py-4 text-sm font-semibold text-ink transition hover:bg-[#26262B] active:scale-[0.97]"
            >
              Upload a video <ArrowRight size={15} className="transition-transform duration-300 ease-k-ease group-hover:translate-x-1" />
            </button>
          </div>
        </section>
      </main>

      <footer className="border-t border-bone/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-8 text-sm text-bone/60">
          <KadrWordmark size={16} />
          <span>Find your best frame · © 2026</span>
        </div>
      </footer>
    </div>
  );
}
