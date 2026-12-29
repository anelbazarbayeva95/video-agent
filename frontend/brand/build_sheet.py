"""Pack the frames rendered by frame_stack.py into the sprite sheet the app loads.

    pip install bpy pillow
    # small sheet (upload box, analyzing status): 36 frames, 6x6 grid, 440 px cells
    python3 frame_stack.py -- out 36 520 72
    python3 build_sheet.py out ../public/brand/frame-stack.webp

    # large sheet (landing hero): 25 frames, 5x5 grid, 800 px cells
    python3 frame_stack.py -- out-hd 25 840 80
    python3 build_sheet.py out-hd ../public/brand/frame-stack-hd.webp 800 5

Grid sizes must match SHEETS in src/components/brand/FrameStack.tsx. Keep a
sheet under about 4000 px a side: phones cap how large an image they decode.
"""
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter

src, dst = Path(sys.argv[1]), Path(sys.argv[2])
cell = int(sys.argv[3]) if len(sys.argv) > 3 else 440
grid = int(sys.argv[4]) if len(sys.argv) > 4 else 6
files = sorted(src.glob("f*.png"))
FADE = Image.new("L", (cell, cell), 0)
ImageDraw.Draw(FADE).ellipse([cell * 0.15, cell * 0.22, cell * 0.85, cell * 0.93], fill=255)
FADE = FADE.filter(ImageFilter.GaussianBlur(cell * 0.075))
assert len(files) == grid * grid, f"expected {grid * grid} frames, found {len(files)}"
sheet = Image.new("RGBA", (cell * grid, cell * grid), (0, 0, 0, 0))
for i, f in enumerate(files):
    im = Image.open(f).convert("RGBA").resize((cell, cell), Image.LANCZOS)
    # The ground shadow covers the whole render, so its square edge would show
    # on the page. Fade the soft (shadow) pixels out towards the cell edge and
    # leave the solid object untouched.
    r, g, b, al = im.split()
    al = Image.composite(al, ImageChops.multiply(al, FADE), al.point(lambda v: 255 if v > 235 else 0))
    im = Image.merge("RGBA", (r, g, b, al))
    sheet.paste(im, ((i % grid) * cell, (i // grid) * cell))
dst.parent.mkdir(parents=True, exist_ok=True)
sheet.save(dst, "WEBP", quality=86 if cell > 500 else 82, method=6)
print(dst, sheet.size, f"{dst.stat().st_size / 1024:.0f} KB")
