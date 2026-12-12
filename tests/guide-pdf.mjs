// بيطبع دليل الفريق PDF (A4) بأرقام صفحات، وبيطلّع صورة لكل صفحة للمراجعة:
//   node tests/guide-pdf.mjs docs/team-guide/index.html docs/team-guide/دليل_الفريق.pdf
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { startBrowser, sleep } from "./lib/cdp.mjs";

const page = resolve(process.argv[2] || "docs/team-guide/index.html");
const out = resolve(process.argv[3] || "docs/team-guide/team-guide.pdf");
const b = await startBrowser();
await b.send("Page.enable");
await b.send("Page.navigate", { url: "file:///" + page.split(String.fromCharCode(92)).join("/") });
await b.waitFor("document.readyState === 'complete' && document.fonts.status === 'loaded'", 30000);
await b.evaluate("Promise.all([...document.images].map(i => i.decode().catch(() => {})))");
await sleep(800);
const label = process.argv[4] || "Food Rescue · Team guide";   // اسم الملف اللي في ذيل كل صفحة
const footer = `<div style="width:100%;font-size:8px;font-family:Segoe UI,Arial;color:#7a8a82;padding:0 14mm;display:flex;justify-content:space-between;direction:ltr">
  <span>${label}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`;
const { data } = await b.send("Page.printToPDF", {
  printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true,
  headerTemplate: "<div></div>", footerTemplate: footer
});
const buf = Buffer.from(data, "base64");
writeFileSync(out, buf);
const pages = (buf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
console.log("wrote", out, (buf.length / 1024 / 1024).toFixed(1), "MB,", pages, "pages");
await b.close();
