"""Ask Kadr: answer a question about an already-analyzed set of ranked frames.

The backend is stateless, so the client sends everything the model needs with
each question: the ranked frames (small thumbnails plus the analysis text and
the measured metrics) and the recent conversation. No video is re-uploaded.
"""
import io
import json
import base64

from PIL import Image
from google.genai import types

import frames as frames_mod

MAX_FRAMES = 24        # mirrors frames.MAX_COUNT
MAX_QUESTION = 500     # characters
MAX_HISTORY = 8        # most recent turns kept
MAX_TURN_CHARS = 1200
MAX_RERANK = 200

CHAT_PROMPT = """You are Kadr, an assistant that helps someone choose the best frame from their video.
Above are the frames Kadr already ranked for this clip, best first. Each has a rank (#1 is the top pick), its timestamp, Kadr's reason, and measured metrics computed from the pixels (sharpness 0-100 relative to this clip, exposure as mean brightness 0-255, distinctness 0-100).

Rules:
- Answer only from what is visible in these frames and the data listed with them. You have not seen the rest of the video.
- Refer to frames by rank, like #2. Never invent a frame that is not listed.
- The only numbers you may quote are the measured metrics given. Do not make up scores or percentages.
- Be direct and brief: two to four sentences, plain text, no markdown.
- If none of the ranked frames fits what the user wants, say so plainly.
{rerank_rule}

Return ONLY valid JSON:
{{
  "answer": "<your reply>",
  "frames": [<ranks of the frames your reply is about, most relevant first, at most 3>],
  "rerank": <{rerank_type}>
}}"""

RERANK_ON = (
    "- If the user is asking for a different kind of frame than the ones ranked "
    "(a mood, expression, subject, or purpose), also set \"rerank\" to a short "
    "preference phrase Kadr can use to re-rank the clip, for example \"smiling, "
    "looking at the camera\". Otherwise set it to null."
)
RERANK_OFF = "- Always set \"rerank\" to null."


def _thumb_bytes(image_b64: str):
    """Decode a client-sent frame and re-encode it as a small JPEG. Returns
    None for anything that isn't a readable image, so a bad thumbnail degrades
    to a text-only frame instead of failing the whole question."""
    try:
        raw = base64.b64decode(image_b64.split(",", 1)[-1], validate=False)
        Image.open(io.BytesIO(raw)).verify()
        return frames_mod._thumb(raw)
    except Exception:
        return None


def _describe(rank: int, f: dict) -> str:
    parts = [f"[Frame #{rank}"]
    ts = f.get("timestamp")
    if isinstance(ts, (int, float)):
        parts.append(f" at {ts:.1f}s")
    parts.append("]")
    lines = ["".join(parts)]
    scene = (f.get("scene") or "").strip()
    if scene:
        lines.append(f"Scene: {scene[:120]}")
    reason = (f.get("reason") or "").strip()
    if reason:
        lines.append(f"Kadr's reason: {reason[:400]}")
    m = f.get("metrics") or {}
    measured = [
        f"{label} {m[key]}{unit}"
        for key, label, unit in (
            ("sharpness", "sharpness", "/100"),
            ("exposure", "exposure", "/255"),
            ("uniqueness", "distinctness", "/100"),
        )
        if isinstance(m.get(key), (int, float))
    ]
    if measured:
        lines.append("Measured: " + ", ".join(measured))
    evidence = [str(e)[:120] for e in (f.get("evidence") or [])[:4]]
    if evidence:
        lines.append("Evidence: " + "; ".join(evidence))
    return "\n".join(lines)


def _parse(raw: str) -> dict:
    raw = (raw or "").strip()
    if raw.startswith("```"):
        raw = raw.split("```")[1]
        if raw.startswith("json"):
            raw = raw[4:]
    return json.loads(raw.strip())


def answer_question(question: str, frames: list[dict], history: list[dict] = None,
                    can_rerank: bool = True) -> dict:
    """Answer `question` about `frames` (ranked best-first). Returns
    {"answer": str, "frames": [rank, ...], "rerank": str | None}."""
    question = (question or "").strip()[:MAX_QUESTION]
    if not question:
        raise ValueError("Ask a question about your frames.")
    frames = (frames or [])[:MAX_FRAMES]
    if not frames:
        raise ValueError("There are no analyzed frames to ask about yet.")

    contents = []
    for rank, f in enumerate(frames, start=1):
        contents.append(types.Part.from_text(text=_describe(rank, f)))
        thumb = _thumb_bytes(f["image_b64"]) if f.get("image_b64") else None
        if thumb:
            contents.append(types.Part.from_bytes(data=thumb, mime_type="image/jpeg"))

    contents.append(types.Part.from_text(text=CHAT_PROMPT.format(
        rerank_rule=RERANK_ON if can_rerank else RERANK_OFF,
        rerank_type="string or null" if can_rerank else "null",
    )))

    turns = []
    for turn in (history or [])[-MAX_HISTORY:]:
        text = str(turn.get("text") or "").strip()[:MAX_TURN_CHARS]
        if text:
            who = "Kadr" if turn.get("role") == "assistant" else "User"
            turns.append(f"{who}: {text}")
    if turns:
        contents.append(types.Part.from_text(text="Conversation so far:\n" + "\n".join(turns)))
    contents.append(types.Part.from_text(text=f"User: {question}"))

    response = frames_mod.get_client().models.generate_content(
        model="gemini-2.5-flash",
        contents=contents,
        config=types.GenerateContentConfig(
            temperature=0.3, response_mime_type="application/json",
        ),
    )

    try:
        result = _parse(response.text)
        if not isinstance(result, dict):
            raise ValueError("not an object")
    except Exception:
        raise RuntimeError("Kadr couldn't put together an answer. Try asking again.")

    answer = str(result.get("answer") or "").strip()
    if not answer:
        raise RuntimeError("Kadr couldn't put together an answer. Try asking again.")

    # Keep only ranks that exist, in the order given, without repeats.
    ranks = []
    for r in result.get("frames") or []:
        if isinstance(r, bool) or not isinstance(r, (int, float)) or int(r) != r:
            continue
        r = int(r)
        if 1 <= r <= len(frames) and r not in ranks:
            ranks.append(r)

    rerank = result.get("rerank") if can_rerank else None
    rerank = rerank.strip()[:MAX_RERANK] if isinstance(rerank, str) else None

    return {"answer": answer, "frames": ranks[:3], "rerank": rerank or None}
