// The eye on a map's card: shows or hides that map in the Asset Manager's 3D preview (never saved or published).
import { t } from "../i18n";
import type { MapKey } from "./textureDrafts";

export type MaskChannel = MapKey | "surface";
export interface MapMask {
  hidden: (channel: MaskChannel) => boolean;
  toggle: (channel: MaskChannel) => void;
}

export function MapEye({ hidden, name, group, onToggle }: { hidden: boolean; name: string; group?: string; onToggle: () => void }) {
  return <button type="button" className="float-right px-1" aria-pressed={!hidden} onClick={onToggle}
    title={t(hidden ? "assetManager.enableMap" : "assetManager.disableMap", { map: name })}
    aria-label={group ? t(hidden ? "assetManager.enableGroupMap" : "assetManager.disableGroupMap", { group, map: name })
      : t(hidden ? "assetManager.enableMap" : "assetManager.disableMap", { map: name })}>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M2 12Q12 -2 22 12Q12 26 2 12Z"/><circle cx="12" cy="12" r="3"/>{hidden && <path d="M2 2L22 22"/>}</svg>
  </button>;
}
