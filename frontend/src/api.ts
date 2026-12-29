// Backend base URL. Override per-deploy by setting VITE_API_URL in the
// frontend's env — no code change needed to move the backend. Falls back to the
// live Cloud Run backend so production and preview deployments work even if the
// env var isn't set at build time.
const API = (
  (import.meta.env.VITE_API_URL as string | undefined) ||
  "https://kadr-api-841041801135.us-east1.run.app"
).replace(/\/+$/, "");

// Is the backend reachable? Used to fail fast with a clear message before
// uploading a whole video to a server that's offline or still starting up.
export async function checkHealth(timeoutMs = 8000): Promise<boolean> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    const res = await fetch(`${API}/health`, { signal: ctrl.signal });
    clearTimeout(t);
    return res.ok;
  } catch {
    return false;
  }
}

// Poll /health until the server answers, up to `maxMs`. The free backend spins
// down when idle and cold-starts in ~50s, so the first request should wait it
// out (with a "waking up" message) rather than fail immediately.
export async function waitForServer(maxMs = 75000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    if (await checkHealth(8000)) return true;
    await new Promise((r) => setTimeout(r, 2000));
  }
  return false;
}

// fetch() rejects with a TypeError when the request never reaches the server
// (offline, DNS/TLS failure, CORS block, connection dropped) — as opposed to an
// HTTP error status, which resolves normally. Lets us show a connection-specific
// message instead of the browser's cryptic "Load failed".
export function isConnectionError(err: unknown): boolean {
  return err instanceof TypeError;
}

export interface FrameScores {
  sharpness: number | null;
  face: number | null;
  composition: number | null;
}

export interface FrameScene {
  index: number;
  label: string;
  start: number | null;
  end: number | null;
}

// Deterministic, pixel-computed metrics (pure Pillow on the backend).
export interface FrameMetrics {
  sharpness: number;    // 0-100, relative to the other frames in this clip
  sharpnessRaw: number; // raw variance-of-Laplacian
  exposure: number;     // mean luminance, 0-255
  uniqueness: number;   // 0-100 distinctness from the other picks
}

export interface BestFrame {
  timestamp: number;
  reason: string;
  image_b64?: string;    // full-res JPEG from the backend (live analysis)
  imageUrl?: string;     // pre-baked asset URL (sample demo) — used in place of image_b64
  score?: number | null;
  scores?: FrameScores;
  scene?: FrameScene;
  label?: string;
  duration?: number; // total video length (s); optional — absent on older responses
  analyzed?: number; // frames sampled + scored; optional
  metrics?: FrameMetrics; // deterministic CV metrics; optional
  evidence?: string[];    // grounded, measured evidence bullets; optional
}

// Resolve a frame's displayable image source: a pre-baked asset URL (sample
// demo) if present, otherwise the base64 JPEG returned by live analysis.
export function frameSrc(f: BestFrame): string {
  return f.imageUrl ?? `data:image/jpeg;base64,${f.image_b64 ?? ""}`;
}

// One frame Kadr analyzed (picked or not), for the filmstrip.
export interface SampledFrame {
  timestamp: number;
  image_b64: string;   // small JPEG thumbnail
  sharpness: number;   // measured, 0-100 relative to the other analyzed frames
  rank: number | null; // 1-based rank if this frame was picked
}

export interface Analysis {
  frames: BestFrame[];
  sampled: SampledFrame[]; // empty when the backend predates the filmstrip
}

export async function getBestFrames(
  file: File,
  prompt?: string,
  count?: number,
): Promise<Analysis> {
  const form = new FormData();
  form.append("file", file);
  if (prompt) form.append("prompt", prompt);
  if (count != null) form.append("count", String(count));

  const res = await fetch(`${API}/best-frames`, {
    method: "POST",
    body: form,
  });

  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Frame extraction failed");
  }

  const data = await res.json();
  return { frames: data.frames, sampled: data.sampled ?? [] };
}

// ── Ask Kadr ────────────────────────────────────────────────────────────────

export interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

export interface ChatReply {
  answer: string;
  frames: number[];      // ranks (1-based) the answer refers to
  rerank: string | null; // a preference Kadr suggests re-ranking the clip with
}

// A small JPEG (base64, no data: prefix) of a frame for the chat model. Works
// for both live results (data URL) and the sample demo (same-origin asset URL).
// Resolves to undefined if the image can't be read, so the question still goes
// out with the frame's text analysis.
export function frameThumb(f: BestFrame, maxSide = 512): Promise<string | undefined> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * k));
        c.height = Math.max(1, Math.round(img.naturalHeight * k));
        c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", 0.8).split(",")[1]);
      } catch {
        resolve(undefined);
      }
    };
    img.onerror = () => resolve(undefined);
    img.src = frameSrc(f);
  });
}

// Ask a question about the ranked frames. The backend keeps no state, so every
// call carries the frames (thumbnails + analysis) and the recent conversation.
export async function askKadr(
  question: string,
  frames: BestFrame[],
  thumbs: (string | undefined)[],
  history: ChatTurn[],
  canRerank: boolean,
): Promise<ChatReply> {
  const res = await fetch(`${API}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      question,
      history,
      can_rerank: canRerank,
      frames: frames.map((f, i) => ({
        timestamp: f.timestamp,
        reason: f.reason,
        scene: f.scene?.label,
        metrics: f.metrics,
        evidence: f.evidence,
        image_b64: thumbs[i],
      })),
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(typeof err?.detail === "string" ? err.detail : "Kadr couldn't answer that.");
  }
  return res.json();
}

export interface PackAsset {
  kind: "thumbnail" | "story" | "sticker";
  aspect?: string;
  image_b64: string;
  mime: string;
  timestamp?: number;
  label?: string;
}

export type AssetPackEvent =
  | { type: "status"; stage: string; message: string }
  | { type: "frames"; frames: BestFrame[] }
  | { type: "asset"; asset: PackAsset }
  | { type: "asset_error"; kind: string; message: string }
  | { type: "error"; message: string }
  | { type: "done" };

export interface AssetPackOptions {
  prompt?: string;
  count?: number;
  stickerStyle?: string;
  stickers?: number;
  thumbnails?: number;
  stories?: number;
}

export async function buildAssetPack(
  file: File,
  onEvent: (e: AssetPackEvent) => void,
  opts: AssetPackOptions = {},
): Promise<void> {
  const form = new FormData();
  form.append("file", file);
  if (opts.prompt) form.append("prompt", opts.prompt);
  if (opts.count != null) form.append("count", String(opts.count));
  if (opts.stickerStyle) form.append("sticker_style", opts.stickerStyle);
  if (opts.stickers != null) form.append("stickers", String(opts.stickers));
  if (opts.thumbnails != null) form.append("thumbnails", String(opts.thumbnails));
  if (opts.stories != null) form.append("stories", String(opts.stories));

  const res = await fetch(`${API}/asset-pack`, { method: "POST", body: form });
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.detail || "Asset pack failed");
  }

  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      const raw = line.slice(6).trim();
      if (raw === "[DONE]") return;
      try {
        onEvent(JSON.parse(raw));
      } catch {}
    }
  }
}

export type Aspect = "16:9" | "9:16" | "1:1";

export async function reframe(imageB64: string, aspect: Aspect): Promise<Blob> {
  const bin = atob(imageB64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);

  const form = new FormData();
  form.append("file", new Blob([bytes], { type: "image/jpeg" }), "frame.jpg");
  form.append("aspect", aspect);

  const res = await fetch(`${API}/reframe`, { method: "POST", body: form });
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.detail || "Reframe failed");
  }
  return res.blob();
}

export interface ExpandMargins {
  left?: number;
  right?: number;
  top?: number;
  bottom?: number;
}

function blobToB64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve((r.result as string).split(",")[1]);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

function b64ToBytes(imageB64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(imageB64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

// Preset expand: symmetric to a named aspect ratio.
export async function expandImage(imageB64: string, aspect: string): Promise<string> {
  const form = new FormData();
  form.append("file", new Blob([b64ToBytes(imageB64)], { type: "image/jpeg" }), "frame.jpg");
  form.append("aspect", aspect);

  const res = await fetch(`${API}/expand`, { method: "POST", body: form });
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.detail || "Expand failed");
  }
  return blobToB64(await res.blob());
}

// Free-form expand: extend each side by a fraction of its dimension (drag).
export async function expandMargins(imageB64: string, m: ExpandMargins): Promise<string> {
  const form = new FormData();
  form.append("file", new Blob([b64ToBytes(imageB64)], { type: "image/jpeg" }), "frame.jpg");
  form.append("left", String(m.left ?? 0));
  form.append("right", String(m.right ?? 0));
  form.append("top", String(m.top ?? 0));
  form.append("bottom", String(m.bottom ?? 0));

  const res = await fetch(`${API}/expand`, { method: "POST", body: form });
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.detail || "Expand failed");
  }
  return blobToB64(await res.blob());
}

export const STICKER_STYLES = [
  { id: "cutout", label: "Clean Cutout" },
  { id: "photo", label: "Photo" },
  { id: "cartoon", label: "Cartoon" },
  { id: "3d", label: "3D" },
  { id: "pixel", label: "Pixel art" },
  { id: "oil", label: "Oil paint" },
] as const;

export type StickerStyle = (typeof STICKER_STYLES)[number]["id"];

export async function makeSticker(imageB64: string, style: StickerStyle): Promise<Blob> {
  const bin = atob(imageB64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);

  const form = new FormData();
  form.append("file", new Blob([bytes], { type: "image/jpeg" }), "frame.jpg");
  form.append("style", style);
  form.append("format", "png");

  const res = await fetch(`${API}/sticker`, {
    method: "POST",
    body: form,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.detail || "Sticker generation failed");
  }

  return res.blob();
}
