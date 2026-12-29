import { useEffect, useRef, useState } from "react";
import { animate, motion, useInView, useReducedMotion } from "framer-motion";
import { ArrowRight, Upload, ScanEye, Download } from "lucide-react";
import { KadrWordmark } from "../Brand";
import FrameStack from "../brand/FrameStack";
import "../app/assetpack.css";

interface Props {
  onStart: () => void;
}

const EASE = [0.22, 1, 0.36, 1] as const;
const eyebrow = "font-mono text-xs uppercase tracking-[0.22em] text-bone/60";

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

/* A number that counts up once, the first time it scrolls into view. */
function CountUp({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || !seen) return;
    if (reduce) { el.textContent = String(to); return; }
    const c = animate(0, to, { duration: 1.1, ease: EASE, onUpdate: (v) => { el.textContent = String(Math.round(v)); } });
    return () => c.stop();
  }, [seen, to, reduce]);
  return <span ref={ref} className="tabular-nums">{to}</span>;
}

/* Hero visual: the 3D frame stack. It opens on load and then follows the
   pointer, with two annotations that mirror the real results screen. */
function HeroStack() {
  const reduce = useReducedMotion();
  return (
    <div className="relative mx-auto w-full min-w-0 max-w-[540px]" aria-hidden="true">
      <div className="pointer-events-none absolute inset-[10%] rounded-full bg-electric/[0.13] blur-3xl" />
      <motion.div
        initial={{ opacity: 0, scale: reduce ? 1 : 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.9, ease: EASE, delay: 0.25 }}
      >
        <FrameStack mode="pointer" hd className="relative w-full" />
      </motion.div>
      <motion.span
        initial={{ opacity: 0, x: reduce ? 0 : 12 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.6, ease: EASE, delay: 1.2 }}
        className="absolute right-[13%] top-[7%] flex items-center gap-1.5 rounded-full bg-electric px-2.5 py-1 text-[11px] font-bold tabular-nums text-white shadow-lg shadow-electric/30"
      >
        #1 <span className="font-mono font-normal opacity-85">00:09</span>
      </motion.span>
      <motion.div
        initial={{ opacity: 0, y: reduce ? 0 : 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: EASE, delay: 1.4 }}
        className="absolute inset-x-[7%] bottom-[3%] mx-auto max-w-[320px] rounded-xl border border-bone/10 bg-white/95 px-3.5 py-2.5 shadow-xl backdrop-blur"
      >
        <p className="m-0 font-mono text-[10px] uppercase tracking-[0.14em] text-electric">Why #1</p>
        <p className="m-0 mt-0.5 text-[13px] leading-snug text-bone/80">
          Face sharp and forward, balanced framing, soft window light.
        </p>
      </motion.div>
    </div>
  );
}

const FACTS = [
  { n: 16, pre: "up to", label: "frames sampled per clip" },
  { n: 4, pre: "", label: "things scored on every frame" },
  { n: 31, pre: "", unit: "MB", label: "largest clip you can upload" },
  { n: 0, pre: "", label: "accounts or logins needed" },
];

const TICKER = ["Sharpness", "Composition", "Faces", "Variety", "Exposure", "Lighting"];

function Ticker() {
  const row = TICKER.map((w) => (
    <span key={w} className="flex items-center gap-8 pr-8">
      <span>{w}</span>
      <span className="h-1 w-1 rounded-full bg-electric" />
    </span>
  ));
  return (
    <div className="overflow-hidden border-y border-bone/10 py-3.5" aria-hidden="true">
      <div className="kadr-ticker font-mono text-xs uppercase tracking-[0.22em] text-bone/55">
        {[0, 1, 2, 3].map((k) => <span key={k} className="flex">{row}</span>)}
      </div>
    </div>
  );
}

const PICKS = [
  { n: 1, src: "/screenshots/v02-03.jpg", t: "00:09", pos: "center 30%" },
  { n: 2, src: "/screenshots/v02-05.jpg", t: "00:04", pos: "30% center" },
  { n: 3, src: "/screenshots/v02-01.jpg", t: "00:12", pos: "center 65%" },
];

/* A real source clip resolving into its ranked best frames, on a dark band. */
function Example() {
  const reduce = useReducedMotion();
  const reveal = (delay: number) => ({
    initial: { opacity: 0, y: reduce ? 0 : 24 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: "-60px" },
    transition: { duration: 0.7, ease: EASE, delay },
  });
  const card = "relative overflow-hidden rounded-xl shadow-2xl shadow-black/40";
  return (
    <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6" aria-labelledby="example-heading">
      <div className="relative overflow-hidden rounded-[28px] bg-ember px-5 py-10 text-white md:px-10 md:py-14">
        <div className="kadr-glow pointer-events-none absolute -right-20 -top-32 h-96 w-96 rounded-full bg-electric/25 blur-[100px]" />
        <div className="relative">
          <p className="font-mono text-xs uppercase tracking-[0.22em] text-white/55">From one 16 second clip</p>
          <h2 id="example-heading" className="mt-4 max-w-[18ch] text-4xl font-bold leading-[1.05] tracking-tight md:text-5xl">
            One clip in. <span className="kadr-accent text-[#8FB0FF]">Three keepers</span> out.
          </h2>
          <div className="mt-10 grid grid-cols-1 items-center gap-5 md:grid-cols-[1.15fr_auto_1.6fr]">
            <motion.div {...reveal(0)} className={`${card} aspect-video`}>
              <img src="/screenshots/v02-06.jpg" alt="A dancer by a window, the source clip" className="absolute inset-0 h-full w-full object-cover" />
              <span className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-white">
                <span className="h-1.5 w-1.5 rounded-full bg-electric" /> Source clip
              </span>
              <Timecode t="00:16" />
              {!reduce && <span className="kadr-scan" />}
            </motion.div>
            <motion.span {...reveal(0.15)} className="mx-auto flex h-9 w-9 rotate-90 items-center justify-center rounded-full bg-white text-ember md:rotate-0">
              <ArrowRight size={16} />
            </motion.span>
            <div className="grid grid-cols-3 gap-3">
              {PICKS.map((p, i) => (
                <motion.div
                  key={p.n}
                  {...reveal(0.25 + i * 0.12)}
                  whileHover={reduce ? undefined : { y: -6 }}
                  className={`${card} aspect-[4/5] ${p.n === 1 ? "ring-2 ring-electric ring-offset-2 ring-offset-ember" : ""}`}
                >
                  <img src={p.src} alt={`Ranked frame ${p.n}`} className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: p.pos }} />
                  <Rank n={p.n} /><Timecode t={p.t} />
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

const STEPS = [
  {
    icon: Upload, title: "Upload", time: "a few seconds",
    desc: "Drop in any clip: MP4, MOV or WebM, up to 31 MB. Phone footage is welcome.",
  },
  {
    icon: ScanEye, title: "Analyze", time: "about 20 seconds",
    desc: "Kadr samples frames across the whole clip, scores each one, and ranks the strongest.",
  },
  {
    icon: Download, title: "Export", time: "one click",
    desc: "Read why each frame made the cut, ask questions about it, then save the shots you want.",
  },
];

const EVALUATES = [
  { label: "Sharpness", sub: "Focus and motion blur, measured from the pixels." },
  { label: "Composition", sub: "Framing and balance within the shot." },
  { label: "Faces", sub: "Whether a face is visible, and how it reads." },
  { label: "Variety", sub: "Picks that differ, so you never get three of the same." },
];

/* One line of the hero headline, sliding up from behind a mask. */
function Line({ children, i }: { children: React.ReactNode; i: number }) {
  const reduce = useReducedMotion();
  return (
    <span className="block overflow-hidden pb-[0.12em] -mb-[0.12em]">
      <motion.span
        className="block"
        initial={{ y: reduce ? 0 : "105%", opacity: reduce ? 0 : 1 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.9, ease: EASE, delay: 0.05 + i * 0.1 }}
      >
        {children}
      </motion.span>
    </span>
  );
}

export default function NoirLanding({ onStart }: Props) {
  const reduce = useReducedMotion();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const fade = (delay: number) => ({
    initial: { opacity: 0, y: reduce ? 0 : 14 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.7, ease: EASE, delay },
  });

  return (
    <div className="kadr-app min-h-screen bg-ink text-bone">
      <header
        className={`sticky top-0 z-40 border-b transition-colors duration-300 ${
          scrolled ? "border-bone/10 bg-ink/80 backdrop-blur-md" : "border-transparent"
        }`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <KadrWordmark />
          <nav className="flex items-center gap-6">
            <a href="#how" className="hidden text-sm font-medium text-bone/70 no-underline transition hover:text-bone sm:block">
              How it works
            </a>
            <button
              onClick={onStart}
              className="rounded-full border-0 bg-ember px-5 py-2 text-sm font-semibold text-ink transition hover:bg-[#26262B] active:scale-[0.97]"
            >
              Get started
            </button>
          </nav>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-6 pb-14 pt-10 lg:grid-cols-[1.05fr_1fr] lg:pt-16">
          <div>
            <motion.p {...fade(0)} className={`mb-6 flex items-center gap-2.5 ${eyebrow}`}>
              <span className="h-1.5 w-1.5 rounded-full bg-electric" /> Best-frame intelligence
            </motion.p>
            <h1 className="text-[clamp(2.75rem,7.4vw,4.9rem)] font-bold leading-[0.98] tracking-[-0.035em]">
              <Line i={0}>Find the</Line>
              <Line i={1}><span className="kadr-accent text-electric">one frame</span></Line>
              <Line i={2}><span className="whitespace-nowrap">worth sharing.</span></Line>
            </h1>
            <motion.p {...fade(0.45)} className="mt-7 max-w-[44ch] text-lg leading-relaxed text-bone/70 md:text-xl">
              Kadr scans your clip from start to finish, ranks the strongest moments,
              and tells you why each one made the cut.
            </motion.p>
            <motion.div {...fade(0.55)} className="mt-9 flex flex-wrap items-center gap-5">
              <button
                onClick={onStart}
                className="group flex items-center gap-2 rounded-full border-0 bg-ember px-7 py-4 text-[15px] font-semibold text-ink shadow-lg shadow-black/10 transition hover:-translate-y-0.5 hover:bg-[#26262B] hover:shadow-xl active:translate-y-0 active:scale-[0.97]"
              >
                Upload a video <ArrowRight size={16} className="transition-transform duration-300 ease-k-ease group-hover:translate-x-1" />
              </button>
              <span className="font-mono text-xs uppercase tracking-[0.14em] text-bone/55">Free · no account</span>
            </motion.div>
          </div>
          <HeroStack />
        </section>

        {/* Facts */}
        <section className="mx-auto max-w-6xl px-6 pb-16" aria-label="Kadr in numbers">
          <div className="grid grid-cols-2 gap-x-6 gap-y-8 border-t border-bone/10 pt-8 md:grid-cols-4">
            {FACTS.map((f) => (
              <div key={f.label}>
                <p className="m-0 flex items-baseline gap-1.5 text-4xl font-bold tracking-tight md:text-5xl">
                  {f.pre && <span className="font-mono text-xs font-normal uppercase tracking-[0.14em] text-bone/50">{f.pre}</span>}
                  <CountUp to={f.n} />
                  {f.unit && <span className="text-xl font-semibold text-bone/60">{f.unit}</span>}
                </p>
                <p className="m-0 mt-2 max-w-[20ch] text-sm leading-snug text-bone/60">{f.label}</p>
              </div>
            ))}
          </div>
        </section>

        <Ticker />

        <Example />

        {/* How it works */}
        <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-6 pb-24 pt-4" aria-labelledby="how-heading">
          <p className={eyebrow}>How it works</p>
          <h2 id="how-heading" className="mt-4 text-4xl font-bold leading-[1.05] tracking-tight md:text-5xl">
            Three steps. <span className="kadr-accent">Under a minute.</span>
          </h2>
          <ol className="m-0 mt-12 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <motion.li
                key={s.title}
                initial={{ opacity: 0, y: reduce ? 0 : 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ duration: 0.6, ease: EASE, delay: i * 0.08 }}
                className="group relative overflow-hidden rounded-2xl border border-bone/10 bg-ash p-6 transition-shadow duration-300 hover:shadow-xl hover:shadow-black/5"
              >
                <span className="pointer-events-none absolute right-4 -top-3 font-serif text-[7.5rem] italic leading-none text-bone/10 transition-colors duration-500 group-hover:text-electric/30" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-bone/10 bg-white text-ember">
                  <s.icon size={18} />
                </span>
                <h3 className="mt-6 text-xl font-semibold tracking-tight">{s.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-bone/70">{s.desc}</p>
                <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.14em] text-bone/50">{s.time}</p>
              </motion.li>
            ))}
          </ol>
        </section>

        {/* What it evaluates */}
        <section className="mx-auto max-w-6xl px-6 pb-24" aria-labelledby="eval-heading">
          <div className="grid gap-10 border-t border-bone/10 pt-16 lg:grid-cols-[1fr_1.4fr]">
            <div>
              <p className={eyebrow}>What Kadr looks at</p>
              <h2 id="eval-heading" className="mt-4 max-w-[14ch] text-4xl font-bold leading-[1.05] tracking-tight md:text-5xl">
                Every pick, ranked and <span className="kadr-accent">explained.</span>
              </h2>
              <p className="mt-5 max-w-[38ch] text-[15px] leading-relaxed text-bone/65">
                Numbers come from the pixels. The reasons are an AI reading of the frame, and Kadr labels which is which.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-bone/10 bg-bone/10 sm:grid-cols-2">
              {EVALUATES.map((a, i) => (
                <motion.div
                  key={a.label}
                  initial={{ opacity: 0 }}
                  whileInView={{ opacity: 1 }}
                  viewport={{ once: true, margin: "-60px" }}
                  transition={{ duration: 0.6, ease: EASE, delay: i * 0.07 }}
                  className="group bg-ash p-6 transition-colors duration-300 hover:bg-white"
                >
                  <span className="mb-4 block h-1 w-6 rounded-full bg-bone/15 transition-all duration-300 ease-k-ease group-hover:w-12 group-hover:bg-electric" />
                  <p className="m-0 text-lg font-semibold text-ember">{a.label}</p>
                  <p className="m-0 mt-1.5 text-sm leading-relaxed text-bone/65">{a.sub}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: reduce ? 0 : 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.8, ease: EASE }}
            className="relative flex flex-col items-center gap-7 overflow-hidden rounded-[28px] bg-ember px-6 py-16 text-center text-white md:py-20"
          >
            <div className="kadr-glow pointer-events-none absolute -bottom-40 left-1/3 h-96 w-96 rounded-full bg-electric/30 blur-[110px]" />
            <h2 className="relative mx-auto max-w-[16ch] text-4xl font-bold leading-[1.05] tracking-tight md:text-6xl" style={{ textWrap: "balance" }}>
              Your best frame is <span className="kadr-accent text-[#8FB0FF]">already</span> in the footage.
            </h2>
            <button
              onClick={onStart}
              className="group relative inline-flex items-center gap-2 rounded-full border-0 bg-white px-8 py-4 text-[15px] font-semibold text-ember transition hover:-translate-y-0.5 hover:bg-ink active:translate-y-0 active:scale-[0.97]"
            >
              Upload a video <ArrowRight size={16} className="transition-transform duration-300 ease-k-ease group-hover:translate-x-1" />
            </button>
          </motion.div>
        </section>
      </main>

      <footer className="border-t border-bone/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-8 text-sm text-bone/60">
          <KadrWordmark size={16} />
          <span className="font-mono text-xs uppercase tracking-[0.14em]">Find your best frame · © 2026</span>
        </div>
      </footer>
    </div>
  );
}
