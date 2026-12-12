// لقطات لكل قسم بعد السكرول إليه (الحركة بتشتغل فعليًا):  node tests/sections.mjs <url> <outDir> <desktop|mobile>
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { startBrowser, sleep } from "./lib/cdp.mjs";

const [url, outDir, mode = "desktop"] = process.argv.slice(2);
const OUT = resolve(outDir);
mkdirSync(OUT, { recursive: true });
const b = await startBrowser();
const errors = [];
b.on(msg => {
  if (msg.method === "Runtime.exceptionThrown") errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
  if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") errors.push("console: " + msg.params.args.map(a => a.value ?? a.description ?? "").join(" "));
});
await b.send("Page.enable"); await b.send("Runtime.enable");
const mobile = mode === "mobile";
await b.send("Emulation.setDeviceMetricsOverride", mobile ? { width: 390, height: 844, deviceScaleFactor: 2, mobile: true } : { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await b.send("Page.navigate", { url });
await b.waitFor("document.readyState === 'complete' && !document.getElementById('intro')", 15000);
await b.waitFor("document.querySelectorAll('#productGrid .product-card:not(.skeleton)').length > 0", 15000);
await sleep(2000);

// نسكرول بالتدريج زي المستخدم عشان ScrollTrigger يشتغل
async function scrollToY(y) {
  const cur = await b.evaluate("window.scrollY");
  const steps = Math.max(1, Math.ceil(Math.abs(y - cur) / 300));
  for (let i = 1; i <= steps; i++) { await b.evaluate(`window.scrollTo(0, ${Math.round(cur + (y - cur) * i / steps)})`); await sleep(60); }
  await sleep(900);
}
const targets = ["#products", "#how-it-works", "#impact", "#sellers", "#pricingDemo", ".seller-cta", "#faq", ".site-footer"];
for (const sel of targets) {
  const y = await b.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); return el ? el.getBoundingClientRect().top + window.scrollY - 70 : 0; })()`);
  await scrollToY(y);
  await b.shot(join(OUT, `${mode}-${sel.replace(/[#.]/g, "")}.png`), false);
}
// القسم المثبّت: لقطات في نص الرحلة
if (!mobile) {
  const howY = await b.evaluate("document.querySelector('#how-it-works').getBoundingClientRect().top + window.scrollY");
  for (const frac of [0.35, 0.7]) {
    await scrollToY(howY + 1200 * frac);
    await b.shot(join(OUT, `${mode}-journey-${Math.round(frac * 100)}.png`), false);
  }
}
const layout = await b.evaluate("({inner: innerWidth, scroll: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight})");
console.log("layout", JSON.stringify(layout));
console.log(errors.length ? "ERRORS:\n" + errors.join("\n") : "no JS errors");
await b.close();
