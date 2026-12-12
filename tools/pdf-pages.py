"""بيحوّل صفحات PDF لصور PNG ولوحة مجمّعة للمراجعة:  python tools/pdf-pages.py file.pdf outDir [scale]"""
import sys, os
import pypdfium2 as pdfium
from PIL import Image
pdf, out = sys.argv[1], sys.argv[2]
scale = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0
os.makedirs(out, exist_ok=True)
doc = pdfium.PdfDocument(pdf)
thumbs = []
for i in range(len(doc)):
    img = doc[i].render(scale=scale).to_pil()
    img.save(os.path.join(out, f"page-{i+1:02d}.png"))
    t = img.copy(); t.thumbnail((300, 425)); thumbs.append(t)
cols = 5; rows = (len(thumbs) + cols - 1) // cols
sheet = Image.new("RGB", (cols * 310, rows * 435), "#333")
for k, t in enumerate(thumbs):
    sheet.paste(t, ((k % cols) * 310 + 5, (k // cols) * 435 + 5))
sheet.save(os.path.join(out, "sheet.png"))
print(len(doc), "pages ->", out)
