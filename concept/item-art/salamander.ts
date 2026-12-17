// The albino salamander's art from the generated sheets (sheets/s15-salamander.png: 5 views x idle/walk/walk on
// magenta; s16-salamander-tail.png): its actor sheet and normal map, and the tail's icon and floor sprite.
//   npx tsx concept/item-art/salamander.ts
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { pipeline, RawImage } from "@huggingface/transformers";
import sharp from "sharp";
import { boxBlur, normalMapFromHeight } from "../../scripts/normalMap";

const ROOT = path.resolve(import.meta.dirname, "../..");
const SHEETS = path.join(ROOT, "concept/item-art/sheets");
const COLS = 5, ROWS = 3, CW = 128, CH = 96, FOOT = 5;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "salamander-"));

interface Img { data: Buffer; width: number; height: number }
interface Box { x0: number; y0: number; x1: number; y1: number; area: number; pixels: number[] }

// the magenta keyed out: alpha from the distance to it, the rim's spill taken back
async function keyed(file: string): Promise<Img> {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0; i < info.width * info.height; i++) {
    let [r, g, b] = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
    const a = Math.min(1, Math.max(0, (Math.abs(r - 255) + g + Math.abs(b - 255) - 90) / 120));
    if (a < 1) { const spill = Math.max(0, Math.min(r, b) - g); r -= spill; b -= spill; }
    out.set([r, g, b, Math.round(a * 255)], i * 4);
  }
  return { data: out, width: info.width, height: info.height };
}

// the separate blobs of opaque pixels
function blobs({ data, width, height }: Img): Box[] {
  const seen = new Uint8Array(width * height);
  const found: Box[] = [];
  for (let start = 0; start < width * height; start++) {
    if (seen[start] || data[start * 4 + 3] < 128) continue;
    const box: Box = { x0: width, y0: height, x1: 0, y1: 0, area: 0, pixels: [] };
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % width, y = (p / width) | 0;
      box.pixels.push(p);
      box.area++;
      box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x); box.y0 = Math.min(box.y0, y); box.y1 = Math.max(box.y1, y);
      for (const n of [x > 0 ? p - 1 : -1, x < width - 1 ? p + 1 : -1, p - width, p + width]) {
        if (n >= 0 && n < width * height && !seen[n] && data[n * 4 + 3] >= 128) { seen[n] = 1; stack.push(n); }
      }
    }
    if (box.area > 1500) found.push(box);
  }
  return found;
}

async function main() {
  const sheet = await keyed(path.join(SHEETS, "s15-salamander.png"));
  const found = blobs(sheet);
  if (found.length !== COLS * ROWS) throw new Error(`found ${found.length} sprites, expected ${COLS * ROWS}`);
  found.sort((a, b) => a.y1 - b.y1);
  const ordered = Array.from({ length: ROWS }, (_, r) => found.slice(r * COLS, (r + 1) * COLS).sort((a, b) => a.x0 - b.x0)).flat();
  // one scale for all, so a view does not grow or shrink as it turns
  const scale = Math.min(...ordered.map((b) => Math.min((CW - 4) / (b.x1 - b.x0 + 1), (CH - FOOT - 2) / (b.y1 - b.y0 + 1))));
  const parts = await Promise.all(ordered.map(async (b, i) => {
    const w = b.x1 - b.x0 + 1, h = b.y1 - b.y0 + 1;
    const sw = Math.round(w * scale), sh = Math.round(h * scale);
    const input = await sharp(sheet.data, { raw: { width: sheet.width, height: sheet.height, channels: 4 } })
      .extract({ left: b.x0, top: b.y0, width: w, height: h }).resize(sw, sh).png().toBuffer();
    return { input, left: (i % COLS) * CW + Math.round((CW - sw) / 2), top: (Math.floor(i / COLS) + 1) * CH - FOOT - sh };
  }));
  const W = COLS * CW, H = ROWS * CH;
  const actor = path.join(ROOT, "public/actors/salamander");
  const diffuse = await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(parts).png().toBuffer();
  fs.writeFileSync(path.join(actor, "diffuse.png"), diffuse);

  const depth: any = await pipeline("depth-estimation", "onnx-community/depth-anything-v2-small", { dtype: "q8" } as any);
  const flat = await sharp(diffuse).resize(W * 2, H * 2).flatten({ background: "#202020" }).removeAlpha().raw().toBuffer();
  const got = (await depth(new RawImage(new Uint8ClampedArray(flat), W * 2, H * 2, 3))).depth as RawImage;
  const grey = await sharp(Buffer.from(got.data), { raw: { width: got.width, height: got.height, channels: 1 } })
    .resize(W, H, { fit: "fill" }).raw().toBuffer();
  const channels = grey.length / (W * H);
  const alpha = await sharp(diffuse).extractChannel(3).raw().toBuffer();
  const heights = new Float32Array(W * H);
  for (let i = 0; i < heights.length; i++) heights[i] = alpha[i] > 40 ? grey[i * channels] : 0;
  const normal = normalMapFromHeight(boxBlur(heights, W, H, 1), W, H, 2.5);
  await sharp(Buffer.from(normal), { raw: { width: W, height: H, channels: 3 } }).png().toFile(path.join(actor, "normal.png"));

  const tail = await keyed(path.join(SHEETS, "s16-salamander-tail.png"));
  const whole = await sharp(tail.data, { raw: { width: tail.width, height: tail.height, channels: 4 } }).trim().png().toBuffer();
  await sharp(whole).resize(192, 192, { fit: "inside" }).webp({ quality: 90 }).toFile(path.join(ROOT, "public/fantasy-ui/item-salamandertail.webp"));
  const tailPng = path.join(TMP, "tail.png"), tailDepth = path.join(TMP, "tail_depth.png");
  await sharp(whole).resize(512, 512, { fit: "inside" }).png().toFile(tailPng);
  const t = await sharp(tailPng).flatten({ background: "#202020" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const td = (await depth(new RawImage(new Uint8ClampedArray(t.data), t.info.width, t.info.height, 3))).depth as RawImage;
  await sharp(Buffer.from(td.data), { raw: { width: td.width, height: td.height, channels: 1 } })
    .resize(t.info.width, t.info.height, { fit: "fill" }).png().toFile(tailDepth);
  execFileSync("npx", ["tsx", "scripts/process-texture.ts", "--diffuse", tailPng, "--depth", tailDepth,
    "--out", "public/textures/item_salamander_tail", "--size", "96", "--trim", "--levels", "4", "--min-island", "2"],
    { cwd: ROOT, stdio: "pipe", shell: true });
  console.log("salamander: ok");
}
main().catch((err) => { console.error(err); process.exit(1); });
