import * as fs from "node:fs";
import * as path from "node:path";
import ts from "typescript";
import type { releaseBuiltins } from "./releaseBuiltins";
import type { releaseClosure } from "./releaseClosure";

type Builtins = Awaited<ReturnType<typeof releaseBuiltins>>;
type Closure = ReturnType<typeof releaseClosure>;

// Replace only the named declarations' initializers, in the disposable stage.
// This keeps developer catalogs intact and avoids shipping editor choices
// whose resource files were removed.
export function restrictReleaseRegistries(
  stage: string, builtin: Builtins, closure: Closure, sharedTextures: Record<string, unknown>,
) {
  function replace(file: string, declarations: Record<string, unknown>) {
    const target = path.join(stage, file);
    const original = fs.readFileSync(target, "utf8");
    const ast = ts.createSourceFile(file, original, ts.ScriptTarget.Latest, true);
    const edits: { start: number; end: number; value: string }[] = [];
    function visit(node: ts.Node) {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && Object.hasOwn(declarations, node.name.text)) {
        edits.push({ start: node.initializer.getStart(ast), end: node.initializer.end, value: JSON.stringify(declarations[node.name.text]) });
      }
      ts.forEachChild(node, visit);
    }
    visit(ast);
    if (edits.length !== Object.keys(declarations).length) throw new Error(`Could not rewrite release registry in ${file}.`);
    let source = original;
    for (const edit of edits.sort((a, b) => b.start - a.start)) {
      source = source.slice(0, edit.start) + edit.value + source.slice(edit.end);
    }
    fs.writeFileSync(target, source);
  }
  const selected = <T>(kind: string, entries: Record<string, T>) =>
    Object.fromEntries(Object.entries(entries).filter(([id]) => closure.assets.has(kind + ":" + id)));
  replace("src/game/actors.ts", { ACTOR_TYPES: selected("actor", builtin.ACTOR_TYPES) });
  // Shared NPCs copy the robot's baseline combat stats even in Fantasy.
  // Leave those stats available as a template, outside the playable registry.
  replace("src/editor/sharedActors.ts", { source: builtin.ACTOR_TYPES.robot1 });
  const sets = selected("texture", builtin.TEXTURE_SETS);
  for (const [id, set] of Object.entries(sets)) {
    if (Object.hasOwn(sharedTextures, id)) delete sets[id];
    else if (!closure.depth.has("texture:" + id)) sets[id] = { ...set, depth: "/textures/flat/depth.png" };
  }
  // The debug settings can still name these even when their maps supply an
  // explicit replacement, so retain their catalog entries for safe fallback.
  const sceneDefaults = ["wall4", "wall5", "floor1", "ceiling1", "door1", "doorframe1", "liftdoor1", "window1"];
  for (const id of sceneDefaults) {
    if (!sets[id]) sets[id] = {
      ...builtin.TEXTURE_SETS[id as keyof typeof builtin.TEXTURE_SETS],
      diffuse: "/textures/flat/normal.png",
      normal: "/textures/flat/normal.png",
      depth: "/textures/flat/depth.png",
      emissive: undefined,
      glow: undefined,
      surface: undefined,
    };
  }
  const flatFolders = [...closure.assets.values()]
    .filter(asset => asset.kind === "texture" && !closure.depth.has("texture:" + asset.id))
    .map(asset => asset.id);
  replace("src/render/textureSets.ts", { TEXTURE_SETS: sets, PROP_ART: selected("texture", builtin.PROP_ART), RELEASE_FLAT_FOLDERS: flatFolders });
  replace("src/game/props.ts", { PROP_TYPES: selected("prop", builtin.PROP_TYPES) });
  replace("src/game/items.ts", {
    ITEM_TYPES: selected("item", builtin.ITEM_TYPES),
    LOOT_TABLES: selected("lootTable", builtin.LOOT_TABLES),
  });
  replace("src/audio/samples.ts", { SAMPLES: selected("sound", builtin.SAMPLES) });
}
