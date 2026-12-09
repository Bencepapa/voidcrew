import { useSyncExternalStore } from "react";
import { formatNumber, t } from "../i18n";
import { fpsCounterEnabled, subscribeFpsCounter } from "../render/fpsCounter";

export function FpsCounter({ fps }: { fps?: number }) {
  const enabled = useSyncExternalStore(subscribeFpsCounter, fpsCounterEnabled);
  if (!enabled || fps === undefined) return null;
  return <span className="pointer-events-none absolute bottom-2 right-2 z-30 rounded bg-black/80 px-2 py-1 text-xs tabular-nums text-white">
    {t("debug.fpsCounterValue", { v1: formatNumber(fps, 0) })}
  </span>;
}
