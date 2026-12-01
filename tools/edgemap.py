# Displacement + sheen map for the scroll-edge glass (see .content in global.css and #scroll-edge
# in Background.tsx). The map is stretched over the whole scroller. Its middle is neutral; in a
# band of BAND px at the top and at the bottom the content is shown as a glass rim would show it:
#
#   green  : vertical displacement (128 = none). Inside the band a pixel at depth d from the edge
#            samples from y' = d + (BAND - d) * m(d), with m running from REACH at the edge to 1 at
#            the band's inner line. With REACH 2 that is an exact MIRROR of the strip just inside
#            the band, folded on the inner line (continuous there, so nothing tears), the way a
#            thick glass rim reflects what lies next to it; a REACH above 2 squeezes the reflection
#            a little toward the edge. Below 2 the band shows less content than its own height and
#            the reflection smears into a blur. REACH * BAND px of content feed the band, so the
#            scroller's padding matches it and a card at rest is not reflected.
#   blue   : edge coverage (128 = none, 255 = full), strongest at the very edge. The filter uses it
#            twice: to fade the reflection out toward the edge, so there is no hard cut where the
#            content leaves the viewport, and for a faint sheen of light on the rim.
#   red    : 128 (no horizontal displacement).
#
#   python tools/edgemap.py src/renderer/src/assets/edge-map.png
# The band is a fraction of the scroller's height (BAND px at REF px tall), so it scales a little
# with the window. The filter confines its work to subregions of height 0.046 at each end, so keep
# BAND / REF below that.
import sys
from PIL import Image

BAND, REF, REACH = 28, 650, 2.0
out = sys.argv[1]
W, H = 16, 1024
frac = BAND / REF
img = Image.new('RGB', (W, H), (128, 128, 128))
px = img.load()
for y in range(H):
    t = (y + 0.5) / H
    if t < frac:
        d, sign = t / frac, 1
    elif t > 1 - frac:
        d, sign = (1 - t) / frac, -1
    else:
        continue
    # d is the depth into the band as a fraction (0 at the edge, 1 at the inner line)
    m = 1 + (REACH - 1) * (1 - d)
    disp = (1 - d) * m  # in units of BAND; REACH at the edge, 0 at the inner line
    g = int(round(128 + sign * 127 * disp / REACH))
    cover = (1 - d) ** 1.3
    b = int(round(128 + 127 * cover))
    for x in range(W):
        px[x, y] = (128, g, b)
img.save(out, optimize=True)
print('ok', out, 'reach px', BAND * REACH)
