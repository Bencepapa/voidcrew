import { build } from "esbuild";

// Load the actual built-in catalogs with the browser's file globs disabled.
// The release stage inventories those files separately, including the freshly
// pulled catalog and per-prop overrides.
export async function releaseBuiltins(stage: string) {
  const bundle = await build({
    stdin: {
      resolveDir: stage,
      contents: `
        export { ACTOR_TYPES } from "./src/game/actors";
        export { PROP_TYPES } from "./src/game/props";
        export { PROP_ART, TEXTURE_SETS } from "./src/render/textureSets";
        export { ITEM_TYPES, LOOT_TABLES } from "./src/game/items";
        export { assetWorld, assetInWorld } from "./src/game/worlds";
        export { SHIP_CLASSES } from "./src/game/ships";
        export { SAMPLES } from "./src/audio/samples";
      `,
    },
    bundle: true,
    format: "esm",
    platform: "node",
    write: false,
    define: { "import.meta.env": '{"BASE_URL":"/"}', "import.meta.glob": "emptyGlob" },
    banner: { js: "const emptyGlob = () => ({});" },
  });
  const url = "data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].text).toString("base64");
  return await import(url) as
    Pick<typeof import("../src/game/actors"), "ACTOR_TYPES"> &
    Pick<typeof import("../src/game/props"), "PROP_TYPES"> &
    Pick<typeof import("../src/render/textureSets"), "PROP_ART" | "TEXTURE_SETS"> &
    Pick<typeof import("../src/game/items"), "ITEM_TYPES" | "LOOT_TABLES"> &
    Pick<typeof import("../src/game/worlds"), "assetWorld" | "assetInWorld"> &
    Pick<typeof import("../src/game/ships"), "SHIP_CLASSES"> &
    Pick<typeof import("../src/audio/samples"), "SAMPLES">;
}
