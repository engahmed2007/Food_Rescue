// بيطلّع البريزنتيشن PDF (شريحة في كل صفحة، 1920×1080):  node tests/deck-pdf.mjs presentation/index.html presentation/Food-Rescue.pdf
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { startBrowser, sleep } from "./lib/cdp.mjs";
const page = resolve(process.argv[2] || "presentation/index.html");
const out = resolve(process.argv[3] || "presentation/Food-Rescue.pdf");
const b = await startBrowser();
await b.send("Page.enable");
await b.send("Page.navigate", { url: "file:///" + page.split(String.fromCharCode(92)).join("/") + "?print" });
await b.waitFor("document.readyState === 'complete' && document.fonts.status === 'loaded'", 30000);
await b.evaluate("Promise.all([...document.images].map(i => i.decode().catch(() => {})))");
await sleep(800);
const { data } = await b.send("Page.printToPDF", { printBackground: true, preferCSSPageSize: true, paperWidth: 20, paperHeight: 11.25, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 });
writeFileSync(out, Buffer.from(data, "base64"));
console.log("wrote", out, (Buffer.from(data, "base64").length / 1024 / 1024).toFixed(1), "MB");
await b.close();
