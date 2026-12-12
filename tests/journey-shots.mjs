// صور لقسم "من الرف لبيتك" في كذا مرحلة من السكرول (كمبيوتر وموبايل)، للمراجعة بالعين:
//   node tests/journey-shots.mjs http://127.0.0.1:8766/ docs/screenshots/journey
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { startBrowser, sleep } from "./lib/cdp.mjs";

const URL_ = process.argv[2] || "http://127.0.0.1:8766/";
const OUT = resolve(process.argv[3] || "docs/screenshots/journey");
mkdirSync(OUT, { recursive: true });
const b = await startBrowser();
const errors = [];
b.on(m => { if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); });
await b.send("Page.enable"); await b.send("Runtime.enable");

async function open(width, height, mobile) {
  await b.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  await b.send("Page.navigate", { url: URL_ });
  await b.waitFor("document.readyState === 'complete'");
  await b.evaluate("sessionStorage.setItem('fr_intro', '1')");
  await b.send("Page.reload", {});
  await b.waitFor("document.readyState === 'complete' && !!window.ScrollTrigger");
  await sleep(2500);
}
const range = () => b.evaluate(`(() => { const s = document.getElementById("how-it-works"); const top = s.getBoundingClientRect().top + scrollY; return [top, top + s.offsetHeight - innerHeight]; })()`);
const go = async y => { await b.evaluate(`window.scrollTo(0, ${Math.round(y)}); ScrollTrigger.update()`); await sleep(1600); };

const STOPS = [0, .12, .25, .42, .55, .72, .84, 1];
for (const [name, w, h, mob] of [["desktop", 1440, 900, false], ["laptop", 1280, 680, false], ["mobile", 390, 844, true]]) {
  await open(w, h, mob);
  const [a, z] = await range();
  console.log(name, "range", Math.round(a), Math.round(z));
  for (const p of STOPS) {
    await go(a + (z - a) * p);
    await b.shot(join(OUT, `${name}-${String(Math.round(p * 100)).padStart(3, "0")}.png`), false);
  }
}
console.log("JS errors:", errors.length ? errors : "none");
await b.close();
