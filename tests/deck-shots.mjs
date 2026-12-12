// لقطات نضيفة من الموقع للبريزنتيشن (من غير شريط المعاينة):  node tests/deck-shots.mjs <url> <outDir>
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { startBrowser, sleep } from "./lib/cdp.mjs";

const BASE = (process.argv[2] || "http://127.0.0.1:8766/").replace(/\/?$/, "/");
const OUT = resolve(process.argv[3] || "presentation/assets");
mkdirSync(OUT, { recursive: true });
const b = await startBrowser();
await b.send("Page.enable"); await b.send("Runtime.enable");
const cards = "document.querySelectorAll('#productGrid .product-card:not(.skeleton)').length";
const clean = "document.getElementById('previewPill')?.remove(); document.querySelector('.cursor-glow')?.remove();";
const imagesReady = "(async () => { await Promise.all([...document.images].filter(i => i.getBoundingClientRect().top < innerHeight + 200).map(i => i.decode().catch(() => {}))); return true; })()";

async function open(url, w, h, dpr = 1, mobile = false) {
  await b.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile });
  await b.send("Page.navigate", { url });
  await b.waitFor("document.readyState === 'complete' && !document.getElementById('intro')", 20000);
  await b.waitFor(`${cards} > 0`, 30000);
  await sleep(2500);
}
async function scrollTo(sel, offset = -76) {
  const y = await b.evaluate(`document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect().top + scrollY + ${offset}`);
  const from = await b.evaluate("scrollY");
  for (let i = 1; i <= 12; i++) { await b.evaluate(`scrollTo(0, ${Math.round(from + (y - from) * i / 12)})`); await sleep(60); }
  await sleep(1600);
}
async function shot(name) {
  await b.evaluate(clean); await b.evaluate(imagesReady); await sleep(400);
  await b.shot(join(OUT, `${name}.png`), false);
  console.log("shot", name);
}

await open(BASE, 1440, 900);
await shot("site-home");
await scrollTo("#products"); await shot("site-offers-preview");
await scrollTo("#pricingDemo", -90); await shot("site-pricing");
await open(BASE + "offers.html", 1440, 900);
await scrollTo("#catalogBar", -90); await shot("site-catalog");
await open(BASE + "offers.html", 390, 844, 2, true);
await scrollTo("#productGrid", -80); await shot("site-mobile");
await b.close();
