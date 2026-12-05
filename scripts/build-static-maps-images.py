#!/usr/bin/env python3
"""
build-static-maps-images.py

Writes the web images for the static-map gallery (static/static-maps/).

The print sources are 4-5 MB JPEGs that live outside this repo, next to the
print deliverables in ../static-maps/. For each one this writes two JPEGs into
static/static-maps/img/:

  <id>-display.jpg   long edge 2000 px, at most 450,000 bytes   (shown on the page)
  <id>-full.jpg      long edge 3600 px, at most 1,500,000 bytes ("View full size")

Each is resized with Lanczos (never upscaled), then saved at the highest JPEG
quality that fits its byte budget, found by binary search. EXIF and ICC data
are dropped: the sources are sRGB, which is what browsers assume untagged.
If an image cannot meet its budget at MIN_QUALITY the script exits non-zero
rather than ship a muddy map.

Run from the repo root:
  python3 scripts/build-static-maps-images.py
"""

import io
import sys
from pathlib import Path

from PIL import Image

REPO = Path(__file__).resolve().parent.parent
SOURCES = REPO.parent / "static-maps"
OUT_DIR = REPO / "static" / "static-maps" / "img"

MAPS = {
    "wild-goose": SOURCES / "sassquad/wild-goose/wild_goose_course_map_nodate.jpg",
    "big-bear-south": SOURCES / "sassquad/bb-south-wild-goose/big-bear-south.jpg",
    "pocantico-rd": SOURCES / "pocantico-hills/delivery/pocantico_rd_map_150dpi.jpg",
}

# (suffix, long edge in px, byte budget)
VARIANTS = [
    ("display", 2000, 450_000),
    ("full", 3600, 1_500_000),
]

MIN_QUALITY = 60
MAX_QUALITY = 90


def resized(img, long_edge):
    scale = long_edge / max(img.size)
    if scale >= 1:
        return img.copy()
    size = (round(img.width * scale), round(img.height * scale))
    return img.resize(size, Image.LANCZOS)


def encode(img, quality):
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=quality, optimize=True, progressive=True)
    return buf.getvalue()


def fit_budget(img, budget):
    """Highest-quality encoding within budget, or None if even MIN_QUALITY is over."""
    best = None
    lo, hi = MIN_QUALITY, MAX_QUALITY
    while lo <= hi:
        q = (lo + hi) // 2
        data = encode(img, q)
        if len(data) <= budget:
            best = (q, data)
            lo = q + 1
        else:
            hi = q - 1
    return best


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    failed = False
    for map_id, src in MAPS.items():
        if not src.exists():
            print(f"missing source for {map_id}: {src}", file=sys.stderr)
            failed = True
            continue
        with Image.open(src) as original:
            rgb = original.convert("RGB")
        for suffix, long_edge, budget in VARIANTS:
            img = resized(rgb, long_edge)
            fit = fit_budget(img, budget)
            name = f"{map_id}-{suffix}.jpg"
            if fit is None:
                print(f"{name}: over {budget} bytes even at q{MIN_QUALITY}", file=sys.stderr)
                failed = True
                continue
            quality, data = fit
            (OUT_DIR / name).write_bytes(data)
            print(f"{name}: {img.width}x{img.height} q{quality} {len(data):,} bytes")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
