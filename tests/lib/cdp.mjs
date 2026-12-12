// أداة صغيرة لتشغيل Edge/Chrome headless والتحكم فيه بـ DevTools Protocol (من غير أي مكتبات).
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BROWSERS = [
  process.env.BROWSER,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
].filter(Boolean);

export const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function startBrowser() {
  const exe = BROWSERS.find(p => existsSync(p));
  if (!exe) throw new Error("No Chromium-based browser found (set BROWSER=/path/to/chrome)");

  const profile = mkdtempSync(join(tmpdir(), "fr-check-"));
  const port = 9300 + Math.floor(Math.random() * 500);
  const proc = spawn(exe, [
    "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    "--no-first-run", "--no-default-browser-check", "--disable-gpu", "--hide-scrollbars", "about:blank"
  ], { stdio: "ignore" });

  let wsUrl = null;
  for (let i = 0; i < 60 && !wsUrl; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      wsUrl = list.find(t => t.type === "page")?.webSocketDebuggerUrl;
    } catch { /* not ready yet */ }
    if (!wsUrl) await sleep(200);
  }
  if (!wsUrl) throw new Error("DevTools endpoint not reachable");

  const ws = new WebSocket(wsUrl);
  await new Promise(r => ws.addEventListener("open", r, { once: true }));

  let seq = 0;
  const pending = new Map();
  const handlers = [];
  ws.addEventListener("message", ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
    } else if (msg.method) {
      handlers.forEach(fn => fn(msg));
    }
  });

  const send = (method, params = {}) => new Promise((res, rej) => {
    const id = ++seq;
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params }));
  });

  const evaluate = async expression => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };

  const waitFor = async (expression, timeout = 20000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      try { if (await evaluate(expression)) return true; } catch { /* retry */ }
      await sleep(200);
    }
    return false;
  };

  const shot = async (file, full = true) => {
    const metrics = await send("Page.getLayoutMetrics");
    const height = Math.ceil(metrics.cssContentSize?.height || metrics.contentSize.height);
    const width = Math.ceil(metrics.cssLayoutViewport?.clientWidth || metrics.layoutViewport.clientWidth);
    const { data } = await send("Page.captureScreenshot", {
      format: "png", captureBeyondViewport: full,
      ...(full ? { clip: { x: 0, y: 0, width, height, scale: 1 } } : {})
    });
    writeFileSync(file, Buffer.from(data, "base64"));
  };

  const close = async () => {
    try { ws.close(); } catch { /* ignore */ }
    proc.kill();
    await sleep(500);
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* browser may still hold files */ }
  };

  return { send, evaluate, waitFor, shot, close, on: fn => handlers.push(fn) };
}

export function reporter() {
  const checks = [];
  const check = (name, ok, detail = "") => {
    checks.push({ name, ok: Boolean(ok), detail });
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  };
  const summary = () => {
    const failed = checks.filter(c => !c.ok).length;
    console.log(`\n${checks.length - failed}/${checks.length} checks passed`);
    return failed;
  };
  return { checks, check, summary };
}
