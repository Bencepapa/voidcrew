import { useSyncExternalStore } from "react";
import { formatNumber, t } from "../i18n";
import {
  experimentMode, fpsCounterEnabled, renderExperimentVersion, RENDER_EXPERIMENTS,
  setFpsCounter, setRenderExperiment, subscribeRenderExperiments,
} from "../render/renderExperiments";

export function RenderExperimentControls() {
  useSyncExternalStore(subscribeRenderExperiments, renderExperimentVersion);
  const showFps = useSyncExternalStore(subscribeRenderExperiments, fpsCounterEnabled);
  return <>
    {RENDER_EXPERIMENTS.map(key => <label key={key} className="flex items-center gap-2">
      <input type="checkbox" checked={Boolean(experimentMode(key))} onChange={event => setRenderExperiment(key, event.target.checked)} />
      {t(`debug.experiment.${key}`)}
    </label>)}
    <label className="flex items-center gap-2">
      <input type="checkbox" checked={showFps} onChange={event => setFpsCounter(event.target.checked)} />
      {t("debug.fpsCounter")}
    </label>
    <span>{t("debug.experimentHint")}</span>
  </>;
}

export function FpsCounter({ fps }: { fps?: number }) {
  const enabled = useSyncExternalStore(subscribeRenderExperiments, fpsCounterEnabled);
  if (!enabled || fps === undefined) return null;
  return <span className="pointer-events-none absolute bottom-2 right-2 z-30 rounded bg-black/80 px-2 py-1 text-xs tabular-nums text-white">
    {t("debug.fpsCounterValue", { v1: formatNumber(fps, 0) })}
  </span>;
}
