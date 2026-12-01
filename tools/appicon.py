# Facet's app icon: a teal rounded square with a white faceted gem. Writes a 1024px PNG (macOS,
# electron-builder makes the .icns from it) and a multi-size .ico (Windows) into build/.
#   python tools/appicon.py
from PIL import Image, ImageDraw

TEAL = (9, 107, 114, 255)
S = 1024
img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.rounded_rectangle((0, 0, S - 1, S - 1), radius=int(S * 0.225), fill=TEAL)

# The gem: a brilliant seen from the front. Crown (flat table on top), girdle, pointed pavilion.
cx, cy = S / 2, S / 2 + S * 0.02
w, top, girdle, tip = S * 0.30, S * 0.29, S * 0.46, S * 0.78
table_w = w * 0.5
pts_outline = [(cx - table_w, top), (cx + table_w, top), (cx + w, girdle), (cx, tip), (cx - w, girdle)]
d.polygon(pts_outline, fill=(255, 255, 255, 255))

# Facets: slightly translucent teal lines over the white so the gem reads as cut glass.
line = (9, 107, 114, 150)
lw = max(4, S // 110)
# girdle
d.line([(cx - w, girdle), (cx + w, girdle)], fill=line, width=lw)
# crown facets: table corners to girdle corners and to girdle midpoints
for sx in (-1, 1):
    d.line([(cx + sx * table_w, top), (cx + sx * w, girdle)], fill=line, width=lw)
    d.line([(cx + sx * table_w, top), (cx + sx * w * 0.45, girdle)], fill=line, width=lw)
# pavilion facets: girdle points to the tip
for x in (cx - w, cx - w * 0.45, cx + w * 0.45, cx + w):
    d.line([(x, girdle), (cx, tip)], fill=line, width=lw)

img.save('build/icon.png', optimize=True)
sizes = [16, 24, 32, 48, 64, 128, 256]
img.resize((256, 256), Image.LANCZOS).save('build/icon.ico', sizes=[(s, s) for s in sizes])
print('ok build/icon.png 1024 and build/icon.ico', sizes)
