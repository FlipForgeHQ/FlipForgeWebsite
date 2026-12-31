#!/usr/bin/env python3
"""Rebuild the horizontal and stacked FlipForge lockups with outlined Geist lettering.

An SVG used through <img> cannot load an external font, so live <text> fell back to Arial and the three lines
drifted off centre. Here every line is converted to paths and centred on its real ink bounds.
Needs: pip install fonttools brotli uharfbuzz
"""
import io, re
from pathlib import Path
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

ROOT = Path(__file__).resolve().parents[2]
FONT = ROOT / 'assets/fonts/geist-latin-wght-normal.woff2'
_cache = {}
WORD_TRACK = .2
# Brand Sheet 2.2 corner brackets: white, thinner arms than the older silver set.
BRACKETS = 'M32 32h65v20H52v44H32V32Zm127 0h65v64h-20V52h-45V32ZM32 160h20v44h45v20H32v-64Zm172 0h20v64h-65v-20h45v-44Z'
GOLD = '<linearGradient id="wordGold" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#D4AF37"/><stop offset=".45" stop-color="#D4AF37"/><stop offset="1" stop-color="#B8860B"/></linearGradient>'

def face(weight):
    if weight not in _cache:
        f = TTFont(FONT); f.flavor = None
        f = instantiateVariableFont(f, {'wght': weight})
        b = io.BytesIO(); f.save(b)
        _cache[weight] = (f, hb.Font(hb.Face(b.getvalue())))
    return _cache[weight]

def shape(text, size, weight, track=0, skew=0):
    """[(path at origin, ink x0, ink x1)] per character run, laid out from x=0 on baseline y=0."""
    f, h = face(weight); gs = f.getGlyphSet(); s = size / f['head'].unitsPerEm
    buf = hb.Buffer(); buf.add_str(text); buf.guess_segment_properties()
    hb.shape(h, buf, {'kern': True, 'liga': False})
    out, x = [], 0
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        assert info.codepoint, f'missing glyph in {text!r}'
        out.append((f.getGlyphName(info.codepoint), x)); x += pos.x_advance * s + track
    def draw(dx, dy, lo=0, hi=None):
        p = SVGPathPen(gs, ntos=lambda v: f'{v:.2f}'.rstrip('0').rstrip('.'))
        for name, gx in out[lo:hi]: gs[name].draw(TransformPen(p, (s, 0, skew * s, -s, dx + gx, dy)))
        return p.getCommands()
    def ink(lo=0, hi=None):
        b = BoundsPen(gs)
        for name, gx in out[lo:hi]: gs[name].draw(TransformPen(b, (s, 0, skew * s, -s, gx, 0)))
        return b.bounds
    return draw, ink

def fit(text, width, weight, track_em):
    _, ink = shape(text, 100, weight, 100 * track_em); b = ink()
    return 100 * width / (b[2] - b[0])

def lettering(cx, width, y_word, y_desc, y_tag, desc_w, tag_w, rule, gap):
    # Brand Sheet 2.2 primary lockup: wide tracking, capital height about a tenth of the wordmark width.
    size = fit('FLIPFORGE', width, 700, WORD_TRACK)
    draw, ink = shape('FLIPFORGE', size, 700, size * WORD_TRACK); b = ink(); dx = cx - (b[0] + b[2]) / 2
    tm, tmi = shape('™', size * .3, 600); tb = tmi()
    parts = [f'<path fill="#FFFFFF" d="{draw(dx, y_word, 0, 4)}"/>', f'<path fill="url(#wordGold)" d="{draw(dx, y_word, 4)}"/>',
             f'<path fill="#D4AF37" d="{tm(cx + width / 2 + 3 - tb[0], y_word + b[1] - tb[1])}"/>']
    ds = fit('CARD DECISION INTELLIGENCE', desc_w, 600, .13)
    draw, ink = shape('CARD DECISION INTELLIGENCE', ds, 600, ds * .13); b = ink()
    mid = y_desc + b[1] / 2
    parts.append(f'<path aria-label="CARD DECISION INTELLIGENCE" fill="#D4AF37" d="{draw(cx - (b[0] + b[2]) / 2, y_desc)}"/>')
    e = desc_w / 2 + gap
    parts.append(f'<path d="M{cx-e-rule:.2f} {mid:.2f}h{rule}M{cx+e:.2f} {mid:.2f}h{rule}" stroke="#D4AF37" stroke-width="2"/>')
    ref = 100
    _, a = shape('Before you buy.', ref, 600, 2); _, k = shape('Know Why.', ref, 800, 2, .1763)
    a, k = a(), k(); space = 32
    ts = ref * tag_w / ((a[2] - a[0]) + space + (k[2] - k[0])); r = ts / ref
    d1, _ = shape('Before you buy.', ts, 600, 2 * r); d2, _ = shape('Know Why.', ts, 800, 2 * r, .1763)
    left = cx - tag_w / 2
    parts.append(f'<path fill="#FFFFFF" d="{d1(left - a[0] * r, y_tag)}"/>')
    kw = d2(left + (a[2] - a[0] + space - k[0]) * r, y_tag)
    # No SVG filters: iPhone Safari rasterises filtered shapes at low resolution, which blurred "Know Why." and the
    # cube. The soft glow is drawn as faint outlines, which stay sharp at every size.
    parts += [f'<path fill="none" stroke="#D4AF37" stroke-linejoin="round" stroke-width="{w}" stroke-opacity="{o}" d="{kw}"/>' for w, o in ((7, .05), (4, .08))]
    parts.append(f'<path fill="url(#knowWhy)" d="{kw}"/>')
    return '\n    '.join(parts)

def build(name, icon, letters):
    path = ROOT / f'assets/brand/{name}.svg'
    src = path.read_text()
    src = re.sub(r'\s*<style>.*?</style>', '', src, flags=re.S)
    src = re.sub(r'\s*<filter.*?</filter>', '', src, flags=re.S).replace(' filter="url(#shadow)"', '')
    head, body = src.split('</defs>', 1)
    if 'wordGold' not in head: head = head.rstrip() + '\n    ' + GOLD + '\n  '
    mark = re.search(r'<g transform="[^"]*">(.*?</g>)\s*</g>', body, re.S).group(1)
    mark = re.sub(r'<path fill="[^"]*" d="M32 3[^"]*"/>', f'<path fill="#FFFFFF" d="{BRACKETS}"/>', mark)
    path.write_text(f'{head}</defs>\n\n  <g transform="{icon}">{mark}\n  </g>\n\n'
                    f'  <!-- FLIPFORGE / CARD DECISION INTELLIGENCE / Before you buy. Know Why. Outlined Geist: scripts/brand/build-logo-lockups.py -->\n'
                    f'  <g>\n    {letters}\n  </g>\n</svg>\n')

# Same canvases as before (620x150 and the stacked size), so no page needs new image dimensions.
build('flipforge-logo-horizontal', 'matrix(.7 0 0 .7 -20.4 -14.6)',
      lettering(cx=382, width=440, y_word=54, y_desc=87, y_tag=129, desc_w=362, tag_w=440, rule=28, gap=11))
build('flipforge-logo-stacked', 'translate(74 4) scale(.75)',
      lettering(cx=170, width=300, y_word=222, y_desc=247, y_tag=279, desc_w=247, tag_w=300, rule=18, gap=8))
