# An original pencil-and-wash drawing of a campus quadrangle: brick wings round round lawns and curved paths,
# under a soft cloudy sky. Drawn from scratch by this script (no photo is read, traced or sampled).
import math, random, sys
import cairocffi as cairo
import numpy as np
from PIL import Image
W, H = 2400, 1350
R = random.Random(23)
surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); c = cairo.Context(surf)
PENCIL = (.27, .23, .20)

def jit(pts, amp, closed=False, step=38):
    out = []
    n = len(pts)
    for i in range(n if closed else n - 1):
        (x0, y0), (x1, y1) = pts[i], pts[(i + 1) % n]
        L = math.hypot(x1 - x0, y1 - y0); k = max(1, int(L / step))
        for j in range(k):
            t = j / k
            out.append((x0 + (x1 - x0) * t + R.gauss(0, amp) * (0 if j == 0 else 1), y0 + (y1 - y0) * t + R.gauss(0, amp) * (0 if j == 0 else 1)))
    if not closed: out.append(pts[-1])
    return out
def path(pts, closed):
    c.move_to(*pts[0])
    for p in pts[1:]: c.line_to(*p)
    if closed: c.close_path()
def line(pts, closed=False, a=.7, w=1.5, amp=1.2, passes=2, col=PENCIL):
    a = min(1, a * 1.35); w = w * 1.7
    for _ in range(passes):
        q = jit(pts, amp, closed); path(q, closed)
        c.set_source_rgba(*col, a * R.uniform(.6, 1)); c.set_line_width(w * R.uniform(.7, 1.2)); c.set_line_cap(cairo.LINE_CAP_ROUND); c.stroke()
def wash(pts, rgb, a=.92, amp=1.6):
    q = jit(pts, amp, True, 60); path(q, True); c.set_source_rgba(*rgb, a); c.fill()
    q = jit([(x + R.uniform(-3, 3), y + R.uniform(-3, 3)) for x, y in pts], amp * 2, True, 60); path(q, True)
    k = R.uniform(.88, 1.06); c.set_source_rgba(min(1, rgb[0] * k), min(1, rgb[1] * k), min(1, rgb[2] * k), .28); c.fill()
def hatch(pts, ang=-.9, gap=7, a=.28, w=1.0):
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    c.save(); path(pts, True); c.clip()
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2; rad = math.hypot(max(xs) - min(xs), max(ys) - min(ys)) / 2 + 4
    dx, dy = math.cos(ang), math.sin(ang); t = -rad
    while t < rad:
        ox, oy = cx - dy * t, cy + dx * t
        line([(ox - dx * rad + R.uniform(-3, 3), oy - dy * rad), (ox + dx * rad + R.uniform(-3, 3), oy + dy * rad)], a=a, w=w, amp=.6, passes=1)
        t += gap * R.uniform(.7, 1.3)
    c.restore()
def hexc(h): return tuple(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))
def mix(a, b, t): return tuple(a[i] * (1 - t) + b[i] * t for i in range(3))
PAPER = hexc('#F4E8CF'); ROOFS = [hexc(h) for h in ('#B9583A', '#C26A44', '#A94E36', '#CC7A50')]
WALLS = [hexc(h) for h in ('#EBDDBD', '#E3D1AC', '#F0E4C8')]; GREENS = [hexc(h) for h in ('#5E7F4F', '#7A9A5E', '#48663F', '#8AA868')]
LAWN = hexc('#9DB577'); WIN = hexc('#5B6770'); HAZE = hexc('#F6E9CC')

def roof(x0, x1, yf, yb, haze=0, tone=None):
    """a hip roof seen from above and in front: front eave at yf (x0..x1), back eave at yb"""
    col = mix(tone or R.choice(ROOFS), HAZE, haze); d = yf - yb; ins = min(d * .55, (x1 - x0) * .3); yr = yf - d * .56
    b0, b1 = x0 + (x1 - x0) * .012, x1 - (x1 - x0) * .012; rl, rr = (x0 + ins, yr), (x1 - ins, yr)
    wash([(x0, yf), (x1, yf), rr, rl], col)                                   # front slope, in the light
    wash([(b0, yb), (b1, yb), rr, rl], mix(col, (.25, .12, .1), .30))        # back slope
    wash([(x0, yf), rl, (b0, yb)], mix(col, (.25, .12, .1), .16)); wash([(x1, yf), rr, (b1, yb)], mix(col, (1, .9, .8), .10))
    if d > 14: hatch([(b0, yb), (b1, yb), rr, rl], ang=.15, gap=max(4, d * .16), a=.22 * (1 - haze))
    for seg in ([(x0, yf), (x1, yf)], [(b0, yb), (b1, yb)], [rl, rr], [(x0, yf), rl], [(x1, yf), rr], [(b0, yb), rl], [(b1, yb), rr], [(x0, yf), (b0, yb)], [(x1, yf), (b1, yb)]):
        line(seg, a=.62 * (1 - haze * .7), w=1.3)
def wall(x0, x1, yt, yb, floors, haze=0, gate=False):
    col = mix(R.choice(WALLS), HAZE, haze); wash([(x0, yt), (x1, yt), (x1, yb), (x0, yb)], col)
    h = yb - yt
    wash([(x0, yt), (x1, yt), (x1, yt + h * .09), (x0, yt + h * .09)], mix(col, (.3, .25, .2), .35), a=.6)   # shade under the eave
    fh = h / floors; n = max(2, int((x1 - x0) / (fh * .62)))
    for f in range(floors):
        y = yt + fh * (f + .3)
        for i in range(n):
            x = x0 + (x1 - x0) * (i + .5) / n; ww = (x1 - x0) / n * .36
            if gate and abs(x - (x0 + x1) / 2) < (x1 - x0) * .07 and f == floors - 1: continue
            if R.random() < .93:
                c.rectangle(x - ww / 2 + R.uniform(-.6, .6), y, ww, fh * .46); c.set_source_rgba(*mix(WIN, HAZE, haze), .7 * R.uniform(.6, 1)); c.fill()
        if f: line([(x0, yt + fh * f), (x1, yt + fh * f)], a=.25 * (1 - haze), w=.9, passes=1)
    if gate:
        g = (x1 - x0) * .07; gx = (x0 + x1) / 2
        wash([(gx - g, yb), (gx - g, yb - fh * .8), (gx + g, yb - fh * .8), (gx + g, yb)], mix(WIN, (.2, .2, .2), .3), a=.75)
    hatch([(x1 - (x1 - x0) * .22, yt), (x1, yt), (x1, yb), (x1 - (x1 - x0) * .22, yb)], ang=-1.0, gap=6, a=.16 * (1 - haze))
    line([(x0, yt), (x0, yb), (x1, yb), (x1, yt)], a=.6 * (1 - haze * .7), w=1.3)
def block(x, base, w, h, rd, s, floors=3, haze=0, gate=False, tone=None):
    w, h, rd = w * s, h * s, rd * s; e = w * .018 + 3 * s
    hatch([(x - w / 2, base - 2), (x + w / 2, base - 2), (x + w / 2 + 26 * s, base + 20 * s), (x - w / 2 + 26 * s, base + 20 * s)], ang=-.5, gap=5, a=.30 * (1 - haze))
    wall(x - w / 2, x + w / 2, base - h, base, floors, haze, gate)
    roof(x - w / 2 - e, x + w / 2 + e, base - h + 2 * s, base - h - rd, haze, tone)
def tree(x, y, r, haze=0):
    for _ in range(R.randint(4, 7)):
        ox, oy, rr = x + R.uniform(-r, r) * .7, y + R.uniform(-r, r * .3) * .7, r * R.uniform(.45, .8)
        pts = [(ox + math.cos(t / 9 * 2 * math.pi) * rr * R.uniform(.8, 1.15), oy + math.sin(t / 9 * 2 * math.pi) * rr * R.uniform(.7, 1.0)) for t in range(9)]
        wash(pts, mix(R.choice(GREENS), HAZE, haze), a=.85, amp=.8)
    for _ in range(R.randint(3, 6)):
        a0 = R.uniform(0, 6.28); rr = r * R.uniform(.4, .95); ox, oy = x + R.uniform(-r, r) * .4, y + R.uniform(-r, r) * .3
        line([(ox + math.cos(a0 + k * .35) * rr, oy + math.sin(a0 + k * .35) * rr * .8) for k in range(R.randint(3, 6))], a=.45 * (1 - haze * .7), w=1.1, amp=.8, passes=1)
    hatch([(x - r * .9, y + r * .2), (x + r * .2, y + r * .2), (x + r * .5, y + r * .75), (x - r * .7, y + r * .75)], ang=-.7, gap=5, a=.18 * (1 - haze))
def court(x, base, w, s, depth, floors=3, haze=0, gate=True, tone=None):
    """four wings round a lawn"""
    tone = tone or R.choice(ROOFS); h, rd = 112, 84; W_, h_, rd_ = w * s, h * s, rd * s; C = depth * s; e = W_ * .018 + 3 * s
    yb = base - h_ - rd_ - C; t = rd_ * 1.05
    block(x, yb, w, h * .7, rd, s, max(2, floors - 1), haze, False, tone)                # far wing
    x0, x1 = x - W_ / 2 - e, x + W_ / 2 + e; ytop, ybot = yb - h_ * .7 - rd_ * .5, base - h_ - rd_ * .5
    wash([(x0 + t, yb), (x1 - t, yb), (x1 - t, base - h_ - rd_), (x0 + t, base - h_ - rd_)], mix(LAWN, HAZE, haze))   # the lawn
    line([(x, yb), (x, base - h_ - rd_)], a=.3, w=3 * s + 1, amp=.8, passes=1, col=mix(hexc('#E9DDBE'), PENCIL, .1))
    for k in range(R.randint(2, 4)): tree(x + R.choice([-1, 1]) * R.uniform(.12, .34) * W_, yb + C * R.uniform(.3, .85), 13 * s + 4, haze)
    for sx in (-1, 1):                                                                       # side wings: roofs running away from us
        a, b = (x0, x0 + t) if sx < 0 else (x1 - t, x1); m = (a + b) / 2
        col = mix(tone, HAZE, haze)
        wash([(a, ytop), (m, ytop), (m, ybot), (a, ybot)], mix(col, (.25, .12, .1), .22 if sx < 0 else .05))
        wash([(m, ytop), (b, ytop), (b, ybot), (m, ybot)], mix(col, (.25, .12, .1), .05 if sx < 0 else .22))
        for seg in ([(a, ytop), (a, ybot)], [(b, ytop), (b, ybot)], [(m, ytop), (m, ybot)]): line(seg, a=.55 * (1 - haze * .7), w=1.2)
        hatch([(a, ytop), (m, ytop), (m, ybot), (a, ybot)] if sx < 0 else [(m, ytop), (b, ytop), (b, ybot), (m, ybot)], ang=1.2, gap=max(5, t * .2), a=.16 * (1 - haze))
    block(x, base, w, h, rd, s, floors, haze, gate, tone)                                    # near wing


BRICK = hexc('#C79278'); BRICK2 = hexc('#B5806A'); CREAM = hexc('#EADFCB'); ROOF = hexc('#B5735B'); GLASS = hexc('#6F7A82')
LAWN1 = hexc('#B4C596'); LAWN2 = hexc('#9DB380'); PATH = hexc('#DDD6C7'); STONE = hexc('#BDB7AA'); SKY = hexc('#DCE4E6')
VP = (1200, 528)
def lerp(a, b, t): return a + (b - a) * t
def ell(cx, cy, rx, ry, t0=0, t1=math.pi, n=60): return [(cx + rx * math.cos(lerp(t0, t1, i / n)), cy + ry * math.sin(lerp(t0, t1, i / n))) for i in range(n + 1)]
def band(pts, width, col, a=1):
    path(pts, False); c.set_source_rgba(*col, a); c.set_line_width(width); c.set_line_cap(cairo.LINE_CAP_BUTT); c.set_line_join(cairo.LINE_JOIN_ROUND); c.stroke()
def facade(x0, t0, b0, x1, t1, b1, floors, bays, haze=0, k=1.0):
    """a long brick front running away from us: near edge at x0 (top t0, bottom b0), far edge at x1"""
    P = lambda u, v: (lerp(x0, x1, u), lerp(lerp(t0, t1, u), lerp(b0, b1, u), v))
    col = mix(BRICK, HAZE, haze)
    wash([P(0, 0), P(1, 0), P(1, 1), P(0, 1)], col, a=.95)
    wash([P(0, -.045), P(1, -.045), P(1, 0), P(0, 0)], mix(ROOF, HAZE, haze))          # the roof edge
    pu = lambda t: t / (t + (1 - t) * k)                                                # bays close up with distance
    for f in range(floors + 1):
        v = f / floors
        band([P(0, v), P(1, v)], max(2, abs(b0 - t0) * .012), mix(CREAM, HAZE, haze), .9)
    for i in range(bays):
        u0, u1 = pu((i + .2) / bays), pu((i + .8) / bays)
        line([P(pu(i / bays), 0), P(pu(i / bays), 1)], a=.28 * (1 - haze), w=1, passes=1)
        for f in range(floors):
            v0, v1 = (f + .28) / floors, (f + .8) / floors
            q = [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)]
            path(q, True); c.set_source_rgba(*mix(GLASS, HAZE, haze + .1), .62 * R.uniform(.7, 1)); c.fill()
            um = (u0 + u1) / 2; line([P(um, v0), P(um, v1)], a=.25 * (1 - haze), w=.8, passes=1, col=CREAM)
    hatch([P(0, 0), P(.3, 0), P(.3, 1), P(0, 1)] if x0 < x1 else [P(0, 0), P(.3, 0), P(.3, 1), P(0, 1)], ang=-1.0, gap=9, a=.10)
    line([P(0, -.045), P(1, -.045), P(1, 1), P(0, 1)], closed=True, a=.5 * (1 - haze * .6), w=1.3)
    line([P(0, 0), P(1, 0)], a=.4 * (1 - haze * .6), w=1.1)
def pavilion(x0, x1, ytop, ybase, peak):
    """an end bay of the middle building: three floors under a gable"""
    wash([(x0, ytop), (x1, ytop), (x1, ybase), (x0, ybase)], BRICK, a=.95)
    wash([(x0 - 10, ytop), ((x0 + x1) / 2, peak), (x1 + 10, ytop)], mix(BRICK, CREAM, .25))
    line([(x0 - 10, ytop), ((x0 + x1) / 2, peak), (x1 + 10, ytop)], a=.6); line([(x0 - 10, ytop), (x1 + 10, ytop)], a=.45)
    band([(x0 - 12, ytop + 2), ((x0 + x1) / 2, peak + 2)], 7, ROOF, .9); band([((x0 + x1) / 2, peak + 2), (x1 + 12, ytop + 2)], 7, ROOF, .9)
    h = ybase - ytop
    for f in range(3):
        y0 = ytop + h * (f + .22) / 3; y1 = ytop + h * (f + .78) / 3
        band([(x0, ytop + h * f / 3), (x1, ytop + h * f / 3)], 4, CREAM, .9)
        for i in range(3):
            xa = lerp(x0, x1, (i + .22) / 3); xb = lerp(x0, x1, (i + .78) / 3)
            if f == 2:   # an arch at ground level
                pts = [(xa, y1 + h * .07), (xa, y0 + (xb - xa) * .5)] + ell((xa + xb) / 2, y0 + (xb - xa) * .5, (xb - xa) / 2, (xb - xa) / 2, math.pi, 2 * math.pi, 10) + [(xb, y1 + h * .07)]
                path(pts, True); c.set_source_rgba(*mix(GLASS, (.2, .2, .2), .25), .7); c.fill()
            else:
                c.rectangle(xa, y0, xb - xa, y1 - y0); c.set_source_rgba(*GLASS, .6); c.fill()
    hatch([(x1 - (x1 - x0) * .25, ytop), (x1, ytop), (x1, ybase), (x1 - (x1 - x0) * .25, ybase)], ang=-1.0, gap=7, a=.12)
    line([(x0, ytop), (x0, ybase), (x1, ybase), (x1, ytop)], a=.55)

# ---- paper and a soft, clouded sky
c.set_source_rgb(*PAPER); c.paint()
g = cairo.LinearGradient(0, 0, 0, 600); g.add_color_stop_rgba(0, *hexc('#CFDADF'), 1); g.add_color_stop_rgba(.6, *hexc('#E1E7E6'), 1); g.add_color_stop_rgba(1, *hexc('#EDEEE6'), 1)
c.rectangle(0, 0, W, 600); c.set_source(g); c.fill()
for _ in range(34):      # clouds: soft white heaps with a grey underside
    cx, cy, r = R.uniform(-100, W + 100), R.uniform(20, 380), R.uniform(90, 260)
    for k in range(7):
        ox, oy, rr = cx + R.uniform(-r, r), cy + R.uniform(-r * .25, r * .25), r * R.uniform(.35, .7)
        g = cairo.RadialGradient(ox, oy, 2, ox, oy, rr); g.add_color_stop_rgba(0, 1, 1, .99, .5); g.add_color_stop_rgba(1, 1, 1, .99, 0)
        c.save(); c.translate(0, oy * .45); c.scale(1, .55); c.arc(ox, oy, rr, 0, 7); c.set_source(g); c.fill(); c.restore()
    if R.random() < .5: line([(cx - r * .7, cy + r * .2), (cx + r * .6, cy + r * .2 + R.uniform(-6, 6))], a=.10, w=1, amp=2, passes=1)
# ---- the ground: lawn, lighter far away
g = cairo.LinearGradient(0, 590, 0, H); g.add_color_stop_rgba(0, *LAWN1, 1); g.add_color_stop_rgba(1, *LAWN2, 1)
c.rectangle(0, 588, W, H - 588); c.set_source(g); c.fill()
# ---- a pale block behind, then the far side blocks in haze
wash([(1080, 372), (1262, 372), (1262, 470), (1080, 470)], mix(CREAM, HAZE, .3))
for i in range(6):
    for f in range(3): c.rectangle(1092 + i * 28, 384 + f * 26, 16, 14); c.set_source_rgba(*GLASS, .35); c.fill()
line([(1080, 470), (1080, 372), (1262, 372), (1262, 470)], a=.3)
facade(610, 452, 598, 842, 470, 594, 3, 7, haze=.28, k=1.25)
facade(1790, 452, 598, 1558, 470, 594, 3, 7, haze=.28, k=1.25)
# ---- the middle building: two gabled ends and a lower link with an arcade
wash([(1000, 440), (1400, 440), (1400, 592), (1000, 592)], BRICK2, a=.95)
wash([(992, 420), (1408, 420), (1400, 444), (1000, 444)], ROOF); line([(992, 420), (1408, 420)], a=.5); line([(1000, 444), (1400, 444)], a=.4)
for f in range(3): band([(1000, 444 + 148 * f / 3), (1400, 444 + 148 * f / 3)], 4, CREAM, .9)
for i in range(11):
    xa = 1012 + i * 35.5
    for f in range(2): c.rectangle(xa, 456 + f * 49, 22, 28); c.set_source_rgba(*GLASS, .6); c.fill()
    pts = [(xa, 592), (xa, 562)] + ell(xa + 11, 562, 11, 11, math.pi, 2 * math.pi, 8) + [(xa + 22, 592)]
    path(pts, True); c.set_source_rgba(*mix(GLASS, (.2, .2, .2), .25), .7); c.fill()
line([(1000, 592), (1400, 592)], a=.5)
pavilion(836, 1004, 424, 594, 372); pavilion(1396, 1564, 424, 594, 372)
# ---- the long wings either side, running away from us
facade(-40, 262, 660, 590, 432, 604, 4, 11, k=1.9)
facade(W + 40, 276, 664, 1830, 432, 604, 4, 10, k=1.9)
# ---- paths: a walk along the buildings, a round bed in the middle, sweeping arcs across the lawns
band([(0, 606), (W, 606)], 22, PATH); line([(0, 595), (W, 595)], a=.3); line([(0, 617), (W, 617)], a=.25)
arc1 = ell(1200, 560, 1650, 400, .12, math.pi - .12, 90); band(arc1, 50, PATH)
line(ell(1200, 560, 1650 - 26, 400 - 24, .12, math.pi - .12, 90), a=.33); line(ell(1200, 560, 1650 + 26, 400 + 26, .12, math.pi - .12, 90), a=.33)
wash([(1183, 712), (1217, 712), (1238, 938), (1162, 938)], PATH); line([(1183, 712), (1162, 938)], a=.3); line([(1217, 712), (1238, 938)], a=.3)
for sx in (-1, 1):
    wash([(1200 + sx * 150, 684), (1200 + sx * 168, 698), (1200 + sx * 760, 640), (1200 + sx * 740, 628)], PATH, a=.9)
ring = ell(1200, 690, 176, 34, 0, 2 * math.pi, 80); band(ring, 30, PATH)
wash(ell(1200, 690, 150, 26, 0, 2 * math.pi, 50), LAWN2); line(ell(1200, 690, 150, 26, 0, 2 * math.pi, 60), closed=True, a=.4); line(ell(1200, 690, 202, 42, 0, 2 * math.pi, 70), closed=True, a=.3)
band(ell(1200, 694, 150, 26, .1, math.pi - .1, 40), 6, STONE, .8)
tree(1200, 664, 30); tree(1180, 676, 16); tree(1224, 678, 15)
for _ in range(240):     # mown grass: short pencil ticks, sparser far away
    y = R.uniform(625, 1120); x = R.uniform(0, W); L = (y - 560) * .03
    line([(x, y), (x + R.uniform(-3, 3), y - L)], a=.14, w=.9, amp=.3, passes=1, col=hexc('#5E7350'))
hatch([(0, 960), (W, 960), (W, 1130), (0, 1130)], ang=-.25, gap=26, a=.05)
# ---- trees: a small cone by the middle building, big canopies to the right with a bare one behind
for k in range(7): tree(690 + R.uniform(-18, 18) * (1 - k / 8), 590 - k * 18, 44 - k * 5)
line([(690, 598), (690, 618)], a=.5, w=2)
def twig(x, y, ang, L, depth):
    x2, y2 = x + math.cos(ang) * L, y + math.sin(ang) * L
    line([(x, y), (x2, y2)], a=.5, w=max(.7, depth * .7), amp=1.2, passes=1)
    if depth > 0:
        for _ in range(2): twig(x2, y2, ang + R.uniform(-.6, .6), L * R.uniform(.62, .8), depth - 1)
twig(1930, 420, -1.5, 110, 5); twig(1930, 420, -1.1, 90, 4); twig(1930, 420, -1.95, 90, 4)
for _ in range(26): tree(R.uniform(1620, 1900), R.uniform(470, 580), R.uniform(46, 78))
for _ in range(34): tree(R.uniform(1840, 2330), R.uniform(490, 610), R.uniform(54, 92))
for x in (1700, 1790, 1990, 2140): line([(x, 590), (x + R.uniform(-8, 8), 640)], a=.5, w=2.4)
for _ in range(6): tree(R.uniform(520, 640), R.uniform(560, 600), R.uniform(26, 40))
hatch([(1560, 600), (2400, 600), (2400, 650), (1620, 650)], ang=-.2, gap=6, a=.16)       # shade under the big trees
# ---- foreground: a low curved stone wall with planted beds
wall_c = ell(1200, 470, 2100, 760, .2, math.pi - .2, 90)
wash(wall_c + [(-10, H + 10), (W + 10, H + 10)], mix(STONE, PAPER, .25))
band(wall_c, 56, STONE); line(ell(1200, 470, 2100 - 30, 760 - 28, .2, math.pi - .2, 90), a=.45); line(ell(1200, 470, 2100 + 30, 760 + 30, .2, math.pi - .2, 90), a=.4)
for p in wall_c[::4]: line([(p[0], p[1] - 26), (p[0] + R.uniform(-4, 4), p[1] + 28)], a=.18, w=.9, passes=1)
for x in (270, 735, 1200, 1665, 2130):
    y = 470 + 760 * math.sqrt(max(0, 1 - ((x - 1200) / 2100) ** 2)); w = 150
    wash([(x - w, y - 34), (x + w, y - 34), (x + w * 1.08, y + 44), (x - w * 1.08, y + 44)], mix(STONE, (.4, .38, .34), .18))
    wash([(x - w * .82, y - 22), (x + w * .82, y - 22), (x + w * .9, y + 30), (x - w * .9, y + 30)], hexc('#8C7A66'))
    line([(x - w, y - 34), (x + w, y - 34), (x + w * 1.08, y + 44), (x - w * 1.08, y + 44)], closed=True, a=.5)
    for _ in range(9): tree(x + R.uniform(-w * .7, w * .7), y + R.uniform(-14, 18), R.uniform(14, 24))
hatch([(-10, 1260), (W + 10, 1260), (W + 10, H + 10), (-10, H + 10)], ang=-.6, gap=12, a=.10)
surf.flush()
a = np.frombuffer(surf.get_data(), np.uint8).reshape(H, W, 4)[:, :, [2, 1, 0]].astype(np.float32)
gray = a.mean(axis=2, keepdims=True); a = gray + (a - gray) * .58            # a light wash of colour, mostly pencil
a = 128 + (a - 128) * .88 + 6                                                # gentle contrast: easy on the eyes
rs = np.random.RandomState(3)
grain = np.kron(rs.normal(0, 1, (H // 2, W // 2)).astype(np.float32), np.ones((2, 2), np.float32)) * 2.4 + rs.normal(0, 1, (H, W)).astype(np.float32) * 1.4
a = np.clip(a + grain[:, :, None], 0, 255)
yy, xx = np.mgrid[0:H, 0:W]; v = 1 - .12 * (((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2)
Image.fromarray(np.clip(a * v[:, :, None], 0, 255).astype(np.uint8)).save(sys.argv[1])
