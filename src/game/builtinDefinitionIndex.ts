import { ACTOR_FILE_ROLES, readActorAppearance, type ActorAppearance, type ActorFiles } from "./builtinActorAppearance";
import { readPropAppearance, type PropAppearance } from "./builtinPropAppearance";
import { readAssetFiles, record, type BuiltinRevision } from "./builtinMediaIndex";

export type BuiltinActor = BuiltinRevision & { appearance: ActorAppearance; files: ActorFiles };
export type BuiltinProp = BuiltinRevision & { appearance: PropAppearance; files: Record<string, never> };
export type BuiltinDefinitionKind = "actors" | "props";

export function readBuiltinActor(id: string, raw: unknown, stamp: BuiltinRevision): BuiltinActor | undefined {
  const row = record(raw);
  const appearance = readActorAppearance(row?.appearance);
  const files = readAssetFiles("actors", id, stamp.rev, row?.files, ACTOR_FILE_ROLES, "png");
  if (appearance && files?.diffuse) return { ...stamp, appearance, files: { ...files, diffuse: files.diffuse } };
}

export function readBuiltinProp(_id: string, raw: unknown, stamp: BuiltinRevision): BuiltinProp | undefined {
  const row = record(raw);
  const appearance = readPropAppearance(row?.appearance);
  const files = record(row?.files);
  if (appearance && files && !Object.keys(files).length) return { ...stamp, appearance, files: {} };
}
