# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

**Kadr** — a "Best Frame Intelligence" tool. Upload a video; the backend samples frames, Gemini ranks the strongest moments and explains why, and the frontend presents the ranked frames with an inline analysis panel. The single-purpose **best-frames flow is the product**; the older "asset pack" generators (stickers, thumbnail, story, expand/resize) still exist in code but are hidden from the primary UI behind feature flags.

## Commands

System dependency: **ffmpeg** must be on PATH (frame extraction shells out to `ffmpeg`/`ffprobe`).

Backend (`backend/`, FastAPI, Python 3.11/3.12):
```bash
cd backend && python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # then set GEMINI_API_KEY
uvicorn main:app --reload --port 8000
python -m py_compile frames.py   # quick syntax check (no test runner configured)
python test_expand.py            # offline geometry test for expand.py (Gemini mocked)
python test_frames.py            # offline frame-pipeline test (synthetic ffmpeg clip + Gemini mocked)
python test_chat.py              # offline Ask Kadr test (Gemini mocked)
```
All `test_*.py` are plain scripts (no pytest) that mock the Gemini call and **run without a `GEMINI_API_KEY`** — they are the only pre-deploy signal available in a sandbox that can't reach the live app. Run `test_frames.py` after any change to `frames.py`, and `test_chat.py` after any change to `chat.py`.

Frontend (`frontend/`, React + TS + Vite + Tailwind):
```bash
cd frontend && npm install
npm run dev        # http://localhost:5173
npm run build      # tsc -b && vite build  (this is the typecheck+build gate — must pass)
npm run lint       # eslint . (baseline currently has ~6 pre-existing errors; don't add new ones)
```

Both together: `./start.sh` (expects `backend/.venv` + `backend/.env`). Frontend talks to the backend via `VITE_API_URL` (see below).

## Architecture

**Backend** — `main.py` exposes `/health`, `/best-frames` (primary), `/chat` (Ask Kadr), and the dormant `/asset-pack` (streaming), `/sticker`, `/reframe`, `/expand`. The core is `frames.py::analyze_video` (`extract_best_frames` is a thin wrapper returning only the picks, kept for `asset_pack.py`):
1. `ffmpeg` decodes the whole video once and samples up to `SAMPLE_FRAMES` (16) evenly, scaled to ≤1280px (single decode pass — per-timestamp seeking is deliberately avoided because it fails on many phone videos: non-zero start PTS, sparse keyframes → "no packets received"). `pick_video_stream` skips attached cover-art streams.
2. Each sampled frame is downscaled to a ~512px thumbnail (`_thumb`) and sent to `gemini-2.5-flash`, which groups scenes and scores frames in one call. Full-resolution frame bytes are kept separately for display + metrics.
3. `_select_diverse` picks the top `count` across scenes (round-robin + aHash near-duplicate dedup).
4. Deterministic, pixel-computed metrics are attached (`_cv_metrics`: variance-of-Laplacian sharpness + mean-luminance exposure, **pure Pillow, no numpy/opencv**), plus aHash `uniqueness`, grounded `evidence[]` bullets, and `duration`/`analyzed`. Full-resolution frames are returned as base64.
5. A `sampled` list is returned alongside `frames`: every analyzed frame in time order as a ≤240px thumbnail, with measured sharpness (computed on the 512px model thumbnail, normalized across all analyzed frames, so not the same scale as a pick's `metrics.sharpness`) and the `rank` of the pick taken from it, if any. It feeds the filmstrip. Sharpness is min-max normalized across the returned set but **floored at `SHARPNESS_FLOOR` (15)** so the least-sharp good frame never renders as a bare 0.

**Ask Kadr** (`chat.py::answer_question`, `POST /chat`, JSON) answers questions about an already-ranked result. The backend keeps no state, so the client sends the ranked frames with every question (a ≤512px thumbnail each, built in the browser by `frameThumb`, plus reason / scene / measured metrics / evidence) and the last few turns; the video is never re-uploaded. Gemini returns `{answer, frames, rerank}`: `frames` are 1-based ranks (validated against the set, unknown ones dropped) and `rerank` is an optional preference phrase. It reuses `frames.get_client()`.

`sticker.py` / `reframe.py` / `expand.py` / `asset_pack.py` are the older generative features — preserved, not part of the primary flow.

**Gemini client is lazy.** Every module that talks to Gemini (`frames`, `expand`, `sticker`, `reframe`) builds its client via a `get_client()` accessor, **not** at import time. This is load-bearing: `genai.Client(api_key=...)` raises `ValueError` when the key is missing, and `main.py` imports all four modules at startup — so an eager client would crash the whole app on boot (taking `/health` down with a persistent 503) whenever `GEMINI_API_KEY` is absent. Keep new Gemini usage behind `get_client()`; never construct a client at module scope.

**Frontend** — `NoirLanding.tsx` (marketing) → `AssetPackApp.tsx` (the app; the name is legacy — it is now the frames-only "Best frame analysis" screen). `AssetPackApp` is a **two-pane inspector**: left = `<video>` + `SelectionTimeline` + `FrameAnalysis`; right = `RankedFrames` grid. A single `selected` index plus `videoRef` bind everything — clicking a card or a timeline marker seeks the video and updates the analysis panel. It calls `getBestFrames` (in `api.ts`) after `waitForServer()` (a graceful cold-start wait that shows "Starting the Kadr server…"). `Filmstrip.tsx` sits under the video for live results: every analyzed frame with a measured-sharpness bar, picks marked with their rank; clicking a pick selects it, clicking any other frame seeks the video. The sample demo has no `sampled` data (only its six picks exist as images), so it falls back to `SelectionTimeline`; don't fabricate a filmstrip for it. `RankedFrames` sizes its cards to the clip's real aspect ratio (read off the first frame, clamped 3:4 to 16:9). `AskKadr.tsx` is the chat panel under the analysis: answers carry the "AI interpretation" label, referenced frames render as chips that call the same `selectFrame`, and a `rerank` suggestion becomes a "Re-rank for …" button that re-runs `analyze(file, preference)` (the `prompt` field of `/best-frames`). Re-rank needs the uploaded file, so it is not offered in the sample demo. The panel is keyed on `resultId`, so every new result set starts a fresh conversation. `AssetPackGrid.tsx` and `ProcessingTimeline.tsx` are the dormant asset-pack UI.

`api.ts` holds the single backend base URL (`VITE_API_URL` env override, falling back to the Render host), the `BestFrame` type, and `frameSrc()`. `features.ts` has the flags: `ASSET_GENERATION` (false — hides stickers/thumbnail/story + the ZIP export) and `FRAME_EDITOR` (Expand/Resize in the lightbox; `AssetLightbox.tsx` also gates Expand behind `EXPAND_ENABLED`).

**A frame's image source is resolved through `frameSrc(f)`**, not `f.image_b64` directly: live results carry `image_b64` (base64 from the backend), while the sample demo carries `imageUrl` (a static asset URL). Any new place that renders a frame must use `frameSrc` so both paths work.

**Instant sample demo** — the "Try a sample clip" button (`AssetPackApp.loadSample`) renders a pre-analyzed reel from `sampleData.ts` (`SAMPLE_FRAMES`) with **no backend call**, so the portfolio link always shows an impressive result even when the free backend is cold. Its `imageUrl`s point at `public/screenshots/v02-*.jpg`. Sample mode has no video, so the selected frame is shown as the left-hand hero. The sample's `metrics` are **genuinely measured** (computed offline with the backend's own Pillow algorithm on those exact images) — see the honesty rule below; regenerate them if the images change, don't hand-write numbers.

## Non-obvious gotchas

- **Tailwind preflight is disabled** (`tailwind.config.js` → `corePlugins.preflight: false`). Browser default styles are NOT reset: native `<button>` elements render a stray border unless you add `border-0`/inline `border:none`, and `border-*` width utilities only draw if a border style is present.
- **The theme is light**, driven by semantic tokens, not raw colors: `ink` = white canvas (and text-on-accent), `ash` = light card, `bone` = dark body text/borders, `ember` = near-black CTA accent, `electric` (#2E6BFF) = the single signature color, reserved for ranking (logo, `#1` badge, metric bars, selected states). Prefer these tokens over hardcoded `white`/`black`.
- **Measured-vs-AI honesty is a hard design rule.** Only deterministically-computed values (the Pillow `metrics`) may be shown as numbers under "Measured metrics." Gemini's outputs — the `reason` and the `scores` (sharpness/face/composition) — are subjective judgments; label them "AI interpretation" and never render them as precise numeric scores. The overall score is surfaced as a **rank** (`#1`/`#2`), never a raw 0–100. This applies to the sample demo too: its measured metrics are real measurements of the sample images, never invented.

## Brand and motion (frontend)

- **Logo:** the "Frame K" mark in `frontend/src/components/Brand.tsx` (a viewfinder bracket plus the electric chevron); `frontend/public/favicon.svg` is the same mark on a dark tile. Change both together.
- **3D mark:** `components/brand/FrameStack.tsx` draws a stack of slide mounts that fans open while one frame lifts out. It is pre-rendered in Blender to two sprite sheets in `public/brand/` (`frame-stack.webp`, 6x6 at 440 px, and `frame-stack-hd.webp`, 5x5 at 800 px, used by the landing hero via the `hd` prop), so there is no 3D library at runtime. Sources and the commands to re-render are in `frontend/brand/` (`frame_stack.py`, `build_sheet.py`). Modes: `pointer` (landing hero), `hover` (upload dropzone), `loop` (while analyzing).
- **Results layout:** on desktop the left column is video, filmstrip and frame analysis; the right column is Best Frames and Ask Kadr. On a phone they stack as video, best frames, analysis, chat (CSS `order`, see `AssetPackApp.tsx`). Left/right arrow keys step through the picks.
- **Type and color:** Geist for text, Geist Mono for the small uppercase labels and timecodes, and Instrument Serif italic for one accent word per heading (class `kadr-accent`, never body text). Canvas is warm paper (`ink` #FAFAF8), panels `ash`, one accent (`electric`); the example band and closing call to action are dark (`ember`) for contrast.
- **Motion rules:** framer-motion with the `k-ease` curve; every animation respects `prefers-reduced-motion`. framer-motion owns `transform` on a `motion.*` element, so never centre one with a Tailwind `translate` class (that was the cause of the old hero caption overflowing).
- **Copy:** no em-dashes in visible text, and no orphan words (a single word alone on the last line). `assetpack.css` sets `text-wrap: balance` on all text blocks inside `.kadr-app`; avoid hyphenated words at the end of short labels, since a line can still break at the hyphen. The upload limit (31 MB, from Cloud Run's 32 MiB request cap) is stated on the upload screen and enforced in `AssetPackApp.tsx`.

## Deploy

- **Frontend → Vercel** (production = `main`). Auto-deploys on push to `main`. `VITE_API_URL` in the Vercel project's env vars is the backend the live site talks to; without it the code falls back to the Render host. **That env var is the source of truth for where production's backend is** — the backend has moved several times (Railway → Render → Azure App Service), so check it before assuming a host.
- **Backend → Google Cloud Run** via `deploy/cloud-run.sh PROJECT_ID [REGION]`, run from the repo root in Cloud Shell (same pattern as the AuditPilot repo). It builds `backend/Dockerfile` with Cloud Build, keeps `GEMINI_API_KEY` in Secret Manager (secret `gemini-api-key`, shared with AuditPilot when both are in one project), deploys service `kadr-api`, and prints the URL to put in `VITE_API_URL`. Nothing deploys the backend automatically: **after a backend change is merged, re-run the script.**
  - It asks before creating a service that doesn't exist yet. If Kadr already runs under another name, pass `SERVICE=<name>` or a second service is created.
  - If an existing service has `GEMINI_API_KEY` set as a plain env var, the deploy fails on the variable's type; remove that env var from the service once, then re-run.
  - Cloud Run rejects request bodies over **32 MiB**, so larger videos fail before reaching the app.
  - `backend/.gcloudignore` keeps `.env` out of the upload; keep it in step with `.dockerignore`.
- **Earlier hosts, still in the repo:** `render.yaml` (free Render service `kadr-api.onrender.com`, auto-deploy off, 0.1 CPU / 512 MB, ~50s cold start, pinged by `.github/workflows/keep-alive.yml`), `railway.json` / `Procfile` / `nixpacks.toml` (Railway, dead), and `.github/workflows/deploy-azure.yml` + `docs/DEPLOY_AZURE.md` (Azure App Service; manual-only since its deploy step started failing).
- CORS in `main.py` allows `*.vercel.app`, `kadr.world` and localhost; a new frontend origin has to be added there.
- With the lazy Gemini client, a missing key keeps `/health` green but analysis fails, so confirm the key after touching the service.

## Working agreement

- Develop on a feature branch and open a PR to `main` (don't push to `main` directly).
- After a backend change is merged, remind the human to redeploy the backend (`deploy/cloud-run.sh`, or Manual Deploy if production still points at Render).
