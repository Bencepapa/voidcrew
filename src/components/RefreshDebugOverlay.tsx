// The debug view "show refreshes" (Debug panel, Play testing): what the scene did about the last changes - taken over in
// place, or built again and why. What was refreshed also lights up in the scene (see refreshHighlight.ts).
import { useSyncExternalStore } from "react";
import { ITEM_TYPES } from "../game/items";
import { doorType, getDoorDrafts } from "../editor/sharedDoorTypes";
import { sharedImage } from "../render/sharedImages";
import { TEXTURE_SETS } from "../render/textureSets";
import { ACTOR_TYPES } from "../game/actors";
import { PROP_TYPES } from "../game/props";
import { formatNumber, t } from "../i18n";
import { refreshDebugOn, refreshEntries, subscribeRefreshLog, type RefreshCause } from "../render/viewport/refreshLog";

export const useRefreshDebug = () => useSyncExternalStore(subscribeRefreshLog, refreshDebugOn);

function nameOf({ kind, id }: RefreshCause): string {
  if (!id || kind === "map") return "";
  const named = (value: unknown) => (value as { name?: string } | undefined)?.name;
  return (kind === "door" ? named(doorType(id)) ?? named(getDoorDrafts().find(draft => draft.id === id)?.definition) : undefined) ??
    named(PROP_TYPES[id]) ?? named(ACTOR_TYPES[id]) ?? named(ITEM_TYPES[id]) ?? named(sharedImage(id)) ??
    (TEXTURE_SETS as Record<string, { label?: string }>)[id]?.label ?? id;
}

export function RefreshDebugOverlay() {
  const on = useRefreshDebug();
  const entries = useSyncExternalStore(subscribeRefreshLog, refreshEntries);
  if (!on) return null;
  return <div data-refresh-log className="pointer-events-none absolute bottom-2 right-2 z-10 flex w-max max-w-[90%] flex-col gap-0.5 rounded-sm bg-black/75 px-2 py-1 font-mono text-[11px]">
    <span className="text-neutral-400">{t("debug.refreshLog")}</span>
    {!entries.length && <span className="text-neutral-300">{t("debug.refreshNone")}</span>}
    {entries.map((entry, index) => <span key={entry.serial} style={{ color: entry.build ? "#ff7b72" : "#4dff88" }} className={index ? "opacity-60" : "font-semibold"}>
      {t(entry.build ? "debug.refreshBuild" : "debug.refreshInPlace")}
      {": "}{entry.causes.slice(0, 3).map(cause => [t(`debug.refresh.${cause.kind}`), nameOf(cause)].filter(Boolean).join(" ")).join(", ")}
      {entry.causes.length > 3 && ` +${entry.causes.length - 3}`}
      {entry.build && (entry.ms === undefined ? " …" : ` (${formatNumber(entry.ms / 1000, 1)} s)`)}
    </span>)}
  </div>;
}
