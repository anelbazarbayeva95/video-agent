"""Offline test for Ask Kadr (chat.py).

Mocks the Gemini call so the request building and response validation can be
verified without GEMINI_API_KEY: thumbnails are downscaled before upload, the
measured metrics reach the model, and frame references / rerank suggestions
coming back from the model are validated before they reach the client.
Run: python test_chat.py
"""
import io
import sys
import json
import base64
import types as _t
from unittest import mock

from PIL import Image

import chat
import frames


def _jpeg_b64(size=(1280, 720), color=(40, 90, 200)) -> str:
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, format="JPEG")
    return base64.b64encode(buf.getvalue()).decode()


def _frame(ts, **extra):
    return {
        "timestamp": ts, "reason": "clear, well lit", "scene": "studio",
        "metrics": {"sharpness": 88, "exposure": 131, "uniqueness": 62},
        "evidence": ["Sharpest of the selected frames"],
        "image_b64": _jpeg_b64(), **extra,
    }


def _fake(reply, seen):
    def _fn(model, contents, config=None):
        for part in contents:
            data = getattr(part, "inline_data", None)
            if data is not None and getattr(data, "data", None):
                seen["sizes"].append(Image.open(io.BytesIO(data.data)).size)
            if getattr(part, "text", None):
                seen["text"].append(part.text)
        return _t.SimpleNamespace(text=reply if isinstance(reply, str) else json.dumps(reply))
    return _t.SimpleNamespace(models=_t.SimpleNamespace(generate_content=_fn))


def _ask(reply, question="Which is best for a profile photo?", fr=None, **kw):
    seen = {"sizes": [], "text": []}
    fr = fr if fr is not None else [_frame(1.0), _frame(4.0), _frame(9.0)]
    with mock.patch.object(frames, "get_client", lambda: _fake(reply, seen)):
        return chat.answer_question(question, fr, **kw), seen


def _assert(cond, msg):
    print(("  ok:   " if cond else "  FAIL: ") + msg)
    return cond


def _raises(exc, fn):
    try:
        fn()
    except exc:
        return True
    except Exception:
        return False
    return False


def main():
    ok = True

    out, seen = _ask({"answer": "Go with #2.", "frames": [2, 9, 2, "1", 1.0, True], "rerank": None})
    ok &= _assert(len(seen["sizes"]) == 3 and all(max(s) <= 512 for s in seen["sizes"]),
                  f"one downscaled thumbnail per frame (sizes {seen['sizes']})")
    joined = "\n".join(seen["text"])
    ok &= _assert("[Frame #1 at 1.0s]" in joined and "sharpness 88/100" in joined,
                  "frames are labeled by rank with their measured metrics")
    ok &= _assert(joined.rstrip().endswith("User: Which is best for a profile photo?"),
                  "the question is the last thing the model reads")
    ok &= _assert(out == {"answer": "Go with #2.", "frames": [2, 1], "rerank": None},
                  f"unknown, repeated and non-integer ranks are dropped (got {out})")

    out, _ = _ask({"answer": "None are smiling.", "frames": [], "rerank": "  smiling at the camera "})
    ok &= _assert(out["rerank"] == "smiling at the camera", "a rerank preference is passed through, trimmed")

    out, seen = _ask({"answer": "None are smiling.", "frames": [], "rerank": "smiling"}, can_rerank=False)
    ok &= _assert(out["rerank"] is None, "rerank is dropped when the client can't re-analyze (sample demo)")

    out, _ = _ask('```json\n{"answer": "Use #1.", "frames": [1]}\n```')
    ok &= _assert(out["answer"] == "Use #1." and out["frames"] == [1], "fenced JSON replies are parsed")

    out, seen = _ask({"answer": "ok", "frames": []}, fr=[_frame(1.0, image_b64="not an image")])
    ok &= _assert(seen["sizes"] == [] and out["answer"] == "ok",
                  "an unreadable thumbnail degrades to a text-only frame")

    hist = [{"role": "user", "text": f"q{i}"} for i in range(20)]
    _, seen = _ask({"answer": "ok", "frames": []}, history=hist)
    convo = next(t for t in seen["text"] if t.startswith("Conversation so far:"))
    ok &= _assert(convo.count("User:") == chat.MAX_HISTORY and "q19" in convo and "q11" not in convo,
                  "only the most recent turns are sent")

    ok &= _assert(_raises(ValueError, lambda: _ask({"answer": "x"}, question="   ")),
                  "an empty question is rejected")
    ok &= _assert(_raises(ValueError, lambda: _ask({"answer": "x"}, fr=[])),
                  "asking with no frames is rejected")
    ok &= _assert(_raises(RuntimeError, lambda: _ask("sorry, I can't")),
                  "a non-JSON reply becomes a clean error")
    ok &= _assert(_raises(RuntimeError, lambda: _ask({"answer": "  "})),
                  "an empty answer becomes a clean error")

    print("\nALL PASSED" if ok else "\nSOME FAILED")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
