import { HAZE_DEFAULTS, HAZE_LIMITS, type HazeSpec } from "../../game/haze";
import { FORCE_DEFAULTS, FORCE_LIMITS, type ForceSpec } from "../../game/forces";
import { ColorField } from "../ColorField";
import { useContext } from "react";
import { t } from "../../i18n";
import type { EditorBarProps } from "../EditorBar";
import { CommitContext, Section, slider, chanceSlider, linkFields, BUTTON, idle, smokeBlow } from "./parts";

import { EffectFields } from "../EffectFields";
import { PARTICLE_DEFAULTS, PARTICLE_LIMITS, PETAL_OWN_LIGHT_DEFAULT, type ParticleTuning } from "../../game/particleTuning";
import { BEAM_DEFAULTS, BEAM_LIMITS, type BeamSpec } from "../../game/beams";
import { SmokeTrapFields } from "./SmokeTrapFields";
// a shaft of light put down by hand: which way it points, how big it is and what it does
function BeamFields({ beam, onChange }: { beam: BeamSpec; onChange: (beam: BeamSpec) => void }) {
  const field = (key: Exclude<keyof BeamSpec, "round" | "upright">, label: string, step: number) =>
    slider(label, beam[key], BEAM_LIMITS[key][0], BEAM_LIMITS[key][1], step, (v) => onChange({ ...beam, [key]: v }), BEAM_DEFAULTS[key]);
  return <>
    {field("yaw", t("editorBar.heading"), 5)}
    {field("pitch", t("editorBar.tilt"), 5)}
    {field("length", t("effects.beamLength"), 0.25)}
    <label className="flex items-center gap-1">
      <input type="checkbox" checked={beam.round} onChange={(e) => onChange({ ...beam, round: e.target.checked })} />
      {t("effects.beamRound")}</label>
    {field("width", t("effects.beamWidth"), 0.05)}
    {field("height", t("effects.beamHeight"), 0.05)}
    {field("flare", t("effects.beamFlare"), 0.1)}
    {field("strength", t("effects.beamStrength"), 0.05)}
    {field("light", t("effects.beamLight"), 0.05)}
    {field("dust", t("effects.beamDust"), 0.1)}
    {field("dustSize", t("effects.beamDustSize"), 0.05)}
    {field("dustOpacity", t("effects.beamDustOpacity"), 0.05)}
    {field("swirl", t("effects.beamSwirl"), 0.05)}
    {field("drift", t("effects.beamDrift"), 0.05)}
    {beam.drift > 0 && <>
      {field("driftYaw", t("effects.beamDriftYaw"), 5)}
      {field("driftPitch", t("effects.beamDriftPitch"), 5)}
    </>}
  </>;
}

// motes, petals, fireflies: their own (see particleTuning.ts)
function TuningFields({ smoke, onChange }: { smoke: NonNullable<EditorBarProps["smoke"]>; onChange: EditorBarProps["onSmokeChange"] }) {
  const field = (key: keyof ParticleTuning, label: string, step: number) =>
    slider(label, smoke[key] ?? PARTICLE_DEFAULTS[key], PARTICLE_LIMITS[key][0], PARTICLE_LIMITS[key][1], step,
      (v) => onChange({ [key]: v }), PARTICLE_DEFAULTS[key]);
  if (smoke.effect === "motes") return field("ownLight", t("effects.ownLight"), 0.05);
  if (smoke.effect === "petals") return <>{slider(t("effects.ownLight"), smoke.ownLight ?? PETAL_OWN_LIGHT_DEFAULT, PARTICLE_LIMITS.ownLight[0], PARTICLE_LIMITS.ownLight[1], 0.05,
    (v) => onChange({ ownLight: v }), PETAL_OWN_LIGHT_DEFAULT)}{field("petalRest", t("effects.petalRest"), 0.5)}</>;
  if (smoke.effect !== "fireflies") return null;
  return <>
    {field("flySpeed", t("effects.flySpeed"), 0.05)}
    {field("flyBrightness", t("effects.flyBrightness"), 0.05)}
    {field("flyBlink", t("effects.flyBlink"), 0.05)}
    {field("flyArea", t("effects.flyArea"), 0.1)}
    {field("flyHeight", t("effects.flyHeight"), 0.05)}
  </>;
}

function ForceFields({ force, onChange }: { force: ForceSpec; onChange: (force: ForceSpec) => void }) {
  const field = (key: keyof ForceSpec, label: string) =>
    slider(label, force[key], FORCE_LIMITS[key][0], FORCE_LIMITS[key][1], 0.1, (v) => onChange({ ...force, [key]: v }), FORCE_DEFAULTS[key]);
  return <>
    {field("radius", t("effects.forceRadius"))}
    {field("pull", t("effects.forcePull"))}
    {field("whirl", t("effects.forceWhirl"))}
    {field("turbulence", t("effects.forceTurbulence"))}
    {field("gravity", t("effects.forceGravity"))}
  </>;
}

function HazeFields({ haze, onChange }: { haze: HazeSpec; onChange: (haze: HazeSpec) => void }) {
  const field = (key: keyof HazeSpec, label: string) =>
    slider(label, haze[key], HAZE_LIMITS[key][0], HAZE_LIMITS[key][1], 0.1, (v) => onChange({ ...haze, [key]: v }), HAZE_DEFAULTS[key]);
  return <>
    {field("width", t("effects.hazeWidth"))}
    {field("height", t("effects.hazeHeight"))}
    {field("strength", t("effects.hazeStrength"))}
    {field("speed", t("effects.hazeSpeed"))}
  </>;
}

export function SmokeFields(p: EditorBarProps) {
const commit=useContext(CommitContext);
if (!p.smoke) return null;
return <>
<Section kind="smoke" section="transform">
{slider(t("editorBar.height"), p.smoke.height, 0, Math.max(0, p.smoke.roomHeight - 0.05), 0.05, (v) => p.onSmokeChange({ pos: [NaN, v, NaN] }))}
</Section>
<SmokeTrapFields {...p}/>
<Section kind="smoke" section="look">
<EffectFields onCommit={commit} value={{...p.smoke,height:p.smoke.effectHeight}} onChange={p.onSmokeChange}/>
{p.smoke.effect==="fire" && (
              <label className="flex items-center gap-1" title={t("editorBar.onlyDecorationATorchTheFlamesAnd")}>
                <input type="checkbox" checked={p.smoke.decorative} onChange={(e) => p.onSmokeChange({ decorative: e.target.checked || undefined })} />
                {t("editorBar.decoration")}</label>
            )}
{p.smoke.effect === "beam" && p.smoke.beam && <BeamFields beam={p.smoke.beam} onChange={(beam) => p.onSmokeChange({ beam })}/>}
{p.smoke.effect === "force" && p.smoke.force && <ForceFields force={p.smoke.force} onChange={(force) => p.onSmokeChange({ force })}/>}
{p.smoke.effect === "haze" && p.smoke.haze && <HazeFields haze={p.smoke.haze} onChange={(haze) => p.onSmokeChange({ haze })}/>}
{!["beam", "force", "haze"].includes(p.smoke.effect ?? "") && <>
<TuningFields smoke={p.smoke} onChange={p.onSmokeChange}/>
{slider(t("editorBar.amount"), p.smoke.density, 0.25, 3, 0.25, (v) => p.onSmokeChange({ density: v === 1 ? undefined : v }))}
{slider(t("editorBar.puffSize"), p.smoke.size, p.smoke.effect === "petals" ? 0.1 : 0.4, 2.5, 0.1, (v) => p.onSmokeChange({ size: v === 1 ? undefined : v }))}
{p.smoke.effect !== "groundfog" && <>
{slider(t("editorBar.opacityLit"), p.smoke.opacity, 0.05, 1.5, 0.05, (v) => p.onSmokeChange({ opacity: v === 1 ? undefined : v }))}
{slider(t("editorBar.opacityDark"), p.smoke.opacityDark, 0, 1, 0.05, (v) => p.onSmokeChange({ opacityDark: Math.abs(v - 0.3) < 0.001 ? undefined : v }))}
</>}
</>}
{p.smoke.effect !== "force" && p.smoke.effect !== "haze" && <label className="flex items-center gap-1">
              {t("editorBar.color")}<ColorField value={p.smoke.color} onChange={color => p.onSmokeChange({color})}/>
            </label>}
</Section>
{p.smoke.effect === "fire" && <Section kind="smoke" section="light">
<label className="flex items-center gap-1">
              {t("editorBar.lightColor")}<ColorField value={p.smoke.lightColor ?? "#ff7a2a"} onChange={lightColor => p.onSmokeChange({lightColor})}/>
              <button type="button" className={`${BUTTON} ${idle}`} onClick={() => p.onSmokeChange({ lightColor: undefined })}>{t("editorBar.reset")}</button>
            </label>
{slider(t("editorBar.lightStrength"), p.smoke.lightIntensity, 0, 3, 0.05, (v) => p.onSmokeChange({ lightIntensity: v === 1 ? undefined : v }))}
{slider(t("editorBar.lightReach"), p.smoke.lightReach, 0.2, 3, 0.05, (v) => p.onSmokeChange({ lightReach: v === 1 ? undefined : v }))}
</Section>}
<Section kind="smoke" section="logic">
{chanceSlider(p.smoke.chance, (chance) => p.onSmokeChange({ chance }))}
{linkFields(p.smoke.links, p.linkIds, p.onSmokeChange)}
</Section>
{!["beam", "force", "haze"].includes(p.smoke.effect ?? "") && <Section kind="smoke" section="advanced">
{slider(t("editorBar.blow"), p.smoke.blow.speed, 0, 4, 0.25, (v) => p.onSmokeChange({ blow: smokeBlow({ ...p.smoke!.blow, speed: v }) }))}
{p.smoke.blow.speed > 0 && (
              <>
                {slider(t("editorBar.heading"), p.smoke.blow.yaw, 0, 345, 15, (v) => p.onSmokeChange({ blow: smokeBlow({ ...p.smoke!.blow, yaw: v }) }))}
                {slider(t("editorBar.tilt"), p.smoke.blow.pitch, -90, 90, 15, (v) => p.onSmokeChange({ blow: smokeBlow({ ...p.smoke!.blow, pitch: v }) }))}
              </>
            )}
</Section>}
<footer className="flex flex-wrap gap-2 border-t border-neutral-700 p-2"><button type="button" className={`${BUTTON} ${idle}`} onClick={p.onSmokeDelete} title={t("editorBar.delete")}>{t("editorBar.remove")}</button>
<button type="button" className={`${BUTTON} ${idle}`} onClick={p.onSmokeDeselect}>{t("editorBar.done")}</button></footer>
</>;
}

