// بيبني web/offers.html من web/index.html (نفس الهيدر والنوافذ والسكريبتات) + web/pages/offers.main.html
// عشان الصفحتين يفضلوا متطابقين، وبيحط رقم نسخة (?v=) على كل ملف CSS/JS عشان المتصفح ما يعرضش نسخة قديمة من الكاش.
// شغّله بعد أي تعديل في الموقع:
//   node tools/build-pages.mjs          (بيكتب الملفات)
//   node tools/build-pages.mjs --check  (بيفشل لو الصفحات مش متحدّثة، مفيد في CI)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";

const check = process.argv.includes("--check");
const hash = file => createHash("sha1").update(readFileSync(`web/${file}`)).digest("hex").slice(0, 8);

// رقم النسخة = أول 8 حروف من بصمة محتوى الملف، فبيتغيّر لوحده مع أي تعديل
const stamp = html => html.replace(/(href|src)="((?!https?:|\/\/)[\w./-]+\.(?:css|js))(?:\?v=[\w]+)?"/g,
  (m, attr, file) => (existsSync(`web/${file}`) ? `${attr}="${file}?v=${hash(file)}"` : m));

const indexBefore = readFileSync("web/index.html", "utf8");
const index = stamp(indexBefore);
let main = readFileSync("web/pages/offers.main.html", "utf8");

// نفس أزرار التصنيفات اللي في الرئيسية
const chips = index.match(/<!-- CATEGORY_CHIPS:START -->([\s\S]*?)<!-- CATEGORY_CHIPS:END -->/);
if (!chips) throw new Error("CATEGORY_CHIPS markers missing in index.html");
main = main.replace("<!-- CATEGORY_CHIPS -->", chips[1].trim().replace(/ data-reveal/g, ""));

const start = index.indexOf('<main id="main">');
const end = index.indexOf("</main>", start);
if (start < 0 || end < 0) throw new Error('<main id="main"> not found in index.html');

let page = index.slice(0, index.lastIndexOf("\n", start) + 1) + main.trimEnd() + index.slice(end + "</main>".length);

const sections = ["home", "how-it-works", "impact", "sellers", "faq"];
page = page
  .replace('data-page="home"', 'data-page="offers"')
  .replace(/<title>[^<]*<\/title>/, "<title>كل العروض | Food Rescue</title>")
  .replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="كل عروض الأكل الفائض المتاحة دلوقتي من المخابز والمطاعم والمتاجر القريبة منك، بخصومات حقيقية.">')
  .replace('class="skip-link" href="#products"', 'class="skip-link" href="#catalog"')
  .replace(/href="#(home|how-it-works|impact|sellers|faq)"/g, (m, id) => (sections.includes(id) ? `href="index.html#${id}"` : m))
  .replace('<a class="active" href="index.html#home">', '<a href="index.html#home">')
  .replace('<a href="offers.html">العروض</a>', '<a class="active" href="offers.html" aria-current="page">العروض</a>');

const banner = "<!-- اتولّد أوتوماتيك من index.html + pages/offers.main.html بـ tools/build-pages.mjs. ما تعدّلش هنا. -->\n";
page = page.replace("<!DOCTYPE html>\n", `<!DOCTYPE html>\n${banner}`);

if (check) {
  const current = existsSync("web/offers.html") ? readFileSync("web/offers.html", "utf8") : "";
  if (current !== page || indexBefore !== index) { console.error("pages are out of date: run node tools/build-pages.mjs"); process.exit(1); }
  console.log("web/index.html and web/offers.html are up to date");
} else {
  if (indexBefore !== index) writeFileSync("web/index.html", index);
  writeFileSync("web/offers.html", page);
  const versions = [...index.matchAll(/"([\w./-]+\.(?:css|js))\?v=(\w+)"/g)].map(m => `${m[1]}@${m[2]}`);
  console.log(`wrote web/offers.html (${(page.length / 1024).toFixed(0)} KB) · versions: ${versions.join(" ")}`);
}
