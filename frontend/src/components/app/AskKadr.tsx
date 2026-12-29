import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { MessageCircle, Send, RotateCcw } from "lucide-react";
import { askKadr, frameThumb, waitForServer, isConnectionError } from "../../api";
import type { BestFrame, ChatTurn } from "../../api";

// Ask Kadr: a chat about the frames already ranked for this clip.
//
// Replies are Gemini's subjective read, so they carry the same "AI
// interpretation" label as the "Why Kadr picked this" panel. Frames an answer
// refers to render as chips that drive the inspector (select + seek). When the
// user wants a kind of frame that isn't in the ranked set, Kadr can suggest a
// preference to re-rank the clip with; that needs the uploaded file, so it is
// only offered for live results, never the sample demo.
interface Message extends ChatTurn {
  frames?: number[];
  rerank?: string | null;
}

const OFFLINE_MSG =
  "Can't reach the Kadr server. It may be offline or starting up. Give it a moment and try again.";

function ts(t?: number) {
  if (t == null) return "";
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function starters(n: number) {
  const list = ["Which frame is best for a profile photo?"];
  if (n > 1) list.push("Why did #2 rank below #1?", "Which one would make the best thumbnail?");
  else list.push("What would make this frame better?");
  return list;
}

export default function AskKadr({
  frames,
  selected,
  onSelect,
  onRerank,
}: {
  frames: BestFrame[];
  selected: number;
  onSelect: (i: number) => void;
  onRerank?: (preference: string) => void; // absent when the clip can't be re-analyzed
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [waking, setWaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const thumbs = useRef<Promise<(string | undefined)[]> | null>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, busy]);

  async function ask(raw: string) {
    const question = raw.trim();
    if (!question || busy) return;
    const history: ChatTurn[] = messages.map(({ role, text }) => ({ role, text }));
    setMessages((m) => [...m, { role: "user", text: question }]);
    setInput("");
    setError(null);
    setFailed(null);
    setBusy(true);
    setWaking(true);
    try {
      // Thumbnails are built once per result set and reused for every question.
      thumbs.current ??= Promise.all(frames.map((f) => frameThumb(f)));
      const [up, t] = await Promise.all([waitForServer(), thumbs.current]);
      setWaking(false);
      if (!up) throw new TypeError("offline");
      const reply = await askKadr(question, frames, t, history, !!onRerank);
      setMessages((m) => [
        ...m,
        { role: "assistant", text: reply.answer, frames: reply.frames, rerank: reply.rerank },
      ]);
    } catch (err: unknown) {
      // Take the unanswered question back out so a retry doesn't send it twice.
      setMessages((m) => m.slice(0, -1));
      setFailed(question);
      setError(
        isConnectionError(err) ? OFFLINE_MSG : (err as Error)?.message || "Something went wrong.",
      );
    } finally {
      setWaking(false);
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-bone/10 bg-ash p-6">
      <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-bone/60">
          <MessageCircle size={13} /> Ask Kadr
        </span>
        <span className="text-[11px] text-bone/50">AI interpretation</span>
      </div>
      <p className="text-sm text-bone/60">
        Ask about the {frames.length === 1 ? "frame" : `${frames.length} frames`} Kadr ranked for this
        clip. Answers are based on these frames, not the whole video.
      </p>

      {messages.length > 0 && (
        <div
          ref={log}
          aria-live="polite"
          className="mt-4 max-h-[420px] space-y-3 overflow-y-auto rounded-xl border border-bone/10 bg-ink p-4"
        >
          {messages.map((m, i) =>
            m.role === "user" ? (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                className="flex justify-end"
              >
                <p className="m-0 max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-ember px-3.5 py-2 text-sm leading-relaxed text-ink">
                  {m.text}
                </p>
              </motion.div>
            ) : (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="max-w-[92%]"
              >
                <p className="m-0 w-fit whitespace-pre-wrap break-words rounded-2xl rounded-bl-md bg-ash px-3.5 py-2 text-sm leading-relaxed text-bone/85">
                  {m.text}
                </p>
                {(m.frames?.length || (m.rerank && onRerank)) && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {m.frames?.map((rank) => {
                      const on = selected === rank - 1;
                      return (
                        <button
                          key={rank}
                          onClick={() => onSelect(rank - 1)}
                          aria-pressed={on}
                          className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums transition ${
                            on
                              ? "border-electric bg-electric text-white"
                              : "border-electric/40 bg-electric/[0.08] text-electric hover:bg-electric/[0.15]"
                          }`}
                        >
                          #{rank}
                          <span className="font-mono font-normal opacity-80">
                            {ts(frames[rank - 1]?.timestamp)}
                          </span>
                        </button>
                      );
                    })}
                    {m.rerank && onRerank && (
                      <button
                        onClick={() => onRerank(m.rerank!)}
                        disabled={busy}
                        className="flex items-center gap-1.5 rounded-full border border-bone/15 bg-transparent px-2.5 py-1 text-[11px] text-bone/75 transition hover:border-bone/35 hover:text-bone disabled:opacity-50"
                      >
                        <RotateCcw size={11} /> Re-rank for “{m.rerank}”
                      </button>
                    )}
                  </div>
                )}
              </motion.div>
            ),
          )}
          {busy && (
            <p className="m-0 flex items-center gap-2 text-xs text-bone/55">
              <span className="kadr-dots" aria-hidden="true"><span /><span /><span /></span>
              {waking ? "Starting the Kadr server…" : "Looking at your frames…"}
            </p>
          )}
        </div>
      )}

      {messages.length === 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {starters(frames.length).map((q) => (
            <button
              key={q}
              onClick={() => ask(q)}
              disabled={busy}
              className="rounded-full border border-bone/15 bg-ink px-3.5 py-1.5 text-xs text-bone/75 transition hover:-translate-y-0.5 hover:border-electric/50 hover:text-bone disabled:opacity-50"
            >
              {q}
            </button>
          ))}
          {busy && (
            <p className="m-0 flex w-full items-center gap-2 text-xs text-bone/55">
              <span className="kadr-dots" aria-hidden="true"><span /><span /><span /></span>
              {waking ? "Starting the Kadr server…" : "Looking at your frames…"}
            </p>
          )}
        </div>
      )}

      {error && (
        <div className="mt-3 flex items-center justify-between gap-4 rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          <span>{error}</span>
          {failed && !busy && (
            <button
              onClick={() => ask(failed)}
              className="flex shrink-0 items-center gap-1.5 rounded-full border border-red-300 bg-transparent px-3 py-1.5 text-xs font-medium text-red-700 transition hover:border-red-500 hover:text-red-900"
            >
              <RotateCcw size={12} /> Retry
            </button>
          )}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
        className="mt-4 flex items-center gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={500}
          placeholder="Ask about your frames…"
          aria-label="Ask Kadr about your frames"
          className="min-w-0 flex-1 rounded-full border border-solid border-bone/15 bg-ink px-4 py-2.5 text-sm text-bone outline-none transition placeholder:text-bone/40 focus:border-bone/40"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          aria-label="Send"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-0 bg-ember text-ink transition hover:bg-[#26262B] disabled:opacity-40"
        >
          <Send size={15} />
        </button>
      </form>
    </div>
  );
}
