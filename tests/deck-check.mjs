// لقطة لكل شريحة بعد ما الحركة تخلص + لوحة مجمّعة، وبيدوّر على نص طالع برّه الشريحة:
//   node tests/deck-check.mjs presentation/index.html presentation/review
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { startBrowser, sleep } from "./lib/cdp.mjs";

const page = resolve(process.argv[2] || "presentation/index.html");
const OUT = resolve(process.argv[3] || "presentation/review");
mkdirSync(OUT, { recursive: true });
const url = "file:///" + page.split(String.fromCharCode(92)).join("/");

const b = await startBrowser();
const errors = [];
b.on(m => { if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); });
await b.send("Page.enable"); await b.send("Runtime.enable");
await b.send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
await b.send("Page.navigate", { url: url + "#1" });
await b.waitFor("document.readyState === 'complete' && document.fonts.status === 'loaded'", 30000);
const total = await b.evaluate("document.querySelectorAll('.slide').length");
const shots = [];
for (let i = 1; i <= total; i++) {
  await b.evaluate(`location.hash = '#${i}'; dispatchEvent(new KeyboardEvent('keydown', {key: 'Home'}));`);
  await b.evaluate(`(() => { for (let k = 1; k < ${i}; k++) dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowRight'})); document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Home'})); for (let k = 1; k < ${i}; k++) document.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowRight'})); })()`);
  await sleep(3200);
  // عناصر طالعة برّه حدود الشريحة أو نص مقصوص
  const issues = await b.evaluate(`(() => {
    const s = document.querySelector('.slide.active'); const r = s.getBoundingClientRect(); const out = [];
    s.querySelectorAll('h1,h2,h3,p,li,b,span,strong,small,code,.card,.browser,img').forEach(el => {
      const e = el.getBoundingClientRect(); if (!e.width || !e.height) return;
      if (e.right > r.right + 2 || e.left < r.left - 2 || e.bottom > r.bottom + 2 || e.top < r.top - 2) {
        if (!el.closest('.photo') && !el.closest('.browser img')) out.push(el.tagName + ':' + (el.textContent || el.className).trim().slice(0, 40));
      }
      if (/^(P|LI|SPAN|B|STRONG|SMALL|H1|H2|H3)$/.test(el.tagName) && el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== 'visible') out.push('clipped:' + el.textContent.trim().slice(0, 40));
    });
    return out.slice(0, 6);
  })()`);
  const name = `slide-${String(i).padStart(2, "0")}.png`;
  await b.shot(join(OUT, name), false);
  shots.push(name);
  console.log(name, issues.length ? "ISSUES: " + issues.join(" | ") : "ok");
}
const sheet = `<!doctype html><meta charset="utf-8"><style>body{margin:0;padding:10px;background:#222;display:grid;grid-template-columns:repeat(4,480px);gap:10px}img{width:480px;height:270px;display:block}figure{margin:0;color:#ccc;font:14px system-ui}</style>` +
  shots.map((s, i) => `<figure><img src="${s}"><figcaption>${i + 1}</figcaption></figure>`).join("");
writeFileSync(join(OUT, "sheet.html"), sheet);
await b.send("Emulation.setDeviceMetricsOverride", { width: 1970, height: 1600, deviceScaleFactor: 1, mobile: false });
await b.send("Page.navigate", { url: "file:///" + join(OUT, "sheet.html").split(String.fromCharCode(92)).join("/") });
await b.waitFor("[...document.images].every(i => i.complete)", 30000); await sleep(300);
await b.shot(join(OUT, "sheet.png"), true);
console.log(errors.length ? "JS ERRORS: " + errors.join(" | ") : "no JS errors");
await b.close();
