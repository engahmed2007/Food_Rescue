// سيرفر محلي للموقع من غير كاش (عشان أي تعديل يبان على طول بعد Refresh):
//   node tools/serve.mjs                     → http://127.0.0.1:8766/   (فولدر web)
//   node tools/serve.mjs 8080                → بورت تاني
//   node tools/serve.mjs 8777 android/build/assets/www   → نفس الملفات اللي جوه الـ APK
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";

const PORT = Number(process.argv[2]) || 8766;
const ROOT = resolve(process.argv[3] || "web");
const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon"
};

createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    let file = normalize(join(ROOT, path));
    if (!file.startsWith(ROOT)) { res.writeHead(403).end("Forbidden"); return; }
    if ((await stat(file).catch(() => null))?.isDirectory()) file = join(file, "index.html");
    const body = await readFile(file);
    res.writeHead(200, {
      "Content-Type": TYPES[extname(file).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-store"
    });
    res.end(body);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }).end("Not found");
  }
}).listen(PORT, "127.0.0.1", () => console.log(`Food Rescue: http://127.0.0.1:${PORT}/  (${ROOT}, no cache)`));


