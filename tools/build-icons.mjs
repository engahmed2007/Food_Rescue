// بيبني web/icons.svg (sprite) من أيقونات Lucide: node tools/build-icons.mjs <dir-with-svgs>
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const dir = process.argv[2];
const files = readdirSync(dir).filter(f => f.endsWith(".svg")).sort();
const symbols = files.map(f => {
  const name = f.replace(/\.svg$/, "");
  const svg = readFileSync(join(dir, f), "utf8");
  const inner = svg.replace(/<!--[\s\S]*?-->/g, "").replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "")
    .replace(/\s+/g, " ").trim();
  return `<symbol id="i-${name}" viewBox="0 0 24 24">${inner}</symbol>`;
});
const sprite = `<svg xmlns="http://www.w3.org/2000/svg" class="icon-sprite" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden">${symbols.join("")}</svg>`;
writeFileSync("web/icons.svg", sprite);
console.log(`${files.length} icons → web/icons.svg (${(sprite.length / 1024).toFixed(1)} KB)`);
console.log(files.map(f => f.replace(".svg", "")).join(" "));
