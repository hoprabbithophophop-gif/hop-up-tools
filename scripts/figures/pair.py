# 本番の画面と説明ページの写しを左右（横長の物は上下）に並べ、判定の1行を付けた絵を作る。compare.mjs が呼ぶ
import sys
from PIL import Image, ImageDraw, ImageFont

real, mine, out, line = sys.argv[1:5]
a, b = Image.open(real).convert("RGB"), Image.open(mine).convert("RGB")
wide = a.width > a.height * 1.3
gap, head, font = 24, 46, ImageFont.truetype("C:/Windows/Fonts/meiryo.ttc", 22)
w = max(a.width, b.width) if wide else a.width + b.width + gap
w = max(w, 1500)


def wrap(text, width, draw):
    rows, cur = [], ""
    for c in text:
        if draw.textlength(cur + c, font=font) > width:
            rows.append(cur)
            cur = c
        else:
            cur += c
    return rows + [cur]


d0 = ImageDraw.Draw(Image.new("RGB", (8, 8)))
rows = wrap(line, w - 20, d0)
h = (a.height + b.height + head * 2 + gap) if wide else (max(a.height, b.height) + head)
img = Image.new("RGB", (w, h + 34 * len(rows) + 20), "#ffffff")
d = ImageDraw.Draw(img)
d.text((8, 8), "本番の画面（差し替えなし）", font=font, fill="#191c1d")
img.paste(a, (0, head))
if wide:
    y = head + a.height + gap
    d.text((8, y + 4), "説明ページの写し", font=font, fill="#191c1d")
    img.paste(b, (0, y + head))
else:
    d.text((a.width + gap + 8, 8), "説明ページの写し", font=font, fill="#191c1d")
    img.paste(b, (a.width + gap, head))
for i, r in enumerate(rows):
    d.text((10, h + 10 + 34 * i), r, font=font, fill="#b00020" if not line.startswith("合格") else "#191c1d")
img.save(out)
