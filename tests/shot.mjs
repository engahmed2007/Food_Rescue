// لقطات سريعة للصفحة بعد ما الحركة تخلص:  node tests/shot.mjs <url> <outDir> [scrollTo selector]
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { startBrowser, sleep } from "./lib/cdp.mjs";

const [url, outDir, target] = process.argv.slice(2);
const OUT = resolve(outDir || "docs/screenshots/after");
mkdirSync(OUT, { recursive: true });
const b = await startBrowser();
const errors = [];
b.on(msg => {
  if (msg.method === "Runtime.exceptionThrown") errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
  if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") errors.push("console: " + msg.params.args.map(a => a.value ?? a.description ?? "").join(" "));
});
await b.send("Page.enable"); await b.send("Runtime.enable");

async function capture(name, w, h, dpr, mobile) {
  await b.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile });
  await b.send("Page.navigate", { url });
  await b.waitFor("document.readyState === 'complete' && !document.getElementById('intro')", 15000);
  await b.waitFor("document.querySelectorAll('#productGrid .product-card:not(.skeleton)').length > 0", 15000);
  await sleep(2500);
  if (target) { await b.evaluate(`document.querySelector(${JSON.stringify(target)}).scrollIntoView({block:'start'})`); await sleep(1800); }
  await b.shot(join(OUT, `${name}.png`), false);
  console.log("shot", name);
}
await capture("desktop-hero", 1440, 900, 1, false);
await capture("mobile-hero", 390, 844, 2, true);
console.log(errors.length ? "ERRORS:\n" + errors.join("\n") : "no JS errors");
await b.close();
