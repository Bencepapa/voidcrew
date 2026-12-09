import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { crewOf } from "../src/game/crew";
import { IMAGE_FILES, type BuiltinImageFields, type ImageFile } from "../src/game/builtinMediaIndex";
import type { ITEM_TYPES } from "../src/game/items";
import type { assetWorld } from "../src/game/worlds";

type Definition = Omit<BuiltinImageFields, "width" | "height">;
interface InventoryCode {
  ITEM_TYPES: typeof ITEM_TYPES;
  assetWorld: typeof assetWorld;
}

export async function readBuiltinImages(root: string, { ITEM_TYPES, assetWorld }: InventoryCode) {
  const pub = (file: string) => join(root, "public", file);
  const listStills = (dir: string) => existsSync(pub(dir)) ? readdirSync(pub(dir)).filter(file => /\.(webp|png)$/.test(file)) : [];
  const decals = JSON.parse(readFileSync(pub("decals/index.json"), "utf8")) as Record<string, { normal?: boolean; water?: boolean }>;
  const skies = JSON.parse(readFileSync(pub("skies/index.json"), "utf8")) as string[];
  const portraits = new Map((["fantasy", "scifi"] as const).flatMap(world =>
    crewOf(world).map(mate => [mate.id, { world, name: mate.name }] as const)));
  const rows: { id: string; fields: Definition; diffuse: string; maps?: ImageFile[]; extra?: object }[] = [
    ...Object.entries(decals).map(([id, entry]) => ({
      id, fields: { type: "decal" as const, world: assetWorld(id), name: id, ...(entry.water ? { surface: "floor" as const } : {}) },
      diffuse: `decals/${id}/diffuse.png`, maps: IMAGE_FILES.filter(role => role !== "diffuse" && (role !== "normal" || entry.normal)),
      extra: entry,
    })),
    ...Object.entries(ITEM_TYPES).flatMap(([id, item]) => {
      const diffuse = `textures/item_${id}/diffuse.png`;
      return existsSync(pub(diffuse)) ? [{
        id, fields: { type: "item" as const, world: assetWorld(id), name: item.name,
          pickup: { category: item.category, height: 0.2, glow: 0.1, ...item.pickup } },
        diffuse, maps: ["normal", "depth"] as ImageFile[],
      }] : [];
    }),
    ...skies.map(id => ({
      id, fields: { type: "sky" as const, world: "fantasy" as const, name: id },
      diffuse: `skies/${id}.png`,
    })),
    ...(["portraits", "loading"] as const).flatMap(dir => listStills(dir).map(file => {
      const id = file.replace(/\.[^.]+$/, "");
      return {
        id, fields: { type: "portrait" as const, world: assetWorld(id), name: id, ...portraits.get(id),
          purpose: dir === "loading" ? "loading" as const : "portrait" as const },
        diffuse: `${dir}/${file}`,
      };
    })),
  ];
  return Object.fromEntries(await Promise.all(rows.map(async ({ id, fields, diffuse, maps, extra }) => {
    const { width, height } = await sharp(pub(diffuse)).metadata();
    const files = { diffuse, ...Object.fromEntries((maps ?? []).flatMap(role => {
      const path = diffuse.replace(/diffuse\.png$/, role + ".png");
      return existsSync(pub(path)) ? [[role, path]] : [];
    })) };
    return [id, { ...fields, width, height, files, ...(extra && { extra }) }] as const;
  })));
}
