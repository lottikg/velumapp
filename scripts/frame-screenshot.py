#!/usr/bin/env python3
"""Frames a screenshot of the app for the documentation.

Puts the capture on a card with the same margin on every side, a gradient in Velum's colors,
rounded corners and a soft shadow, so that every screenshot has the same look.

    python scripts/frame-screenshot.py window.png                 # writes window-framed.webp
    python scripts/frame-screenshot.py window.png -o docs/screenshots/home.webp

Capture the window with Windows 11's Snipping Tool (Win+Shift+S, window mode): it keeps the
window's rounded corners as transparency. A capture with square corners gets them rounded here.
Needs Pillow (`pip install pillow`).
"""

import argparse
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

NIGHT = (12, 12, 18)  # #0c0c12, the app's background
VIOLET = (91, 33, 182)  # #5b21b6
BRIGHT = (124, 58, 237)  # #7c3aed


def rounded_mask(size, radius):
    """A rounded rectangle, drawn larger and shrunk so the edge is smooth."""
    scale = 4
    big = Image.new("L", (size[0] * scale, size[1] * scale), 0)
    ImageDraw.Draw(big).rounded_rectangle(
        (0, 0, big.width - 1, big.height - 1), radius=radius * scale, fill=255
    )
    return big.resize(size, Image.LANCZOS)


def gradient(size):
    """Diagonal from violet (top left) to the app's night (bottom right), with a glow."""
    w, h = size
    # Diagonal = average of a vertical and a horizontal ramp (0 at the top left, 255 at the
    # bottom right). Rotating a ramp would leave triangles in the corners.
    vertical = Image.linear_gradient("L").resize((w, h), Image.BICUBIC)
    horizontal = Image.linear_gradient("L").rotate(90).resize((w, h), Image.BICUBIC)
    ramp = ImageChops.add(vertical, horizontal, scale=2)
    base = Image.composite(
        Image.new("RGB", size, NIGHT), Image.new("RGB", size, VIOLET), ramp
    )
    glow = Image.new("L", size, 0)
    ImageDraw.Draw(glow).ellipse((-w * 0.2, -h * 0.5, w * 0.6, h * 0.5), fill=110)
    glow = glow.filter(ImageFilter.GaussianBlur(min(w, h) * 0.12))
    return Image.composite(Image.new("RGB", size, BRIGHT), base, glow)


def frame(shot, margin, radius, shadow):
    shot = shot.convert("RGBA")
    # A capture with square corners (opaque at the corner): round them here.
    if shot.getpixel((0, 0))[3] == 255:
        mask = rounded_mask(shot.size, radius)
        alpha = ImageChops.multiply(shot.getchannel("A"), mask)
        shot.putalpha(alpha)

    w, h = shot.size
    size = (w + 2 * margin, h + 2 * margin)
    card = gradient(size).convert("RGBA")

    if shadow:
        blur = margin * 0.35
        silhouette = Image.new("L", size, 0)
        silhouette.paste(shot.getchannel("A"), (margin, margin + int(margin * 0.18)))
        silhouette = silhouette.filter(ImageFilter.GaussianBlur(blur))
        silhouette = silhouette.point(lambda v: int(v * 0.55))
        card.paste(Image.new("RGBA", size, (0, 0, 0, 255)), (0, 0), silhouette)

    card.alpha_composite(shot, (margin, margin))
    return card.convert("RGB")


def main():
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    p.add_argument("input", type=Path, help="screenshot of the window (PNG)")
    p.add_argument("-o", "--output", type=Path, help="default: <input>-framed.webp")
    p.add_argument(
        "--margin", type=float, default=0.06, help="margin, as a fraction of the width (0.06)"
    )
    p.add_argument("--radius", type=int, default=14, help="corner radius for square captures")
    p.add_argument("--no-shadow", action="store_true")
    p.add_argument("--width", type=int, help="final width in pixels (default: as is)")
    args = p.parse_args()

    if not args.input.exists():
        sys.exit(f"{args.input}: not found")
    out = args.output or args.input.with_name(f"{args.input.stem}-framed.webp")
    shot = Image.open(args.input)
    margin = round(shot.width * args.margin)
    result = frame(shot, margin, args.radius, not args.no_shadow)
    if args.width:
        result = result.resize(
            (args.width, round(result.height * args.width / result.width)), Image.LANCZOS
        )
    out.parent.mkdir(parents=True, exist_ok=True)
    if out.suffix.lower() == ".webp":
        result.save(out, quality=92, method=6)
    else:
        result.save(out, optimize=True)
    print(f"{out} ({result.width}x{result.height})")


if __name__ == "__main__":
    main()
