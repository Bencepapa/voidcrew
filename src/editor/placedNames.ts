// The name the editor shows for a placed prop or decal: a shared one's own name, a built-in one's translated one, and the
// id only when there is neither (a type that is gone).
import { PROP_TYPES } from "../game/props";
import { hasKey, t, type Key } from "../i18n";
import { sharedImage } from "../render/sharedImages";

const translated = (id: string) => hasKey("assetTree.name." + id) ? t(("assetTree.name." + id) as Key) : undefined;

export function placedPropName(id: string): string {
  const type = PROP_TYPES[id];
  // (the invisible wall's own name is only what it is searched by)
  return (type?.kind === "blocker" ? undefined : type?.name?.trim()) || (translated(id) ?? id);
}
export const placedDecalName = (id: string): string => sharedImage(id)?.name?.trim() || (translated(id) ?? id);
