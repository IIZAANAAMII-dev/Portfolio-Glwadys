#!/usr/bin/env python3
"""Build the self-hosted web fonts in src/fonts/.

The site used to pull its fonts from the Google Fonts CSS API at runtime. That
request only ever asked for the upright Bodoni Moda, so every italic on the
site was synthesised by the browser, and the optical-size axis (the display
cut a Didone needs at 200 px) was never delivered.

This script subsets the upstream variable fonts to the Latin repertoire the
site uses and writes WOFF2 files that `next/font/local` serves, preloads and
pairs with metric-matched fallbacks (see src/app/fonts.ts).

    python3 -m venv .venv && .venv/bin/pip install fonttools brotli
    .venv/bin/python scripts/build_fonts.py <dir-with-upstream-ttf>

Upstream files (github.com/google/fonts, all SIL OFL 1.1, no reserved names):
    ofl/bodonimoda/BodoniModa[opsz,wght].ttf
    ofl/bodonimoda/BodoniModa-Italic[opsz,wght].ttf
    ofl/intertight/InterTight[wght].ttf
    ofl/kalam/Kalam-Regular.ttf
Noto Sans KR stays on the Google CDN, loaded for the Korean locale only: its
~120 unicode-range slices are exactly what a CJK webfont needs.
"""
from __future__ import annotations

import sys
from io import BytesIO
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

OUT = Path(__file__).resolve().parent.parent / "src" / "fonts"

# Basic Latin, Latin-1, the French ligatures/diacritics outside Latin-1,
# typographic punctuation (incl. U+202F narrow no-break space), currency,
# the arrows the interface uses, and the few maths signs in copy.
UNICODES = (
    "U+0020-007E,U+00A0-00FF,U+0131,U+0152-0153,U+0160-0161,U+0178,U+017D-017E,"
    "U+02C6,U+02DA,U+02DC,U+2010-2015,U+2018-201A,U+201C-201E,U+2020-2022,U+2026,"
    "U+202F,U+2030,U+2032-2033,U+2039-203A,U+2044,U+20AC,U+2116,U+2122,"
    "U+2190-2199,U+2212,U+2215,U+2248,U+2260,U+2264-2265"
)

# (source file, output file, axis limits for the instancer — None keeps an axis)
JOBS = [
    # Display: only the regular weight is ever set, so `wght` is pinned and the
    # whole optical-size range (6–96) is kept.
    ("BodoniModa[opsz,wght].ttf", "BodoniModa-opsz.woff2", {"wght": 400}),
    ("BodoniModa-Italic[opsz,wght].ttf", "BodoniModa-Italic-opsz.woff2", {"wght": 400}),
    # Text: weights 400–700 are in use.
    ("InterTight[wght].ttf", "InterTight-wght.woff2", {"wght": (400, 700)}),
    ("Kalam-Regular.ttf", "Kalam-Regular.woff2", None),
]


def build(src_dir: Path) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for source, target, limits in JOBS:
        candidates = [src_dir / source, src_dir / source.replace("[", "%5B").replace("]", "%5D").replace(",", "%2C")]
        path = next((c for c in candidates if c.exists()), None)
        if path is None:
            raise SystemExit(f"missing upstream font: {source} (looked in {src_dir})")
        font = TTFont(path)
        if limits:
            # Round-trip through a buffer: the subsetter reads `gvar` lazily and
            # trips over an instanced font that has not been recompiled.
            buffer = BytesIO()
            instancer.instantiateVariableFont(font, limits).save(buffer)
            buffer.seek(0)
            font = TTFont(buffer)
        options = subset.Options()
        options.flavor = "woff2"
        options.layout_features = ["*"]
        options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
        options.notdef_outline = True
        options.glyph_names = False
        options.hinting = False
        options.desubroutinize = True
        subsetter = subset.Subsetter(options)
        subsetter.populate(unicodes=subset.parse_unicodes(UNICODES))
        subsetter.subset(font)
        out = OUT / target
        subset.save_font(font, str(out), options)
        cmap = TTFont(out).getBestCmap()
        axes = [(a.axisTag, a.minValue, a.maxValue) for a in TTFont(out)["fvar"].axes] if "fvar" in TTFont(out) else []
        print(f"{target:32s} {out.stat().st_size / 1024:6.1f} kB  {len(cmap):4d} chars  axes={axes}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    build(Path(sys.argv[1]))
