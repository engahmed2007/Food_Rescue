// بيرسم أيقونة التطبيق PNG لكل كثافة شاشة (لأندرويد 7، الأحدث بيستخدم الأيقونة المتجهة):
//   node tools/render-icons.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { startBrowser, sleep } from "../tests/lib/cdp.mjs";

const SIZES = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const leaf = "M24 8c-8 0-14 3.5-15.3 11.6-.3 2 .4 3.9 1.6 5.1 1.2-3.6 3.6-6.8 7.7-9.4-3.4 3-5.4 6-6.2 9.4C20 25 24.4 19.6 24 8Z";
const html = s => `<!doctype html><style>html,body{margin:0;background:transparent}</style>
<svg width="${s}" height="${s}" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
  <rect x="2" y="2" width="44" height="44" rx="12" fill="#071D15"/>
  <g transform="translate(5.6 4.4) scale(1.2)"><path d="${leaf}" fill="#D4F07A"/></g>
</svg>`;

const b = await startBrowser();
await b.send("Page.enable");
for (const [density, size] of Object.entries(SIZES)) {
  const file = resolve(tmpdir(), `fr-icon-${size}.html`);
  writeFileSync(file, html(size));
  await b.send("Emulation.setDeviceMetricsOverride", { width: size, height: size, deviceScaleFactor: 1, mobile: false });
  await b.send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
  await b.send("Page.navigate", { url: "file:///" + file.split(String.fromCharCode(92)).join("/") });
  await sleep(300);
  const dir = resolve("android/res", `mipmap-${density}`);
  mkdirSync(dir, { recursive: true });
  const { data } = await b.send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: size, height: size, scale: 1 } });
  writeFileSync(join(dir, "ic_launcher.png"), Buffer.from(data, "base64"));
  console.log(`mipmap-${density}/ic_launcher.png ${size}px`);
}
await b.close();
