import type { VarRef } from "./expr";
import type { StoryBundle, StoryFile } from "./storyParse";

export function boundItem(bundle: StoryBundle, file: StoryFile, ref: VarRef): string | undefined {
  const { scope, name } = ref;
  if (scope === undefined) return file.bindings?.get(name);
  if (scope === "campaign") return bundle.campaign ? bundle.files[bundle.campaign].bindings?.get(name) : undefined;
  const exact = bundle.files[scope];
  if (exact?.kind === "global") return exact.bindings?.get(name);
  const alias = bundle.files[`npc-${scope}`];
  return alias?.kind === "global" ? alias.bindings?.get(name) : undefined;
}
