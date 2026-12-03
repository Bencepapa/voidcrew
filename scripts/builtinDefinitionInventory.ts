import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { ACTOR_FILE_ROLES, actorAppearance, type ActorAppearance, type ActorFiles } from "../src/game/builtinActorAppearance";
import { propAppearance } from "../src/game/builtinPropAppearance";
import { builtinKey } from "../src/game/builtinMediaIndex";
import type { ActorType } from "../src/game/actors";
import type { PropType } from "../src/game/props";
import { builtinHash } from "./builtinLedgerHash";

interface CodeDefinitions {
  ACTOR_TYPES: Record<string, ActorType>;
  PROP_TYPES: Record<string, PropType>;
  actorSize(id: string): number;
}

export function readBuiltinDefinitions(
  root: string, code: CodeDefinitions, readJson: (path: string) => unknown, bytes: (path: string) => Uint8Array,
) {
  const propEdits = (id: string) => {
    const file = resolve(root, "src/props", id + ".json");
    return existsSync(file) ? readJson(file) as Partial<PropType> : {};
  };
  const hashes = Object.fromEntries(Object.entries(code.PROP_TYPES).map(([id, type]) =>
    [builtinKey("props", id), builtinHash(propAppearance({ ...type, ...propEdits(id) } as PropType), [], bytes)]));
  const actorFiles: Record<string, ActorFiles> = {};
  for (const [id, type] of Object.entries(code.ACTOR_TYPES)) {
    const files = Object.fromEntries(ACTOR_FILE_ROLES.flatMap(role => {
      const file = type.sheetFiles ? type.sheetFiles[role]?.replace(/^\//, "") : `actors/${type.sheet}/${role}.png`;
      return file && existsSync(resolve(root, "public", file)) ? [[role, file]] : [];
    })) as Partial<ActorFiles>;
    if (!files.diffuse) throw new Error(`Missing built-in NPC sheet for ${id}.`);
    const file = resolve(root, "src/actors", type.sheet + ".json");
    const alignment = existsSync(file) ? readJson(file) as ActorAppearance["alignment"] : undefined;
    actorFiles[id] = { ...files, diffuse: files.diffuse };
    hashes[builtinKey("actors", id)] = builtinHash({
      appearance: actorAppearance(type, code.actorSize(id), alignment), files,
    }, Object.values(files), bytes);
  }
  return { hashes, actorFiles };
}
