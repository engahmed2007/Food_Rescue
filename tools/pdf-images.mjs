// بيطلّع صور JPEG المضمّنة في ملف PDF (الـ streams اللي فلترها DCTDecode):  node tools/pdf-images.mjs file.pdf outDir
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const [file, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const buf = readFileSync(file);
const text = buf.toString("latin1");
const re = /<<([^]*?)>>\s*stream\r?\n/g;
let m, n = 0;
while ((m = re.exec(text))) {
  const dict = m[1];
  if (!/\/DCTDecode/.test(dict) || !/\/Subtype\s*\/Image/.test(dict)) continue;
  const start = m.index + m[0].length;
  const len = Number((dict.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/) || [])[1]);
  const end = len ? start + len : text.indexOf("endstream", start);
  const w = (dict.match(/\/Width\s+(\d+)/) || [])[1], h = (dict.match(/\/Height\s+(\d+)/) || [])[1];
  writeFileSync(`${out}/pdf-${++n}-${w}x${h}.jpg`, buf.subarray(start, end));
}
console.log(`extracted ${n} JPEG images`);
