import sharp from "sharp";
import * as fs from "node:fs";
import * as path from "node:path";
import { boxBlur, normalMapFromHeight } from "./normalMap";

// Original built-in art for the albino salamander: its Doom-style actor sheet (5 views x
// idle/walk/walk, see builtinCreatures.ts), its pickup textures and its inventory icon.
// The shapes are SVG drawn here and rasterized with sharp; the normal maps come from matching
// grayscale depth drawings.
//
//   npx tsx scripts/make-salamander-art.ts

const ROOT = path.resolve(import.meta.dirname, "..");
const COLS = 5, ROWS = 3, CW = 64, CH = 48;

type Pal = Record<"outline" | "body" | "shade" | "belly" | "spot" | "gill" | "eye" | "eyeHi" | "mouth" | "cut", string>;
const COLOR: Pal = {
  outline: "#8d6b74", body: "#f8f0f2", shade: "#e6cbd3", belly: "#f5d1d8", spot: "#f0b4c1",
  gill: "#ef8ea3", eye: "#d4516b", eyeHi: "#ffffff", mouth: "#b77a88", cut: "#e98a9e",
};
const DEPTH: Pal = {
  outline: "#606060", body: "#c4c4c4", shade: "#8c8c8c", belly: "#b2b2b2", spot: "#a4a4a4",
  gill: "#787878", eye: "#e4e4e4", eyeHi: "#ffffff", mouth: "#585858", cut: "#d8d8d8",
};

const P = (p: Pal, d: string, w: number, key: keyof Pal) =>
  `<path d="${d}" fill="none" stroke="${p[key]}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const shape = (p: Pal, d: string, fill: keyof Pal) =>
  `<path d="${d}" fill="${p[fill]}" stroke="${p.outline}" stroke-width="1.5" stroke-linejoin="round"/>`;
const E = (p: Pal, cx: number, cy: number, rx: number, ry: number, fill: keyof Pal, stroke?: keyof Pal, rot?: number) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${p[fill]}"${stroke ? ` stroke="${p[stroke]}" stroke-width="1.5"` : ""}${rot ? ` transform="rotate(${rot} ${cx} ${cy})"` : ""}/>`;
const dot = (p: Pal, cx: number, cy: number, rx: number, ry: number, fill: keyof Pal, rot?: number) =>
  E(p, cx, cy, rx, ry, fill, undefined, rot);
const leg = (p: Pal, x1: number, y1: number, x2: number, y2: number, key: keyof Pal = "body", w = 3.6) =>
  P(p, `M${x1} ${y1} L${x2} ${y2}`, w + 1.6, "outline") + P(p, `M${x1} ${y1} L${x2} ${y2}`, w, key);
const tail = (p: Pal, d: string, w = 5) => P(p, d, w + 1.8, "outline") + P(p, d, w, "body");
const gill = (p: Pal, paths: string[]) => paths.map((d) => P(p, d, 3.2, "outline") + P(p, d, 1.8, "gill")).join("");
const eye = (p: Pal, x: number, y: number, r = 1.8) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${p.eye}" stroke="${p.outline}" stroke-width="0.6"/><circle cx="${x - 0.5}" cy="${y - 0.5}" r="${r * 0.32}" fill="${p.eyeHi}"/>`;

// 0 front (facing the viewer), 1 front-left, 2 left, 3 back-left, 4 back
function salamander(view: number, ph: number, p: Pal): string {
  if (view === 2) {
    return [
      tail(p, `M42 29 C46 31 50 ${33 + ph * 1.5} 54 31 C56 29 56 27 58 28`, 5), dot(p, 58, 28, 1.9, 1.5, "gill"),
      leg(p, 26, 33, 24 - ph * 2, 41, "shade", 2.8), leg(p, 42, 32, 44 + ph * 2, 41, "shade", 2.8),
      E(p, 31, 30, 15, 7.5, "body", "outline"), dot(p, 30, 33, 11, 3, "belly"),
      dot(p, 28, 28, 2, 1.2, "spot"), dot(p, 34, 29.5, 2.3, 1.4, "spot"), dot(p, 39, 27.5, 1.7, 1.1, "spot"),
      leg(p, 21, 34, 18 + ph * 3, 43.5), leg(p, 39, 34, 41 - ph * 3, 43.5),
      gill(p, ["M23 27 q-1 -4 2 -6", "M24 28 q0 -5 4 -6", "M25 29 q3 -3 6 -3"]),
      shape(p, "M21 27 C18 24 11 25 6 28 C2 30 2 35 7 37 C12 39 18 37 21 35 Z", "body"),
      eye(p, 12, 29.8), `<circle cx="5.6" cy="32" r="0.6" fill="${p.mouth}"/>`,
      P(p, "M4.5 34.5 Q7.5 36 10 35.5", 1, "mouth"),
    ].join("");
  }
  if (view === 0) {
    return [
      tail(p, `M33 26 C40 20 45 16 ${42 + ph * 1.5} 9`, 5), dot(p, 42 + ph * 1.5, 9, 1.9, 1.6, "gill"),
      leg(p, 22, 32, 15 - ph * 2, 38, "shade", 3), leg(p, 42, 32, 49 + ph * 2, 38, "shade", 3),
      E(p, 32, 29, 11, 10, "body", "outline"), dot(p, 32, 32, 8, 6, "belly"),
      dot(p, 27, 23, 2, 1.3, "spot"), dot(p, 36, 22, 2.2, 1.4, "spot"), dot(p, 32, 27, 1.8, 1.2, "spot"),
      leg(p, 24, 38, 18 + ph * 2, 44), leg(p, 40, 38, 46 - ph * 2, 44),
      gill(p, ["M22 34 q-4 -1 -6 -5", "M22 33 q-3 -3 -4 -6", "M21 31 q-2 -4 -1 -6", "M42 34 q4 -1 6 -5", "M42 33 q3 -3 4 -6", "M43 31 q2 -4 1 -6"]),
      E(p, 32, 38, 10, 8, "body", "outline"),
      eye(p, 27.5, 35.5, 1.9), eye(p, 36.5, 35.5, 1.9),
      `<circle cx="30" cy="39.5" r="0.6" fill="${p.mouth}"/><circle cx="34" cy="39.5" r="0.6" fill="${p.mouth}"/>`,
      P(p, "M29 42 Q32 43.5 35 42", 1, "mouth"),
    ].join("");
  }
  if (view === 4) {
    return [
      leg(p, 25, 18, 19, 25, "shade", 3), leg(p, 39, 18, 45, 25, "shade", 3),
      E(p, 32, 27, 11, 11, "body", "outline"),
      dot(p, 27, 24, 2, 1.3, "spot"), dot(p, 36, 23, 2.2, 1.4, "spot"), dot(p, 32, 29, 1.9, 1.3, "spot"), dot(p, 34, 33, 1.5, 1, "spot"),
      leg(p, 24, 36, 19 + ph * 2, 44), leg(p, 40, 36, 47 - ph * 2, 44),
      tail(p, `M32 34 C37 37 42 39 ${40 + ph * 1.5} 42`, 5), dot(p, 40 + ph * 1.5, 42, 1.9, 1.5, "gill"),
      gill(p, ["M23 15 q-4 0 -6 -4", "M23 16 q-4 -2 -5 -5", "M24 17 q-3 -3 -2 -6", "M41 15 q4 0 6 -4", "M41 16 q4 -2 5 -5", "M40 17 q3 -3 2 -6"]),
      E(p, 32, 13, 8.5, 6.5, "body", "outline"),
      dot(p, 29, 12, 1.8, 1.2, "spot"), dot(p, 35, 12, 1.8, 1.2, "spot"),
    ].join("");
  }
  if (view === 1) {
    return [
      tail(p, `M43 21 C49 19 53 ${14 + ph} 57 17`, 5), dot(p, 57, 17, 1.9, 1.6, "gill"),
      leg(p, 26, 28, 24, 38, "shade", 2.8), leg(p, 40, 24, 40, 35, "shade", 2.8),
      E(p, 31, 28, 14, 7.5, "body", "outline", -28), dot(p, 31, 30, 10, 3, "belly", -28),
      dot(p, 27, 26, 2, 1.2, "spot", -28), dot(p, 33, 24, 2.2, 1.4, "spot", -28), dot(p, 38, 22, 1.7, 1.1, "spot", -28),
      leg(p, 24, 35, 21 + ph * 2, 44), leg(p, 37, 31, 39 - ph * 2, 44),
      gill(p, ["M21 30 q-4 -1 -6 -5", "M22 31 q-4 -3 -5 -6", "M23 32 q-2 -4 -1 -6"]),
      E(p, 15, 34, 8, 6.3, "body", "outline", -22),
      eye(p, 13, 32.5, 1.8), `<circle cx="8.8" cy="36.5" r="0.6" fill="${p.mouth}"/>`,
    ].join("");
  }
  return [
    tail(p, `M43 32 C48 34 52 ${37 + ph} 56 35`, 5), dot(p, 56, 35, 1.9, 1.6, "gill"),
    leg(p, 26, 25, 23, 34, "shade", 2.8), leg(p, 40, 29, 39, 38, "shade", 2.8),
    E(p, 30, 27, 14, 7.5, "body", "outline", 28),
    dot(p, 26, 25, 2, 1.2, "spot", 28), dot(p, 32, 27, 2.2, 1.4, "spot", 28), dot(p, 38, 29, 1.7, 1.1, "spot", 28),
    leg(p, 25, 32, 23 + ph * 2, 44), leg(p, 38, 34, 36 - ph * 2, 44),
    gill(p, ["M22 22 q-4 1 -6 5", "M23 21 q-3 3 -4 6", "M24 20 q-2 4 -1 6"]),
    E(p, 15, 21, 8, 6, "body", "outline", 15),
    eye(p, 12.5, 19.8, 1.7),
  ].join("");
}

function sheetSvg(p: Pal): string {
  const cells: string[] = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const ph = row === 0 ? 0 : row === 1 ? 1 : -1;
      // columns are front, front-left, left, back-left, back
      const view = [0, 1, 2, 3, 4][col];
      cells.push(`<g transform="translate(${col * CW} ${row * CH})">${salamander(view, ph, p)}</g>`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${COLS * CW}" height="${ROWS * CH}" viewBox="0 0 ${COLS * CW} ${ROWS * CH}">${cells.join("")}</svg>`;
}

const tailPath = "M17 47 C22 38 26 31 33 32 C42 33 47 28 49 15";
function tailSvg(p: Pal, size: number): string {
  const inner = [
    P(p, tailPath, 11, "outline"), P(p, tailPath, 7.5, "body"),
    P(p, "M22 44 C26 37 29 34 34 35", 2.2, "belly"),
    dot(p, 27, 34, 2.4, 1.7, "spot", -35), dot(p, 37, 31, 2.2, 1.6, "spot", 20), dot(p, 43, 25, 1.9, 1.4, "spot", 45),
    E(p, 49, 15, 3.4, 4.2, "gill", "outline", 20),
    E(p, 17, 47, 4.2, 3.2, "cut", "outline", -40), dot(p, 17, 47, 1.8, 1.2, "eye", -40),
  ].join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">${inner}</svg>`;
}

async function writeNormal(depthSvg: string, w: number, h: number, out: string, strength: number, bevel: number) {
  const raw = await sharp(Buffer.from(depthSvg)).flatten({ background: "#000000" }).greyscale().raw().toBuffer();
  const channels = raw.length / (w * h);
  if (!Number.isInteger(channels) || channels < 1) throw new Error(`depth render was ${raw.length} bytes for ${w}x${h}`);
  const height = new Float32Array(w * h);
  for (let i = 0; i < height.length; i++) height[i] = raw[i * channels];
  const normal = normalMapFromHeight(boxBlur(height, w, h, bevel), w, h, strength);
  await sharp(Buffer.from(normal), { raw: { width: w, height: h, channels: 3 } }).png().toFile(out);
}

async function main() {
  const actorDir = path.join(ROOT, "public/actors/salamander");
  fs.mkdirSync(actorDir, { recursive: true });
  await sharp(Buffer.from(sheetSvg(COLOR))).png().toFile(path.join(actorDir, "diffuse.png"));
  await writeNormal(sheetSvg(DEPTH), COLS * CW, ROWS * CH, path.join(actorDir, "normal.png"), 3.2, 1);
  console.log("salamander actor sheet: 320x144 (5 views x idle/walk/walk)");

  const itemDir = path.join(ROOT, "public/textures/item_salamander_tail");
  fs.mkdirSync(itemDir, { recursive: true });
  await sharp(Buffer.from(tailSvg(COLOR, 64))).png().toFile(path.join(itemDir, "diffuse.png"));
  await sharp(Buffer.from(tailSvg(DEPTH, 64))).png().toFile(path.join(itemDir, "depth.png"));
  await writeNormal(tailSvg(DEPTH, 64), 64, 64, path.join(itemDir, "normal.png"), 2.4, 1);
  console.log("salamander tail pickup textures: 64x64");

  const uiDir = path.join(ROOT, "public/fantasy-ui");
  fs.mkdirSync(uiDir, { recursive: true });
  await sharp(Buffer.from(tailSvg(COLOR, 192))).webp({ quality: 88, alphaQuality: 95 }).toFile(path.join(uiDir, "item-salamandertail.webp"));
  console.log("salamander tail item icon: public/fantasy-ui/item-salamandertail.webp (192x192)");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
