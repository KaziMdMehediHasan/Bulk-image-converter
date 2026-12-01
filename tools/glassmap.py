# Displacement map for the liquid-glass knobs (toggle switch and quality slider share it).
#
# The renderer bends the backdrop behind a knob with an SVG feDisplacementMap whose map is one of
# these PNGs, stretched over the knob (see Background.tsx / Switch.tsx). Red moves samples in x,
# green in y, 128 = no move. Chromium multiplies both axes by the element's WIDTH, so magnitudes
# below are in units of knob width.
#
# The field has two parts, continuous everywhere so nothing is torn or duplicated:
#   body : true magnification, a pull toward the centre proportional to the distance from it, so
#          whatever lies under the knob swells a little (the track bends where it enters);
#   rim  : an OUTWARD pull along the edge normal, so the rim shows what sits just beyond the knob.
#          Over a coloured track that leaves a band of the page around the colour, which is what
#          makes the knob read as clear glass instead of a tinted pill.
#
# Regenerate the shipped maps with:
#   python tools/glassmap.py src/renderer/src/assets/switch-map.png 384 256 0.5  0.06 0.25 0.08 1.0 0.6
# The quality slider's knob is the toggle knob (30x20 over a 14px track) and shares this map and
# the #switch filter. Displacements are in units of knob WIDTH, so a knob of another height would
# need interior and rimFrac rescaled by its height ratio to bend by the same number of pixels.
# args: out W H rFrac interior rimFrac edgeOut rimPow [xGain]
#   W H      map size; keep the knob's aspect ratio (30x20)
#   rFrac    corner radius as a fraction of height (0.5 = stadium)
#   interior body magnification
#   rimFrac  rim band width as a fraction of height
#   edgeOut  outward sample distance at the very edge
#   rimPow   rim ramp sharpness
#   xGain    damping of the horizontal component (the ends sit close to the knob's edge)
import math
import sys
from PIL import Image

out = sys.argv[1]
W, H = int(sys.argv[2]), int(sys.argv[3])
rFrac, interior, rimFrac, edgeOut, rimPow = (float(a) for a in sys.argv[4:9])
xGain = float(sys.argv[9]) if len(sys.argv) > 9 else 0.6
ASPECT = W / H
R = rFrac * H
img = Image.new('RGB', (W, H), (128, 128, 128))
px = img.load()


def smooth(a):
    a = min(max(a, 0.0), 1.0)
    return a * a * (3 - 2 * a)


cx0, cy0 = W / 2, H / 2
for y in range(H):
    for x in range(W):
        cx, cy = x + 0.5, y + 0.5
        # Rounded-rectangle signed distance: project onto the inner rectangle (the shape shrunk by R).
        sx = min(max(cx, R), W - R)
        sy = min(max(cy, R), H - R)
        dx, dy = cx - sx, cy - sy
        dist = math.hypot(dx, dy)
        if dist > 1e-6:
            nx, ny = dx / dist, dy / dist
            depth = max(0.0, R - dist)
        else:
            # Inside the inner rectangle: nearest edge is a straight side.
            ex, ey = min(cx, W - cx), min(cy, H - cy)
            if ex < ey:
                nx, ny, depth = math.copysign(1, cx - cx0), 0.0, ex
            else:
                nx, ny, depth = 0.0, math.copysign(1, cy - cy0), ey
        rim = smooth(1 - depth / (rimFrac * H)) ** rimPow
        magx = -interior * (cx - cx0) / (W / 2)
        magy = -interior * (cy - cy0) / (H / 2)
        vx = (1 - rim) * magx + rim * edgeOut * nx
        vy = (1 - rim) * magy + rim * edgeOut * ny
        px[x, y] = (int(round(128 + vx * 127 / ASPECT * xGain)), int(round(128 + vy * 127)), 128)
img.save(out, optimize=True)
print('ok', out)
