import { useCallback, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion, AnimatePresence } from "framer-motion";
import { RotateCcw, Sparkles, MessageCircle } from "lucide-react";
import { getBestFrames, waitForServer, isConnectionError, frameSrc } from "../../api";
import type { BestFrame, SampledFrame } from "../../api";
import { SAMPLE_FRAMES, SAMPLE_TITLE } from "./sampleData";
import SelectionTimeline from "./SelectionTimeline";
import Filmstrip from "./Filmstrip";
import RankedFrames from "./RankedFrames";
import FrameAnalysis from "./FrameAnalysis";
import AskKadr from "./AskKadr";
import AssetLightbox, { type PreviewItem } from "./AssetLightbox";
import { KadrWordmark } from "../Brand";
import FrameStack from "../brand/FrameStack";
import "./assetpack.css";

const OFFLINE_MSG =
  "Can't reach the Kadr server. It may be offline or starting up. Give it a moment and try again.";

const EASE = [0.22, 1, 0.36, 1] as const;

// The backend runs on Cloud Run, which rejects request bodies over 32 MiB
// before they reach the app. That rejection carries no CORS headers, so the
// browser reports it as a network failure and the user would see OFFLINE_MSG.
// Check the size up front instead (a little under the limit, to leave room for
// the multipart wrapper) and say what is actually wrong.
const MAX_UPLOAD_BYTES = 31 * 1024 * 1024;
const tooLargeMsg = (f: File) =>
  `This video is ${Math.ceil(f.size / (1024 * 1024))} MB. Kadr can take clips up to 31 MB right now. Trim it or export it at a lower resolution, then try again.`;

// Client-side stage labels shown while the single analysis call runs, so the
// wait reads as progress rather than a blank spinner.
const STAGES = ["Extracting frames", "Evaluating quality", "Selecting best moments"];

function ts(t?: number) {
  if (t == null) return undefined;
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function AssetPackApp({ onBack }: { onBack?: () => void }) {
  const reduce = useReducedMotion();
  const [file, setFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [frames, setFrames] = useState<BestFrame[]>([]);
  const [sampled, setSampled] = useState<SampledFrame[]>([]);
  const [selected, setSelected] = useState(0);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [count, setCount] = useState(5);
  const [elapsed, setElapsed] = useState<number | null>(null);
  const [stage, setStage] = useState(0);
  const [waking, setWaking] = useState(false);
  const [editor, setEditor] = useState<PreviewItem | null>(null);
  const [sample, setSample] = useState(false);
  // The preference the current ranking was made with (set by Ask Kadr's re-rank).
  const [preference, setPreference] = useState<string | null>(null);
  // Bumped on every new result set so Ask Kadr starts a fresh conversation.
  const [resultId, setResultId] = useState(0);
  const [hot, setHot] = useState(false);       // pointer over, or a file dragged over, the dropzone
  const fileInput = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Instant, backend-free demo: show a pre-analyzed reel so the portfolio link
  // always presents an impressive result even if the free server is cold.
  const loadSample = useCallback(() => {
    setFile(null);
    setVideoUrl(null);
    setError(null);
    setRunning(false);
    setWaking(false);
    setFrames(SAMPLE_FRAMES);
    setSampled([]);
    setSelected(0);
    setElapsed(null);
    setPreference(null);
    setResultId((n) => n + 1);
    setSample(true);
  }, []);

  const analyze = useCallback(
    async (f: File, pref?: string) => {
      setPreference(pref ?? null);
      setFrames([]);
      setSampled([]);
      setSelected(0);
      setError(null);
      setElapsed(null);
      setStage(0);
      if (f.size > MAX_UPLOAD_BYTES) {
        setError(tooLargeMsg(f));
        return;
      }
      setRunning(true);
      setWaking(true);
      const t0 = performance.now();
      try {
        // Wait out a possible cold start (free backend sleeps when idle).
        const up = await waitForServer();
        setWaking(false);
        if (!up) {
          setError(OFFLINE_MSG);
          return;
        }
        const iv = setInterval(
          () => setStage((s) => (s < STAGES.length - 1 ? s + 1 : s)),
          6000,
        );
        try {
          const res = await getBestFrames(f, pref, count);
          setFrames(res.frames);
          setSampled(res.sampled);
          setResultId((n) => n + 1);
          setSelected(0);
          setElapsed((performance.now() - t0) / 1000);
        } finally {
          clearInterval(iv);
        }
      } catch (err: any) {
        setError(isConnectionError(err) ? OFFLINE_MSG : err?.message || "Something went wrong.");
      } finally {
        setWaking(false);
        setRunning(false);
      }
    },
    [count],
  );

  const start = useCallback(
    (f: File) => {
      setSample(false);
      setFile(f);
      setVideoUrl(URL.createObjectURL(f));
      analyze(f);
    },
    [analyze],
  );

  // Selecting a frame drives the inspector: seek the video, update the panel.
  const selectFrame = useCallback(
    (i: number) => {
      setSelected(i);
      const v = videoRef.current;
      const fr = frames[i];
      if (v && fr && typeof fr.timestamp === "number") {
        try {
          v.currentTime = fr.timestamp;
        } catch {
          /* seek before metadata is loaded — ignored */
        }
      }
    },
    [frames],
  );

  // Left / right arrows step through the ranked picks (not while typing, and
  // not while the video element itself has focus and uses the arrows to seek).
  useEffect(() => {
    if (frames.length < 2) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "VIDEO"].includes(el.tagName))) return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      const d = e.key === "ArrowRight" ? 1 : -1;
      selectFrame((selected + d + frames.length) % frames.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [frames.length, selected, selectFrame]);

  // Jump the video to an analyzed frame that wasn't picked.
  const seek = useCallback((t: number) => {
    const v = videoRef.current;
    if (!v) return;
    try {
      v.currentTime = t;
    } catch {
      /* seek before metadata is loaded — ignored */
    }
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const f = e.dataTransfer.files[0];
      if (f) start(f);
    },
    [start],
  );

  function reset() {
    setFile(null);
    setVideoUrl(null);
    setFrames([]);
    setSampled([]);
    setSelected(0);
    setError(null);
    setElapsed(null);
    setPreference(null);
    setSample(false);
  }

  function downloadFrame(i: number) {
    const f = frames[i];
    if (!f) return;
    const a = document.createElement("a");
    a.href = frameSrc(f);
    a.download = `frame_${i + 1}.jpg`;
    a.click();
  }

  function editItem(i: number): PreviewItem {
    const f = frames[i];
    return {
      url: frameSrc(f),
      label: f.label || "Moment",
      sceneLabel: f.scene?.label,
      sublabel: ts(f.timestamp),
      rank: i + 1,
      reason: f.reason,
      downloadName: `frame_${i + 1}.jpg`,
    };
  }

  const current = frames[selected] ?? null;
  const duration = frames[0]?.duration;
  const analyzed = frames[0]?.analyzed;

  return (
    <div className="kadr-app min-h-screen bg-ink text-bone">
      <header className="sticky top-0 z-30 border-b border-bone/10 bg-ink/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <button onClick={onBack} className="border-0 bg-transparent p-0" aria-label="Back to home">
            <KadrWordmark size={18} />
          </button>
          {(file || sample) && (
            <button
              onClick={reset}
              className="flex items-center gap-1.5 rounded-full border border-bone/15 bg-transparent px-3 py-1.5 text-xs text-bone/70 transition hover:border-bone/35 hover:text-bone"
            >
              <RotateCcw size={12} /> New video
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10">
        {!file && !sample ? (
          <div className="mx-auto mt-4 w-full max-w-2xl">
            <motion.div
              initial={{ opacity: 0, y: reduce ? 0 : 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="mb-7 text-center"
            >
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-bone/55">Step 1 of 3</p>
              <h1 className="mt-3 text-4xl font-bold leading-[1.05] tracking-tight md:text-5xl">
                Bring a <span className="kadr-accent text-electric">clip.</span>
              </h1>
            </motion.div>
            <motion.button
              onClick={() => fileInput.current?.click()}
              onDrop={(e) => {
                setHot(false);
                onDrop(e);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setHot(true);
              }}
              onDragLeave={() => setHot(false)}
              onPointerEnter={() => setHot(true)}
              onPointerLeave={() => setHot(false)}
              onFocus={() => setHot(true)}
              onBlur={() => setHot(false)}
              initial={{ opacity: 0, y: reduce ? 0 : 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1], delay: 0.08 }}
              className={`group flex min-h-[300px] w-full flex-col items-center justify-center gap-3 rounded-3xl border border-dashed px-8 py-8 text-center text-bone transition duration-300 ${hot ? "border-electric/60 bg-electric/[0.05] shadow-xl shadow-electric/10" : "border-bone/20 bg-white/60"}`}
            >
              <FrameStack mode="hover" active={hot} className="-mb-2 w-44" />
              <div>
                <p className="text-xl font-semibold tracking-tight">Drop a video here</p>
                <p className="mt-1 text-sm text-bone/65">
                  Kadr ranks the best moments and explains each pick.
                </p>
              </div>
              <span className="mt-2 rounded-full bg-ember px-5 py-2.5 text-sm font-semibold text-ink transition group-hover:bg-[#26262B]">
                Choose a video
              </span>
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-bone/50">MP4, MOV or WebM · up to 31 MB</span>
              <input
                ref={fileInput}
                type="file"
                accept="video/*"
                hidden
                onChange={(e) => e.target.files?.[0] && start(e.target.files[0])}
              />
            </motion.button>

            <div className="mt-3 flex items-center justify-between rounded-2xl border border-bone/10 bg-ash px-5 py-4">
              <div>
                <p className="text-sm font-semibold text-bone/85">How many frames?</p>
                <p className="mt-1 text-sm text-bone/65">Kadr returns up to this many, and never pads with near-duplicates.</p>
              </div>
              <select
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="rounded-lg border border-bone/15 bg-white px-3 py-2 text-sm text-bone"
              >
                {[3, 5, 8, 12].map((n) => (
                  <option key={n} value={n}>up to {n}</option>
                ))}
              </select>
            </div>

            {/* Instant, backend-free demo — always fast, even on a cold server. */}
            <div className="mt-4 flex flex-col items-center gap-2 text-center">
              <span className="text-xs text-bone/45">or</span>
              <button
                onClick={loadSample}
                className="flex items-center gap-2 rounded-full border border-electric/40 bg-electric/[0.08] px-5 py-2.5 text-sm font-medium text-electric transition hover:bg-electric/[0.15]"
              >
                <Sparkles size={14} /> Try a sample clip
              </button>
              <span className="text-xs text-bone/45">
                A pre-analyzed example. No upload, no waiting.
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Analysis header */}
            <div>
              <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Your best <span className="kadr-accent text-electric">frames</span></h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-bone/60">
                {file && <span className="max-w-[26ch] truncate font-medium text-bone/85">{file.name}</span>}
                {sample && (
                  <span className="flex items-center gap-2">
                    <span className="max-w-[26ch] truncate font-medium text-bone/85">{SAMPLE_TITLE}</span>
                    <span className="rounded-full bg-electric/15 px-2 py-0.5 text-[11px] font-semibold text-electric">
                      Sample
                    </span>
                  </span>
                )}
                {duration != null && <span>{ts(duration)}</span>}
                {frames.length > 0 && <span><span className="text-bone/85">{frames.length}</span> best {frames.length === 1 ? "frame" : "frames"}</span>}
                {analyzed != null && <span>{analyzed} frames analyzed</span>}
                {elapsed != null && <span>in {elapsed.toFixed(1)}s</span>}
                {running && frames.length === 0 && <span>Analyzing…</span>}
                {frames.length > 0 && (
                  <a
                    href="#ask-kadr"
                    className="flex items-center gap-1.5 rounded-full border border-electric/40 bg-electric/[0.08] px-2.5 py-0.5 text-[11px] font-semibold text-electric no-underline lg:hidden"
                  >
                    <MessageCircle size={11} /> Ask Kadr
                  </a>
                )}
                {preference && (
                  <span className="max-w-[40ch] truncate rounded-full bg-electric/15 px-2 py-0.5 text-[11px] font-semibold text-electric">
                    Ranked for: {preference}
                  </span>
                )}
              </div>
            </div>

            {/* Desktop: video, filmstrip and frame analysis on the left; best frames
                and Ask Kadr on the right. On a phone they stack as video, best
                frames, analysis, chat. */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
              <div className="order-1 space-y-3 lg:col-start-1 lg:row-start-1">
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-bone/60">
                  {sample ? "Selected frame" : "Source video"}
                </p>
                {videoUrl && (
                  <div className="relative mx-auto w-fit max-w-full overflow-hidden rounded-2xl border border-bone/10 bg-black">
                    <video
                      ref={videoRef}
                      src={videoUrl}
                      controls
                      // Fill the column for landscape, but cap height so a vertical
                      // clip doesn't become a giant tower; both maxes preserve aspect.
                      className="block max-h-[70vh] max-w-full"
                    />
                    {/* Kadr reading through the clip while the analysis runs */}
                    {running && <span className="kadr-scan" />}
                  </div>
                )}
                {sample && current && (
                  <div className="relative">
                    <img
                      src={frameSrc(current)}
                      alt={current.label || "Selected frame"}
                      className="mx-auto block max-h-[70vh] max-w-full rounded-2xl border border-bone/10 bg-black"
                    />
                    <span className="absolute left-3 top-3 rounded-full bg-ink/80 px-2.5 py-1 text-[11px] font-semibold text-electric backdrop-blur">
                      Sample · frame #{selected + 1}
                    </span>
                    <p className="mt-2 text-xs text-bone/50">
                      Pre-analyzed demo. Select any ranked frame to inspect it, or upload your own video for a live analysis.
                    </p>
                  </div>
                )}
                {sampled.length > 0 && (
                  <Filmstrip sampled={sampled} selected={selected} onSelect={selectFrame} onSeek={seek} />
                )}
                {running && (
                  <div className="rounded-2xl border border-bone/10 bg-ash px-4 py-4">
                    <div className="flex items-center gap-2 text-sm font-medium text-bone/85">
                      <FrameStack mode="loop" className="-my-4 -ml-2 w-20 shrink-0" />
                      {waking ? "Starting the Kadr server…" : `${STAGES[stage]}…`}
                    </div>
                    {waking ? (
                      <p className="mt-2 text-xs text-bone/60">
                        The server sleeps when idle, so the first run can take a little longer.
                      </p>
                    ) : (
                      <>
                        <div className="mt-3 flex gap-1.5">
                          {STAGES.map((_, i) => (
                            <span
                              key={i}
                              className={`h-1 flex-1 rounded-full transition-colors duration-500 ${i <= stage ? "bg-electric" : "bg-bone/15"}`}
                            />
                          ))}
                        </div>
                        <p className="mt-2 text-xs text-bone/60">
                          Scoring sharpness, composition, faces, and distinct moments.
                        </p>
                      </>
                    )}
                  </div>
                )}
                {error && (
                  <div className="flex items-center justify-between gap-4 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
                    <span>{error}</span>
                    {file && !running && (
                      <button
                        onClick={() => analyze(file, preference ?? undefined)}
                        className="flex shrink-0 items-center gap-1.5 rounded-full border border-red-300 bg-transparent px-3 py-1.5 text-xs font-medium text-red-700 transition hover:border-red-500 hover:text-red-900"
                      >
                        <RotateCcw size={12} /> Retry
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="contents lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:block lg:space-y-4">
                <div className="order-2 space-y-4">
                <RankedFrames
                  frames={frames}
                  selected={selected}
                  loading={running}
                  onSelect={selectFrame}
                  onDownload={downloadFrame}
                />
                {/* The filmstrip (left) covers the same ground when the backend sends it. */}
                {frames.length > 0 && sampled.length === 0 && (
                  <SelectionTimeline frames={frames} selected={selected} onSelect={selectFrame} />
                )}
                </div>
                {frames.length > 0 && (
                  <motion.div
                    id="ask-kadr"
                    key={`chat-${resultId}`}
                    initial={{ opacity: 0, y: reduce ? 0 : 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, ease: EASE, delay: 0.35 }}
                    className="order-4 scroll-mt-24"
                  >
                    <AskKadr
                      key={resultId}
                      frames={frames}
                      selected={selected}
                      onSelect={selectFrame}
                      onRerank={file && !running ? (pref) => analyze(file, pref) : undefined}
                    />
                  </motion.div>
                )}
              </div>

              {frames.length > 0 && (
                <motion.div
                  key={`analysis-${resultId}`}
                  initial={{ opacity: 0, y: reduce ? 0 : 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, ease: EASE, delay: 0.2 }}
                  className="order-3 lg:col-start-1 lg:row-start-2"
                >
                  <FrameAnalysis
                    frame={current}
                    rank={selected + 1}
                    total={frames.length}
                    onDownload={() => downloadFrame(selected)}
                    onEdit={() => setEditor(editItem(selected))}
                  />
                </motion.div>
              )}
            </div>
          </div>
        )}
      </main>

      <AnimatePresence>
        {editor && <AssetLightbox item={editor} onClose={() => setEditor(null)} />}
      </AnimatePresence>
    </div>
  );
}
