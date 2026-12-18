// The sheet's ingredients: inventory icons (public/fantasy-ui/item-<id>.webp) from sheets s17/s18, floor
// sprites (public/textures/item_<id>) - the plants as they grow (s19), the rest as in the icon. Each sheet is a
// 4 x 3 grid on magenta. (The start kit's shovel, sheet s20, is cut here too.)
//   npx tsx concept/item-art/ingredients.ts
import { exec } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { promisify } from "node:util";
import { pipeline, RawImage } from "@huggingface/transformers";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "../..");
const SHEETS = path.join(ROOT, "concept/item-art/sheets");
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "ingredients-"));

const PLANTS = ["dream_petal", "whisper_grass", "blood_bracket", "rusty_bracket", "blue_flame_flower", "witch_hat",
  "dragon_thorn", "spotted_mallow", "grave_bell", "mourning_chalice", "grave_moss", "ghost_mushroom"];
const PARTS = ["grave_soil", "dead_ashes", "dead_bones", "bone_dust", "rock_crystal", "rat_tail", "wolf_fang",
  "snake_skin", "raven_feather", "scorpion_sting", "lizard_tail", "orc_tusk"];

// the sheet's cells, the magenta keyed out and trimmed
async function cells(sheet: string): Promise<Buffer[]> {
  const { data, info } = await sharp(path.join(SHEETS, `${sheet}.png`)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0; i < info.width * info.height; i++) {
    let [r, g, b] = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
    const a = Math.min(1, Math.max(0, (Math.abs(r - 255) + g + Math.abs(b - 255) - 90) / 120));
    if (a < 1) { const spill = Math.max(0, Math.min(r, b) - g); r -= spill; b -= spill; }
    out.set([r, g, b, Math.round(a * 255)], i * 4);
  }
  const whole = await sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
  const w = Math.floor(info.width / 4), h = Math.floor(info.height / 3);
  return Promise.all(Array.from({ length: 12 }, async (_, i) => {
    const cell = await sharp(whole).extract({ left: (i % 4) * w, top: Math.floor(i / 4) * h, width: w, height: h }).png().toBuffer();
    return sharp(cell).trim().png().toBuffer();
  }));
}

async function main() {
  const [herbs, parts, wild] = await Promise.all(["s17-herbs", "s18-parts", "s19-wild"].map(cells));
  const depth: any = await pipeline("depth-estimation", "onnx-community/depth-anything-v2-small", { dtype: "q8" } as any);
  const jobs: string[] = [];
  for (const [ids, icons, floors] of [[PLANTS, herbs, wild], [PARTS, parts, parts]] as const) {
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      await sharp(icons[i]).resize(192, 192, { fit: "inside" }).webp({ quality: 90 }).toFile(path.join(ROOT, "public/fantasy-ui", `item-${id}.webp`));
      const diffuse = path.join(TMP, `${id}.png`), depthFile = path.join(TMP, `${id}_depth.png`);
      await sharp(floors[i]).resize(384, 384, { fit: "inside" }).png().toFile(diffuse);
      const t = await sharp(diffuse).flatten({ background: "#202020" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const map = (await depth(new RawImage(new Uint8ClampedArray(t.data), t.info.width, t.info.height, 3))).depth as RawImage;
      await sharp(Buffer.from(map.data), { raw: { width: map.width, height: map.height, channels: 1 } })
        .resize(t.info.width, t.info.height, { fit: "fill" }).png().toFile(depthFile);
      jobs.push(`npx tsx scripts/process-texture.ts --diffuse "${diffuse}" --depth "${depthFile}" --out "public/textures/item_${id}" --size 96 --trim --levels 4 --min-island 2`);
    }
  }
  {
    // (one thing on its own sheet)
    const { data, info } = await sharp(path.join(SHEETS, "s20-shovel.png")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const out = Buffer.alloc(info.width * info.height * 4);
    for (let i = 0; i < info.width * info.height; i++) {
      let [r, g, b] = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
      const a = Math.min(1, Math.max(0, (Math.abs(r - 255) + g + Math.abs(b - 255) - 90) / 120));
      if (a < 1) { const spill = Math.max(0, Math.min(r, b) - g); r -= spill; b -= spill; }
      out.set([r, g, b, Math.round(a * 255)], i * 4);
    }
    const keyed = await sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
    const shovel = await sharp(keyed).trim().png().toBuffer();
    await sharp(shovel).resize(192, 192, { fit: "inside" }).webp({ quality: 90 }).toFile(path.join(ROOT, "public/fantasy-ui/item-shovel.webp"));
    const diffuse = path.join(TMP, "shovel.png"), depthFile = path.join(TMP, "shovel_depth.png");
    await sharp(shovel).resize(384, 384, { fit: "inside" }).png().toFile(diffuse);
    const t = await sharp(diffuse).flatten({ background: "#202020" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const map = (await depth(new RawImage(new Uint8ClampedArray(t.data), t.info.width, t.info.height, 3))).depth as RawImage;
    await sharp(Buffer.from(map.data), { raw: { width: map.width, height: map.height, channels: 1 } })
      .resize(t.info.width, t.info.height, { fit: "fill" }).png().toFile(depthFile);
    jobs.push(`npx tsx scripts/process-texture.ts --diffuse "${diffuse}" --depth "${depthFile}" --out "public/textures/item_shovel" --size 96 --trim --levels 4 --min-island 2`);
  }
  const run = promisify(exec);
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) await run(job, { cwd: ROOT });
  }));
  console.log("ingredients: ok");
}
main().catch((err) => { console.error(err); process.exit(1); });
