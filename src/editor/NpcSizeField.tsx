import { useEffect, useRef, useState } from "react";
import { ACTOR_HEIGHT_MAX, ACTOR_HEIGHT_MIN } from "../game/sharedActorDefinition";
import { t } from "../i18n";

// the slider's range (a definition accepts more; this is what's sensible to drag)
const SLIDER_MIN = 0.2;
const SLIDER_MAX = 2.5;
// a drag is saved once it rests this long (every save rebuilds what shows the NPC)
const SETTLE_MS = 150;

// a live gauge for the height: the figure's bar against the outline of one full wall height
function HeightGauge({ height }: { height: number }) {
  const px = 24; // per wall height
  return <div aria-hidden="true" className="flex items-end gap-1" style={{ height: SLIDER_MAX * px }}>
    <div className="w-4 rounded-sm bg-amber-400/70" style={{ height: Math.min(SLIDER_MAX, height) * px }}/>
    <div className="w-4 rounded-sm border border-dashed border-neutral-500" style={{ height: px }}/>
  </div>;
}

// An NPC's size on the map (wall heights): slider, number and gauge.
export function NpcSizeField({ value, onChange, disabled }: { value: number; onChange: (height: number) => void; disabled?: boolean }) {
  const [pending, setPending] = useState<number>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const queued = useRef<() => void>(undefined);
  const flush = () => {
    clearTimeout(timer.current);
    const save = queued.current;
    queued.current = undefined;
    save?.();
  };
  // (leaving mid-drag still saves it)
  useEffect(() => flush, []);
  useEffect(() => { if (!queued.current) setPending(undefined); }, [value]);
  const set = (height: number) => {
    setPending(height);
    clearTimeout(timer.current);
    queued.current = () => onChange(height);
    timer.current = setTimeout(flush, SETTLE_MS);
  };
  const shown = pending ?? value;
  return <div className="flex flex-wrap items-center gap-2" title={t("assetManager.npcSheet.heightHint")}>
    <label className="flex flex-wrap items-center gap-2">{t("assetManager.npcSheet.height")}
      <input type="range" className="w-40" disabled={disabled} min={SLIDER_MIN} max={SLIDER_MAX} step={0.05}
        value={Math.min(SLIDER_MAX, Math.max(SLIDER_MIN, shown))}
        onChange={e => set(e.target.valueAsNumber)} onPointerUp={flush} onBlur={flush}/>
    </label>
    <input type="number" aria-label={t("assetManager.npcSheet.height")} disabled={disabled}
      className="w-20 rounded-sm border border-neutral-700 bg-neutral-900 px-2 py-1"
      min={ACTOR_HEIGHT_MIN} max={ACTOR_HEIGHT_MAX} step={0.05} value={Math.round(shown * 1000) / 1000}
      onChange={e => { const n = e.target.valueAsNumber; if (n >= ACTOR_HEIGHT_MIN && n <= ACTOR_HEIGHT_MAX) set(n); }}
      onBlur={flush}/>
    <HeightGauge height={shown}/>
  </div>;
}
