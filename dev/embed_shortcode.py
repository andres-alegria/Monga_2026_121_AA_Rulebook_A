#!/usr/bin/env python3
"""
Builds the WordPress [iframe] shortcode for the interactive map, and checks it.

A Mongabay post takes only the [iframe] shortcode: no script, no HTML block. So the frame's height comes from a CSS
formula in its style attribute:
  - it works out the article column's width from the screen width (Mongabay's theme rule, COL below);
  - it gives a height a little taller than the page needs at that column width (dev/heights.json).
Inside a frame the page fills the frame's height (the `is-embedded` rules in css/style.css): the detail card under the
map takes whatever is left. So spare pixels become card room, never a gap under the frame, and a frame that comes up a
little short only makes the card's text scroll. The frame itself never scrolls.

To refit after the content changes:
  1. Re-measure: open the page from the local server, put a same-origin iframe of it in the page, and for every column
     width read the frame's fixed part plus each card's natural height (see heights.json for the format).
  2. Run this script. It fits the formula, checks every screen width from 300 to 1,600 px, and writes
     embed/mongabay-shortcode.txt (paste its contents into the post) and dev/shortcode-test.html (a stand-in article).

    python3 dev/embed_shortcode.py            # fit to the longest description: nothing scrolls inside the card
    python3 dev/embed_shortcode.py second     # fit to the second-longest: a shorter frame, only the longest scrolls
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
URL = "https://monga2026121aarulebooka.vercel.app/interactive/"
TITLE = "Deforestation rulebook: A fragmented global map (interactive map)"

# Mongabay's article column (news.mongabay.com theme CSS, 30 Sep 2026): the container has
# `.ph--40 { padding: 0 clamp(20px, 1px + 5vw, 40px) }` and the text column inside it has max-width 780px.
COL = "min(780px, 100vw - 2 * clamp(20px, 1px + 5vw, 40px))"


def col(vw):
    return min(780, vw - 2 * min(40, max(20, 1 + 0.05 * vw)))


LAYOUT_SWITCH = 560   # style.css: the wide layout applies from a 560 px wide frame (@container min-width: 560px)
MARGIN = 4            # px added everywhere, so rounding and font differences never leave the page short
LATE_WRAP = 8         # px: allow for a browser wrapping text up to this much later (wider) than the measurements
SCROLLBAR = 17        # px: Windows desktop browsers count the scrollbar in 100vw, so the formula sees a column this
                      # much wider than the real one
SCROLLBAR_FROM = 560  # px of column (a screen of about 624 px): below it only phones are likely, and phones have no
                      # such scrollbar
TOLERANCE = 80        # px of spare height a straight segment may add over the step-shaped need; larger = shorter formula
STEEP = 100000        # makes a ramp into a step: the full jump is reached within a fraction of a pixel
FIT_FROM = 260        # px of column: a 300 px screen; narrower columns get this height


def load(which):
    data = json.load(open(os.path.join(HERE, "heights.json")))
    pairs = [tuple(int(v) for v in p.split(":")) for p in data[which].split(",")]
    heights, last = {}, None
    widths = range(pairs[0][0], pairs[-1][0] + 1)
    changes = dict(pairs)
    for w in widths:
        last = changes.get(w, last)
        heights[w] = last
    return heights


def side(c):
    return c >= LAYOUT_SWITCH


def measured_fn(heights):
    """The page's natural height at column width c: the taller of the two measured widths around it, on c's side."""
    lo_w, hi_w = min(heights), max(heights)

    def measured(c):
        c = min(max(c, lo_w), hi_w)
        a, b = int(c), min(int(c) + (c != int(c)), hi_w)
        if side(a) != side(c):
            a = b
        if side(b) != side(c):
            b = a
        return max(heights[a], heights[b])
    return measured


def late(measured):
    """measured(), assuming each re-wrap happens up to LATE_WRAP px later (plus SCROLLBAR px in columns where a desktop
    window is plausible); the layout switch itself is exact."""
    def need(c):
        back = LATE_WRAP + (SCROLLBAR if c >= SCROLLBAR_FROM else 0)
        xs = [c - d * 0.5 for d in range(int(back * 2) + 1)]
        return max(measured(x) for x in xs if side(x) == side(c)) + MARGIN
    return need


def fit(need, lo, hi, step=0.5):
    """A chain of straight segments from lo to hi that never dips below need(). Each segment starts where the last one
    ended and runs as far as it can while adding no more than TOLERANCE px over the need."""
    xs = [lo + i * step for i in range(int(round((hi - lo) / step)) + 1)]
    # each grid point also covers the half pixel before it, so a drop between two grid points never comes up short
    ys = [max(need(x), need(x - 0.25), need(x - 0.4999)) for x in xs]
    knots = [(xs[0], max(ys[: int(2 / step) + 1]))]   # start at the top of the first couple of pixels
    i = 0
    while i < len(xs) - 1:
        x0, y0 = knots[-1]
        best = None
        for j in range(i + 1, len(xs)):
            x1 = xs[j]
            y1 = max(y0 + (ys[k] - y0) * (x1 - x0) / (xs[k] - x0) for k in range(i + 1, j + 1))
            y1 = max(y1, ys[j])
            spare = max(y0 + (y1 - y0) * (xs[k] - x0) / (x1 - x0) - ys[k] for k in range(i + 1, j + 1))
            if spare > TOLERANCE and best is not None:
                break
            best = (j, y1)
        j, y1 = best
        knots.append((xs[j], round(y1 + 0.5)))   # whole pixels, rounded up
        i = j
    return knots


def build(need):
    narrow = fit(need, FIT_FROM, LAYOUT_SWITCH - 0.5)
    wide = fit(need, LAYOUT_SWITCH, 780)
    return narrow, wide


def height(c, model):
    narrow, wide = model
    h = narrow[0][1]
    for (x0, y0), (x1, y1) in zip(narrow, narrow[1:]):
        h += (y1 - y0) / (x1 - x0) * min(max(c - x0, 0), x1 - x0)
    jump = wide[0][1] - narrow[-1][1]
    ramp = min(max((c - (LAYOUT_SWITCH - 0.5)) * STEEP, 0), abs(jump))
    h += ramp if jump >= 0 else -ramp
    for (x0, y0), (x1, y1) in zip(wide, wide[1:]):
        h += (y1 - y0) / (x1 - x0) * min(max(c - x0, 0), x1 - x0)
    return h


def segment_css(knots):
    parts = []
    for (x0, y0), (x1, y1) in zip(knots, knots[1:]):
        slope = (y1 - y0) / (x1 - x0)
        if slope == 0:
            continue
        sign = "+" if slope > 0 else "-"
        parts.append(f"{sign} {abs(round(slope, 4)):g} * clamp(0px, {COL} - {x0:g}px, {x1 - x0:g}px)")
    return parts


def css_height(model):
    narrow, wide = model
    parts = [f"{narrow[0][1]}px"] + segment_css(narrow)
    jump = wide[0][1] - narrow[-1][1]
    if jump:
        parts.append(f"{'+' if jump > 0 else '-'} clamp(0px, ({COL} - {LAYOUT_SWITCH - 0.5:g}px) * {STEEP}, {abs(jump)}px)")
    parts += segment_css(wide)
    return "calc(" + " ".join(parts) + ")"


def rounded_model(model):
    """The model as the browser sees it: with the slopes rounded as they are written in the CSS."""
    out = []
    for knots in model:
        r = [knots[0]]
        for (x0, y0), (x1, y1) in zip(knots, knots[1:]):
            r.append((x1, r[-1][1] + round((y1 - y0) / (x1 - x0), 4) * (x1 - x0)))
        out.append(r)
    narrow, wide = out
    # the wide side starts from where the rounded narrow side ends, plus the jump as written
    shift = (narrow[-1][1] - model[0][-1][1])
    wide = [(x, y + shift) for x, y in wide]
    return narrow, wide


def main():
    which = sys.argv[1] if len(sys.argv) > 1 else "longest"
    heights = load(which)
    measured = measured_fn(heights)
    need = late(measured)
    model = build(need)
    checked = rounded_model(model)
    print(f"fit to: {which} description; narrow layout {len(model[0]) - 1} segments, wide layout "
          f"{len(model[1]) - 1} segments")

    bands = [(300, 359, "small phones"), (360, 430, "phones"), (431, 623, "large phones, small tablets"),
             (624, 859, "tablets, small windows"), (860, 1600, "desktop")]
    worst = None
    print("spare height (formula minus the page as measured) — it goes into the detail card, px")
    for lo, hi, label in bands:
        vws = [lo + i * 0.25 for i in range((hi - lo) * 4 + 1)]
        cs = [col(vw) for vw in vws]
        worst_case = min(height(c, checked) - need(c) + MARGIN for c in cs)
        spare = [height(c, checked) - measured(c) for c in cs]
        hs = [height(c, checked) for c in cs]
        worst = worst_case if worst is None else min(worst, worst_case)
        print(f"  {label:28s} {lo}–{hi}: frame {min(hs):6.0f} to {max(hs):6.0f} px; spare {min(spare):5.1f} to "
              f"{max(spare):5.1f}  ({worst_case:5.1f} with late wraps and a Windows scrollbar)")
    if worst < 0:
        print(f"  ! the formula is up to {-worst:.1f} px short somewhere: the card's text scrolls there")

    style = f"display:block; width:100%; height:{css_height(model)}; margin:24px 0; border:0;"
    shortcode = f'[iframe src="{URL}" title="{TITLE}" style="{style}" scrolling="no"][/iframe]'
    os.makedirs(os.path.join(ROOT, "embed"), exist_ok=True)
    with open(os.path.join(ROOT, "embed", "mongabay-shortcode.txt"), "w", encoding="utf-8") as fh:
        fh.write(shortcode + "\n")

    # a stand-in for a Mongabay article: the theme's .ph--40 container and 780 px column, Public Sans 16/24
    test = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Rulebook A shortcode · test page</title>
<link href="https://fonts.googleapis.com/css2?family=Public+Sans:wght@400&display=swap" rel="stylesheet">
<style>
  html {{ box-sizing: border-box; }}
  body {{ margin: 0; background: #ffffff; color: #092f29; font: 16px/24px "Public Sans", sans-serif; }}
  .ph--40 {{ max-width: 1280px; margin: 0 auto; padding: 24px clamp(20px, 1px + 5vw, 40px); }}
  .inner {{ max-width: 780px; margin: 0 auto; }}
  p {{ margin: 0 0 24px; }}
</style>
</head>
<body>
<div class="ph--40"><div class="inner">
<p>A paragraph of the story before the graphic. It runs to a couple of lines so the spacing above the frame can be
compared with the spacing between paragraphs.</p>
<p><iframe class="iframe-class" src="{URL}" title="{TITLE}" style="{style}" scrolling="no" frameborder="0"
height="500"></iframe></p>
<p id="after">The paragraph after the graphic. The space above it should match the space between paragraphs.</p>
</div></div>
</body>
</html>
"""
    with open(os.path.join(HERE, "shortcode-test.html"), "w", encoding="utf-8") as fh:
        fh.write(test)
    print("wrote embed/mongabay-shortcode.txt and dev/shortcode-test.html")


if __name__ == "__main__":
    main()
