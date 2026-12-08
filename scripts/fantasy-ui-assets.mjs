// Copies the fantasy UI art the game uses from the mockup's cut images
// (concept/ui-review/mockup/assets, made by cut-assets.py) into public/fantasy-ui,
// shrunk to at most twice the size it is shown at. Run: node scripts/fantasy-ui-assets.mjs
import sharp from "sharp";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const SRC = "concept/ui-review/mockup/assets";
const OUT = "public/fantasy-ui";

// name -> longest side in px (0: as it is; 9-slice frames keep their pixels for border-image-slice)
const SIZES = {};
const add = (names, max) => names.forEach((n) => (SIZES[n] = max));
const range = (prefix, from, to) => Array.from({ length: to - from + 1 }, (_, i) => `${prefix}-${String(from + i).padStart(2, "0")}`);
add(["s1-00", "s1-02", "s1-05", "s1-06"], 0); // frames: panel, slot, log, plaque
add(["s2-00"], 512); // stone backdrop tile
add(range("s3", 0, 12), 256); // arrows, mode buttons, gear, buttons
add(["s4-03"], 0); // arrow pad pillar
add(range("s5", 0, 9), 0); // bookmarks
add(["s6-00"], 900); // parchment
add(range("s7", 0, 7), 192); // item icons
add(range("s9", 0, 15), 192); // spell icons
add(["s10-08", "s10-13", "s10-14"], 192);
add(["book-grimoire", "book-journal"], 900);
add(["portrait-balzaali", "portrait-bolondos", "portrait-elara", "portrait-simon"], 400);
add([
  "item-alabard", "item-arkgyumolcs", "item-borcsizma", "item-csillagpajzs", "item-csontamulett", "item-denevszarny",
  "item-galoca", "item-goblinful", "item-grimoar", "item-gyogyital", "item-manaital", "item-mezharmat", "item-mocsarszirom",
  "item-pecsetgyuru", "item-rituliskoponya", "item-rovidij", "item-rovidkard", "item-sodronying", "item-szemgolyo",
  "item-szen", "item-taplogomba", "item-tor", "item-tozeggomba", "item-tuzgolyotekercs", "item-vassisak",
  "item-zsak1", "item-zsak2", "item-zsak3", "item-mozsar1", "item-mozsar2", "item-mozsar3",
], 192);

mkdirSync(OUT, { recursive: true });
const manifest = {};
for (const [name, max] of Object.entries(SIZES)) {
  const from = join(SRC, `${name}.webp`);
  if (!existsSync(from)) { console.warn("missing", from); continue; }
  let img = sharp(from);
  if (max) img = img.resize({ width: max, height: max, fit: "inside", withoutEnlargement: true });
  const { width, height } = await img.webp({ quality: 88, alphaQuality: 95 }).toFile(join(OUT, `${name}.webp`));
  manifest[name] = [width, height];
}
writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest, null, 1) + "\n");
console.log(Object.keys(manifest).length, "images in", OUT);
