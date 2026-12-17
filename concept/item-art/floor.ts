// Turns cut item art into the game's files: the icon (public/fantasy-ui/item-<name>.webp) and the floor sprite
// (public/textures/item_<id>: diffuse, depth from Depth Anything V2 Small, normal).
//   npx tsx concept/item-art/floor.ts
// Sources: out/<id>.webp (see build.py), or the already made fantasy-ui art of an older item.
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { pipeline, RawImage } from "@huggingface/transformers";
import sharp from "sharp";
import { FANTASY_ARMOR_TYPES } from "../../src/game/fantasyArmor";

const AI_DEPTH_MODEL = "onnx-community/depth-anything-v2-small"; // as in src/render/aiDepthWorker.ts
const ROOT = path.resolve(import.meta.dirname, "../..");
const OUT = path.join(ROOT, "concept/item-art/out");
const UI = path.join(ROOT, "public/fantasy-ui");
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "floor-"));

// item id -> art that is already in the UI
const OLD: Record<string, string> = {
  ark_ration: "item-arkgyumolcs", grimoire: "item-grimoar", star_shield: "item-csillagpajzs", bone_amulet: "item-csontamulett",
  signet_ring: "item-pecsetgyuru", steel_helmet: "item-vassisak", chain_shirt: "item-sodronying", leather_boots: "item-borcsizma",
  bat_wing: "item-denevszarny", goblin_ear: "item-goblinful", swamp_petal: "item-mocsarszirom", peat_fungus: "item-tozeggomba",
  charcoal: "item-szen", honeydew: "item-mezharmat", eyeball: "item-szemgolyo", death_cap: "item-galoca", wisp_spark: "item-wispspark",
};
const NEW = [...Object.keys(FANTASY_ARMOR_TYPES).filter((id) => !OLD[id]), "torch", "lantern", "candle", "empty_bottle", "wisp_bottle", "oxygen_canister"];

async function main() {
  const depth: any = await pipeline("depth-estimation", AI_DEPTH_MODEL, { dtype: "q8" } as any);
  for (const id of [...Object.keys(OLD), ...NEW]) {
    const art = OLD[id] ? path.join(UI, `${OLD[id]}.webp`) : path.join(OUT, `${id}.webp`);
    if (!fs.existsSync(art)) throw new Error(`no art for ${id}: ${art}`);
    if (!OLD[id]) await sharp(art).resize(192, 192, { fit: "inside", withoutEnlargement: true }).webp({ quality: 90 }).toFile(path.join(UI, `item-${id}.webp`));
    const diffuse = path.join(TMP, `${id}.png`);
    await sharp(art).ensureAlpha().png().toFile(diffuse);
    // the model sees it on a dark ground (a transparent one reads as noise)
    const { data, info } = await sharp(art).flatten({ background: "#202020" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const got = await depth(new RawImage(new Uint8ClampedArray(data), info.width, info.height, 3));
    const map = got.depth as RawImage;
    const depthFile = path.join(TMP, `${id}_depth.png`);
    await sharp(Buffer.from(map.data), { raw: { width: map.width, height: map.height, channels: 1 } })
      .resize(info.width, info.height, { fit: "fill" }).png().toFile(depthFile);
    execFileSync("npx", ["tsx", "scripts/process-texture.ts", "--diffuse", diffuse, "--depth", depthFile,
      "--out", path.join("public/textures", `item_${id}`), "--size", "96", "--trim", "--levels", "4", "--min-island", "2"],
      { cwd: ROOT, stdio: "pipe", shell: true });
    console.log(id);
  }
}
main().catch((err) => { console.error(err); process.exit(1); });
