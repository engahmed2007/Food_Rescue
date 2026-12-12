// لوحة معاينة لصور مرشّحة: بتحمّل كل صورة من الـ CDN وبتطلع لقطة واحدة فيها كل الصور بأسمائها،
// وبتطبع اللي فشل تحميله.   node tests/contact-sheet.mjs tools/photo-candidates.json <out.png> [group,...]
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
import { startBrowser, sleep } from "./lib/cdp.mjs";

const [listFile, out, only] = process.argv.slice(2);
const groups = JSON.parse(readFileSync(listFile, "utf8"));
const wanted = only ? only.split(",") : Object.keys(groups);
const url = id => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=220&h=160&q=55`;

const cells = wanted.flatMap(g => groups[g].map((id, i) => `
  <figure data-id="${id}"><img src="${url(id)}" referrerpolicy="no-referrer"><figcaption>${g} ${i + 1}</figcaption></figure>`)).join("");
const html = `<!doctype html><meta charset="utf-8"><style>
  body{margin:0;padding:8px;font:12px system-ui;background:#fff;display:grid;grid-template-columns:repeat(8,220px);gap:6px}
  figure{margin:0;border:1px solid #ccc}img{width:220px;height:160px;object-fit:cover;display:block;background:#f2c}figcaption{padding:2px 4px;font-weight:700}
</style>${cells}`;
const page = resolve(tmpdir(), "fr-contact.html");
writeFileSync(page, html);

const b = await startBrowser();
await b.send("Page.enable");
await b.send("Emulation.setDeviceMetricsOverride", { width: 8 * 226 + 16, height: 900, deviceScaleFactor: 1, mobile: false });
await b.send("Page.navigate", { url: "file:///" + page.replace(/\\/g, "/") });
await b.waitFor("[...document.images].every(i => i.complete)", 90000);
await sleep(500);
const failed = await b.evaluate("[...document.images].filter(i => !i.naturalWidth).map(i => i.closest('figure').dataset.id + ' (' + i.closest('figure').textContent.trim() + ')')");
await b.shot(resolve(out), true);
console.log(`images: ${wanted.reduce((n, g) => n + groups[g].length, 0)}, failed: ${failed.length}`);
failed.forEach(f => console.log("FAILED", f));
await b.close();
