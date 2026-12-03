import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import type { BuiltinLedger } from "../src/game/builtinTextureIndex";
import type { TextureSetPaths } from "../src/render/textureSets";
import { builtinHash, builtinTextureHash, updateBuiltinLedger } from "./builtinLedgerHash";

import { readBuiltinDefinitions } from "./builtinDefinitionInventory";
import { readBuiltinImages } from "./builtinMediaInventory";
import type { SAMPLES } from "../src/audio/samples";
import { builtinKey } from "../src/game/builtinMediaIndex";
import { commonLedgerUpdate, readCommonInventory } from "./builtinCommonInventory";

export const ledgerPath = "src/game/builtinLedger.json";

export async function readBuiltinInventory(root: string) {
  const bundle = await build({
    stdin: { resolveDir: root, contents: `
      export { CODE_TEXTURE_SETS } from "./src/render/textureSets";
      export { ITEM_TYPES } from "./src/game/items";
      export { assetWorld } from "./src/game/worlds";
      export { ACTOR_TYPES } from "./src/game/actors";
      export { PROP_TYPES } from "./src/game/props";
      export { actorSize } from "./src/game/actorSize";
      export { SAMPLES } from "./src/audio/samples";
    ` },
    bundle: true, format: "esm", platform: "node", write: false,
    define: { "import.meta.env": '{"BASE_URL":"/"}', "import.meta.glob": "emptyGlob" },
    banner: { js: "const emptyGlob = () => ({});" },
  });
  const url = "data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].text).toString("base64");
  const code = await import(url) as Parameters<typeof readBuiltinImages>[1] & {
    CODE_TEXTURE_SETS: Record<string, TextureSetPaths>; SAMPLES: typeof SAMPLES;
  } & Parameters<typeof readBuiltinDefinitions>[1];
  const images = await readBuiltinImages(root, code);
  const bytes = (file: string) => readFileSync(resolve(root, "public", file.replace(/^\//, "")));
  const tuning = readJson(resolve(root, "src/render/textureTuning.json"));
  const hashes = Object.fromEntries([
    ...Object.entries(code.CODE_TEXTURE_SETS).map(([id, definition]) => [id, builtinTextureHash(definition, tuning[id], bytes)]),
    ...Object.entries(images).map(([id, definition]) => [
      builtinKey("images", id), builtinHash(definition, Object.values(definition.files), bytes),
    ]),
    ...Object.entries(code.SAMPLES).map(([id, definition]) => [
      builtinKey("sounds", id), builtinHash(definition, ["sounds/" + definition.file], bytes),
    ]),
  ]);
  const definitions = readBuiltinDefinitions(root, code, readJson, bytes);
  const common = readCommonInventory(root, readJson(resolve(root, "src/game/sharedBuiltins.json")));
  return { hashes: { ...hashes, ...definitions.hashes, ...Object.fromEntries([...common].map(([key, { hash }]) => [key, hash])) },
    images, actorFiles: definitions.actorFiles, common };
}

export const builtinActorFilesPath = "src/game/builtinActorFiles.json";
export const builtinImagesPath = "src/game/builtinImages.json";

const readJson = (file: string) => JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
export const readBuiltinLedger = (root: string): BuiltinLedger => readJson(resolve(root, ledgerPath));

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const root = process.cwd();
  const target = resolve(root, ledgerPath);
  const previous = existsSync(target) ? readBuiltinLedger(root) : {};
  const changedAt = existsSync(target) ? new Date().toISOString() : "2026-12-03T00:00:00Z";
  const { hashes, images, actorFiles, common } = await readBuiltinInventory(root);
  const updated = { ...updateBuiltinLedger(hashes, previous, changedAt), ...commonLedgerUpdate(root, common, previous, changedAt) };
  const imageRows = Object.entries(images).map(([id, image]) => `  ${JSON.stringify(id)}: ${JSON.stringify(image)}`);
  writeFileSync(resolve(root, builtinImagesPath), "{\n" + imageRows.join(",\n") + "\n}\n");
  writeFileSync(resolve(root, builtinActorFilesPath), JSON.stringify(actorFiles, null, 2) + "\n");
  writeFileSync(target, JSON.stringify(updated, null, 2) + "\n");
  console.log(`Built-in asset ledger: ${Object.keys(updated).length} entries.`);
}
