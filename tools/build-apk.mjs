// بيبني تطبيق الأندرويد (APK موقّع) من غير Android Studio ولا Gradle:
//   node tools/build-apk.mjs                 → dist/FoodRescue.apk
//
// محتاج في .tools/: jdk (Java 17)، build-tools/34.0.0 (aapt2, d8, zipalign, apksigner)، platforms/android-34/android.jar
// الخطوات: نسخ الموقع لـ assets/www + المكتبات محليًا ← aapt2 (الموارد والمانيفست) ← javac ← d8 (dex) ← zipalign ← apksigner
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, copyFileSync } from "node:fs";
import { join, resolve, relative } from "node:path";
import { createHash, randomBytes } from "node:crypto";

const ROOT = resolve(".");
const T = join(ROOT, ".tools");
const A = join(ROOT, "android");
const B = join(A, "build");
const OUT_APK = join(ROOT, "dist", "FoodRescue.apk");
const VERSION_NAME = process.env.VERSION_NAME || "1.0.0";
const VERSION_CODE = process.env.VERSION_CODE || "1";

const findDir = (base, pred) => readdirSync(base).map(n => join(base, n)).find(p => statSync(p).isDirectory() && pred(p));
const JDK = existsSync(join(T, "jdk")) ? findDir(join(T, "jdk"), p => existsSync(join(p, "bin", "javac.exe"))) : null;
if (!JDK) throw new Error("JDK not found in .tools/jdk");
const BT = join(T, "android-sdk", "build-tools", "34.0.0");
const ANDROID_JAR = join(T, "android-sdk", "platforms", "android-34", "android.jar");
for (const f of [join(BT, "aapt2.exe"), join(BT, "d8.bat"), join(BT, "zipalign.exe"), join(BT, "apksigner.bat"), ANDROID_JAR]) {
  if (!existsSync(f)) throw new Error(`missing ${relative(ROOT, f)}`);
}
const env = { ...process.env, JAVA_HOME: JDK, PATH: `${join(JDK, "bin")};${process.env.PATH}` };
const run = (cmd, args, opts = {}) => {
  const isBat = cmd.endsWith(".bat");
  try {
    const out = execFileSync(isBat ? "cmd.exe" : cmd, isBat ? ["/c", cmd, ...args] : args, { env, stdio: ["ignore", "pipe", "pipe"], ...opts });
    return out.toString();
  } catch (e) {
    console.error(`\n✖ ${cmd.split(/[\\/]/).pop()} failed:\n${e.stdout?.toString() || ""}${e.stderr?.toString() || ""}`);
    process.exit(1);
  }
};
const step = name => console.log(`\n▸ ${name}`);

rmSync(B, { recursive: true, force: true });
mkdirSync(B, { recursive: true });

// ---------- 1) الموقع جوه assets/www ----------
step("copy web → assets/www");
const WWW = join(B, "assets", "www");
mkdirSync(join(WWW, "vendor"), { recursive: true });
const WEB_FILES = ["index.html", "offers.html", "credits.html", "style.css", "supabase.js", "app.js", "orders.js", "seller.js",
  "admin.js", "account.js", "select.js", "pricing.js", "landing.js"];
for (const f of WEB_FILES) copyFileSync(join(ROOT, "web", f), join(WWW, f));
cpSync(join(ROOT, "web", "models"), join(WWW, "models"), { recursive: true });
const VENDOR = {
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.js": "supabase-umd.js",
  "https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js": "gsap.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/ScrollTrigger.min.js": "ScrollTrigger.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/MotionPathPlugin.min.js": "MotionPathPlugin.min.js",
  "https://cdn.jsdelivr.net/npm/lenis@1.1.13/dist/lenis.min.js": "lenis.min.js"
};
for (const page of ["index.html", "offers.html"]) {
  let html = readFileSync(join(WWW, page), "utf8");
  for (const [url, file] of Object.entries(VENDOR)) {
    if (!html.includes(url)) throw new Error(`${page}: expected script ${url}`);
    html = html.split(`src="${url}"`).join(`src="vendor/${file}"`);
  }
  writeFileSync(join(WWW, page), html);
}
for (const file of Object.values(VENDOR)) copyFileSync(join(A, "vendor", file), join(WWW, "vendor", file));
const assetCount = (function count(d) { return readdirSync(d).reduce((n, f) => n + (statSync(join(d, f)).isDirectory() ? count(join(d, f)) : 1), 0); })(WWW);
console.log(`  ${assetCount} files`);

// ---------- 2) الموارد والمانيفست ----------
step("aapt2 compile + link");
run(join(BT, "aapt2.exe"), ["compile", "--dir", join(A, "res"), "-o", join(B, "res.zip")]);
run(join(BT, "aapt2.exe"), ["link", "-o", join(B, "base.apk"), "-I", ANDROID_JAR, "--manifest", join(A, "AndroidManifest.xml"),
  "-A", join(B, "assets"), "--min-sdk-version", "24", "--target-sdk-version", "34",
  "--version-code", VERSION_CODE, "--version-name", VERSION_NAME, "--auto-add-overlay", join(B, "res.zip")]);

// ---------- 3) Java → dex ----------
step("javac + d8");
writeFileSync(join(A, "src", "com", "foodrescue", "app", "BuildInfo.java"),
  `package com.foodrescue.app;\n\n/** بيتكتب أوتوماتيك من tools/build-apk.mjs */\nfinal class BuildInfo {\n    static final String VERSION_NAME = "${VERSION_NAME}";\n    private BuildInfo() {}\n}\n`);
const sources = [];
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : p.endsWith(".java") && sources.push(p); } })(join(A, "src"));
mkdirSync(join(B, "classes"), { recursive: true });
run(join(JDK, "bin", "javac.exe"), ["-encoding", "UTF-8", "-source", "8", "-target", "8", "-Xlint:-options", "-bootclasspath", ANDROID_JAR,
  "-d", join(B, "classes"), ...sources]);
const classes = [];
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : p.endsWith(".class") && classes.push(p); } })(join(B, "classes"));
mkdirSync(join(B, "dex"), { recursive: true });
run(join(BT, "d8.bat"), ["--release", "--min-api", "24", "--lib", ANDROID_JAR, "--output", join(B, "dex"), ...classes]);
console.log(`  ${sources.length} java → ${classes.length} classes → classes.dex`);

// ---------- 4) dex جوه الـ APK + zipalign ----------
step("package + zipalign");
execFileSync("python", ["-c", `
import zipfile, sys
with zipfile.ZipFile(sys.argv[1], 'a', zipfile.ZIP_DEFLATED) as z:
    z.write(sys.argv[2], 'classes.dex')
`, join(B, "base.apk"), join(B, "dex", "classes.dex")]);
run(join(BT, "zipalign.exe"), ["-p", "-f", "4", join(B, "base.apk"), join(B, "aligned.apk")]);

// ---------- 5) التوقيع ----------
step("sign");
const KEYS = join(A, "keys");
const KS = join(KEYS, "food-rescue-release.jks");
const PASS_FILE = join(KEYS, "keystore-password.txt");
mkdirSync(KEYS, { recursive: true });
if (!existsSync(KS)) {
  const pass = randomBytes(18).toString("base64url");
  writeFileSync(PASS_FILE, pass);
  run(join(JDK, "bin", "keytool.exe"), ["-genkeypair", "-keystore", KS, "-storetype", "PKCS12", "-alias", "foodrescue",
    "-keyalg", "RSA", "-keysize", "2048", "-validity", "10000", "-storepass", pass, "-keypass", pass,
    "-dname", "CN=Food Rescue, OU=Graduation Project, O=Food Rescue, C=EG"]);
  console.log("  new release key → android/keys/ (احتفظ بيه: أي تحديث للتطبيق لازم يتوقّع بنفس المفتاح)");
}
const pass = readFileSync(PASS_FILE, "utf8").trim();
mkdirSync(join(ROOT, "dist"), { recursive: true });
run(join(BT, "apksigner.bat"), ["sign", "--ks", KS, "--ks-key-alias", "foodrescue", "--ks-pass", `pass:${pass}`, "--key-pass", `pass:${pass}`,
  "--min-sdk-version", "24", "--out", OUT_APK, join(B, "aligned.apk")]);

// ---------- 6) تحقق ----------
step("verify");
console.log(run(join(BT, "apksigner.bat"), ["verify", "--verbose", "--min-sdk-version", "24", OUT_APK]).split("\n").filter(l => /Verifies|v1|v2|v3|Number of signers/.test(l)).join("\n"));
console.log(run(join(BT, "aapt2.exe"), ["dump", "badging", OUT_APK]).split("\n").filter(l => /^(package|sdkVersion|targetSdkVersion|application-label:|launchable-activity|uses-permission)/.test(l)).join("\n"));
const apk = readFileSync(OUT_APK);
console.log(`\n✔ ${relative(ROOT, OUT_APK)}  ${(apk.length / 1024 / 1024).toFixed(2)} MB  sha256 ${createHash("sha256").update(apk).digest("hex").slice(0, 16)}…`);
