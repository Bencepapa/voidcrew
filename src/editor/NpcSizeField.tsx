import { useEffect, useRef, useState } from "react";
import { ACTOR_ELEVATION_MAX, ACTOR_HEIGHT_MAX, ACTOR_HEIGHT_MIN } from "../game/sharedActorDefinition";
import { t, type Key } from "../i18n";

// the slider's range (a definition accepts more; this is what's sensible to drag)
const SLIDER_MIN = 0.2;
const SLIDER_MAX = 2.5;
// a drag is saved once it rests this long (every save rebuilds what shows the NPC)
const SETTLE_MS = 150;

interface FieldProps { value: number; onChange: (value: number) => void; disabled?: boolean }

// An NPC's size on the map (wall heights): slider and number.
export const NpcSizeField = (props: FieldProps) => <WallHeightField {...props} label="assetManager.npcSheet.height"
  hint="assetManager.npcSheet.heightHint" min={ACTOR_HEIGHT_MIN} max={ACTOR_HEIGHT_MAX} sliderMin={SLIDER_MIN}/>;

// How high an NPC flies above the floor (wall heights, 0: it walks): slider and number.
export const NpcElevationField = (props: FieldProps) => <WallHeightField {...props} label="assetManager.npcSheet.elevation"
  hint="assetManager.npcSheet.elevationHint" min={0} max={ACTOR_ELEVATION_MAX} sliderMin={0}/>;

// a length in wall heights: a slider over the sensible range, a number for the whole allowed one
function WallHeightField({ value, onChange, disabled, label, hint, min, max, sliderMin }: FieldProps & {
  label: Key; hint: Key; min: number; max: number; sliderMin: number;
}) {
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
  return <div className="flex flex-wrap items-center gap-2" title={t(hint)}>
    <label className="flex flex-wrap items-center gap-2">{t(label)}
      <input type="range" className="w-40" disabled={disabled} min={sliderMin} max={SLIDER_MAX} step={0.05}
        value={Math.min(SLIDER_MAX, Math.max(sliderMin, shown))}
        onChange={e => set(e.target.valueAsNumber)} onPointerUp={flush} onBlur={flush}/>
    </label>
    <input type="number" aria-label={t(label)} disabled={disabled}
      className="w-20 rounded-sm border border-neutral-700 bg-neutral-900 px-2 py-1"
      min={min} max={max} step={0.05} value={Math.round(shown * 1000) / 1000}
      onChange={e => { const n = e.target.valueAsNumber; if (n >= min && n <= max) set(n); }}
      onBlur={flush}/>
  </div>;
}
