import { useSyncExternalStore, type ReactNode } from "react";
import { LANGS, setLang, t, useLang } from "../../i18n";
import { GRAPHICS_PRESETS, VIEW_DISTANCE_HIGH, VIEW_DISTANCE_MAX, effectiveViewDistance, presetOf } from "../../render/graphics";
import { REFLECTION_MODES } from "../../render/reflectionMode";
import { SUN_BEAM_MODES } from "../../render/sunBeamMode";
import { DEFAULT_REAR_STRENGTH } from "../../audio/rear";
import { DEFAULT_REVERB_AMOUNT } from "../../audio/roomMix";
import { MAX_REVERB_AMOUNT, MAX_VOLUME_MULTIPLIER } from "../../audio/mapAudioMix";
import { getSoundSettings, setHrtf, setMasterVolume, setMuted, setRearStrength, setReverbAmount, setReverbOn, subscribeSoundSettings } from "../../audio/engine";
import { getMusicSettings, setMusicMuted, setMusicVolume, subscribeMusicSettings } from "../../audio/mapMusic";
import { fpsCounterEnabled, setFpsCounter, subscribeFpsCounter } from "../../render/fpsCounter";
import { setStoredPickupMode, useStoredPickupMode } from "../../game/playPrefs";
import type { ViewportSettings } from "../../render/viewport/settings";
import { searchAnchor } from "../../search/searchAnchor";
import { Advanced, Check, Choice, Slider, pct, useFullscreen } from "./settingControls";

const cells = (v: number) => t("fantasyUi.cells", { n: v });

export interface ViewProps {
  settings: ViewportSettings;
  set: (patch: Partial<ViewportSettings>) => void;
  pointAndClick?: boolean;
}

export function SettingsGraphics({ settings: s, set, pointAndClick }: ViewProps) {
  const [fullscreen, setFullscreen] = useFullscreen();
  const preset = presetOf(s);
  const presetNames = Object.keys(GRAPHICS_PRESETS);
  return (
    <>
      <Choice label={t("fantasyUi.quality")} anchor={searchAnchor("playerSettings.graphics.preset")} value={preset}
        title={t("fantasyUi.qualityHint")}
        options={[...(preset === "Custom" ? [["Custom", t("debug.preset.Custom")] as [string, string]] : []), ...presetNames.map((n) => [n, t(`debug.preset.${n}` as "debug.preset.Low")] as [string, string])]}
        onChange={(name) => {
          const p = GRAPHICS_PRESETS[name];
          if (p) set(pointAndClick ? p : { ...p, viewDistance: p.viewDistanceCap });
        }} />
      <Slider label={t("fantasyUi.brightness")} anchor={searchAnchor("playerSettings.graphics.brightness")} title={t("fantasyUi.brightnessHint")} value={s.brightness} min={0.5} max={1.8} step={0.05} show={pct} onChange={(v) => set({ brightness: v })} />
      {!pointAndClick && <>
      <Slider label={t("fantasyUi.viewDistance")} anchor={searchAnchor("playerSettings.graphics.viewDistance")} value={s.viewDistance} min={5} max={Math.max(VIEW_DISTANCE_HIGH, s.viewDistanceCap)} step={0.5} show={cells} onChange={(v) => set({ viewDistance: v })} />
      {effectiveViewDistance(s) < s.viewDistance && (
        <small>{t("debug.limitedToByThisDeviceSSetting", { v1: effectiveViewDistance(s) })}</small>
      )}
      </>}
      <Slider label={t("fantasyUi.ao")} anchor={searchAnchor("playerSettings.graphics.ao")} title={t("fantasyUi.aoHint")} value={s.aoIntensity} min={0} max={2} step={0.05} show={pct} onChange={(v) => set({ aoIntensity: v })} />
      <Choice label={t("fantasyUi.reflections")} anchor={searchAnchor("playerSettings.graphics.reflections")} title={t("fantasyUi.reflectionsHint")} value={s.reflectionMode}
        options={REFLECTION_MODES.map((m) => [m, t(`fantasyUi.reflections.${m}`)])}
        onChange={(m) => set({ reflectionMode: m })} />
      <Check label={t("fantasyUi.surfaceSsr")} anchor={searchAnchor("playerSettings.graphics.surfaceSsr")} title={t("fantasyUi.surfaceSsrHint")} value={s.surfaceSsr && s.reflectionMode !== "off"} onChange={(v) => set({ surfaceSsr: v })} />
      <Check label={t("fantasyUi.fullscreen")} anchor={searchAnchor("playerSettings.graphics.fullscreen")} value={fullscreen} onChange={setFullscreen} />
      <Advanced anchor={searchAnchor("playerSettings.graphics.advanced")}>
        <Choice label={t("debug.particleUpdates")} title={t("fantasyUi.particleUpdatesHint")} anchor={searchAnchor("playerSettings.graphics.particleUpdates")} value={s.particleEvery}
          options={[[1, t("debug.everyFrame")], [2, t("debug.every2ndFrame")], [3, t("debug.every3rdFrame")]]}
          onChange={(v) => set({ particleEvery: v })} />
        <Choice label={t("debug.graphicsSunBeamMode")} title={t("fantasyUi.sunBeamModeHint")} anchor={searchAnchor("playerSettings.graphics.sunBeamMode")} value={s.sunBeamMode}
          options={SUN_BEAM_MODES.map((mode) => [mode, t(`debug.sunBeamMode.${mode}`)])}
          onChange={(v) => set({ sunBeamMode: v })} />
        {!pointAndClick && <Choice label={t("fantasyUi.viewDistanceCap")} anchor={searchAnchor("playerSettings.graphics.viewDistanceCap")} title={t("fantasyUi.viewDistanceCapHint")} value={s.viewDistanceCap}
          options={[5, 6, 7, VIEW_DISTANCE_HIGH, VIEW_DISTANCE_MAX].map((n) => [n, n === VIEW_DISTANCE_MAX ? t("fantasyUi.noLimit") : cells(n)])}
          onChange={(v) => set({ viewDistanceCap: v })} />}
        <Choice label={t("fantasyUi.resolution")} anchor={searchAnchor("playerSettings.graphics.resolution")} title={t("fantasyUi.resolutionHint")} value={s.pixelRatioCap} options={[0.5, 0.75, 1, 1.25, 1.5, 2].map((n) => [n, `${n}×`])} onChange={(v) => set({ pixelRatioCap: v })} />
        <Check label={t("fantasyUi.antialias")} anchor={searchAnchor("playerSettings.graphics.antialias")} title={t("fantasyUi.antialiasHint")} value={s.antialias === 1} onChange={(v) => set({ antialias: v ? 1 : 0 })} />
        <Choice label={t("fantasyUi.lightPool")} anchor={searchAnchor("playerSettings.graphics.lightPool")} title={t("fantasyUi.lightPoolHint")} value={s.lightPool} options={[2, 4, 6, 8].map((n) => [n, String(n)])} onChange={(v) => set({ lightPool: v })} />
        <Check label={t("fantasyUi.normalMaps")} anchor={searchAnchor("playerSettings.graphics.normalMaps")} title={t("fantasyUi.normalMapsHint")} value={s.normalMaps === 1} onChange={(v) => set({ normalMaps: v ? 1 : 0 })} />
        <Choice label={t("fantasyUi.wallDetail")} anchor={searchAnchor("playerSettings.graphics.wallDetail")} title={t("fantasyUi.wallDetailHint")} value={s.wallDetail}
          options={[[16, t("debug.preset.Low")], [32, t("debug.preset.Medium")], [64, t("debug.preset.High")]]} onChange={(v) => set({ wallDetail: v })} />
        <Choice label={t("fantasyUi.lod")} anchor={searchAnchor("playerSettings.graphics.lod")} title={t("fantasyUi.lodHint")} value={s.lodScale}
          options={[[1, t("fantasyUi.lod.normal")], [3, t("fantasyUi.lod.far")], [0, t("fantasyUi.lod.full")]]} onChange={(v) => set({ lodScale: v })} />
        <Slider label={t("fantasyUi.particles")} anchor={searchAnchor("playerSettings.graphics.particles")} title={t("fantasyUi.particlesHint")} value={s.particleQuality} min={0.1} max={1} step={0.05} show={pct} onChange={(v) => set({ particleQuality: v })} />
        <Slider label={t("fantasyUi.creatures")} anchor={searchAnchor("playerSettings.graphics.ambientCreatures")} title={t("fantasyUi.creaturesHint")} value={s.ambientCreatures} min={0} max={100} step={5} show={String} onChange={(v) => set({ ambientCreatures: v })} />
        <Check label={t("fantasyUi.impostors")} anchor={searchAnchor("playerSettings.graphics.impostors")} title={t("fantasyUi.impostorsHint")} value={s.vegetationImpostors} onChange={(v) => set({ vegetationImpostors: v })} />
        <Check label={t("fantasyUi.decals")} anchor={searchAnchor("playerSettings.graphics.decals")} title={t("fantasyUi.decalsHint")} value={s.decalsEnabled} onChange={(v) => set({ decalsEnabled: v })} />
        <Check label={t("fantasyUi.sunBeams")} anchor={searchAnchor("playerSettings.graphics.sunBeams")} title={t("fantasyUi.sunBeamsHint")} value={s.playerSunBeams} onChange={(v) => set({ playerSunBeams: v })} />
        <Check label={t("fantasyUi.bloom")} anchor={searchAnchor("playerSettings.graphics.bloom")} title={t("fantasyUi.bloomHint")} value={s.deviceBloom} onChange={(v) => set({ deviceBloom: v })} />
        <Slider label={t("fantasyUi.bloomStrength")} anchor={searchAnchor("playerSettings.graphics.bloomStrength")} title={t("fantasyUi.bloomStrengthHint")} value={s.playerBloom} min={0} max={2} step={0.05} show={pct} onChange={(v) => set({ playerBloom: v })} />
        {!pointAndClick && <>
        <Slider label={t("fantasyUi.fov")} anchor={searchAnchor("playerSettings.graphics.fov")} title={t("fantasyUi.fovHint")} value={s.fov} min={40} max={100} step={1} show={(v) => `${v}°`} onChange={(v) => set({ fov: v })} />
        <Slider label={t("fantasyUi.fisheye")} anchor={searchAnchor("playerSettings.graphics.fisheye")} title={t("fantasyUi.fisheyeHint")} value={s.fisheye} min={0} max={1} step={0.01} show={pct} onChange={(v) => set({ fisheye: v })} />
        <Slider label={t("fantasyUi.bob")} anchor={searchAnchor("playerSettings.graphics.bob")} title={t("fantasyUi.bobHint")} value={s.playerBob} min={0} max={2} step={0.05} show={pct} onChange={(v) => set({ playerBob: v })} />
        </>}
      </Advanced>
    </>
  );
}

export function SettingsAudio() {
  const sound = useSyncExternalStore(subscribeSoundSettings, getSoundSettings);
  const music = useSyncExternalStore(subscribeMusicSettings, getMusicSettings);
  return (
    <>
      <Slider label={t("sound.effectsMultiplier")} title={t("sound.volumeMultiplierHint")} anchor={searchAnchor("playerSettings.audio.effects")} value={sound.volume} min={0} max={MAX_VOLUME_MULTIPLIER} step={0.05} show={pct} onChange={setMasterVolume} />
      <Slider label={t("sound.musicMultiplier")} title={t("sound.volumeMultiplierHint")} anchor={searchAnchor("playerSettings.audio.music")} value={music.volume} min={0} max={MAX_VOLUME_MULTIPLIER} step={0.05} show={pct} onChange={setMusicVolume} />
      <Check label={t("fantasyUi.mute")} anchor={searchAnchor("playerSettings.audio.mute")} value={sound.muted && music.muted} onChange={(v) => { setMuted(v); setMusicMuted(v); }} />
      <Advanced anchor={searchAnchor("playerSettings.audio.advanced")}>
        <Check label={t("fantasyUi.reverb")} anchor={searchAnchor("playerSettings.audio.reverb")} title={t("fantasyUi.reverbHint")} value={sound.reverbOn} onChange={setReverbOn} />
        <Slider label={t("fantasyUi.reverbAmount")} anchor={searchAnchor("playerSettings.audio.reverbAmount")} title={t("fantasyUi.reverbAmountHint")} value={sound.reverbAmount} min={0} max={MAX_REVERB_AMOUNT} step={DEFAULT_REVERB_AMOUNT / 20} show={(v) => pct(v / DEFAULT_REVERB_AMOUNT)} onChange={setReverbAmount} />
        <Slider label={t("fantasyUi.rear")} anchor={searchAnchor("playerSettings.audio.rear")} title={t("fantasyUi.rearHint")} value={sound.rearStrength} min={0} max={2 * DEFAULT_REAR_STRENGTH} step={DEFAULT_REAR_STRENGTH / 20} show={(v) => pct(v / DEFAULT_REAR_STRENGTH)} onChange={setRearStrength} />
        <Check label={t("fantasyUi.hrtf")} anchor={searchAnchor("playerSettings.audio.hrtf")} value={sound.hrtf} onChange={setHrtf} title={t("fantasyUi.hrtfHint")} />
      </Advanced>
    </>
  );
}

export function SettingsGameplay({ settings: s, set, children, pointAndClick }: ViewProps & { children?: ReactNode }) {
  const lang = useLang();
  const pickup = useStoredPickupMode();
  const showFps = useSyncExternalStore(subscribeFpsCounter, fpsCounterEnabled);
  return (
    <>
      <Check label={t("fantasyUi.showFps")} anchor={searchAnchor("playerSettings.gameplay.showFps")} value={showFps} onChange={setFpsCounter} />
      {children}
      <Choice label={t("fantasyUi.language")} anchor={searchAnchor("playerSettings.gameplay.language")} value={lang} options={LANGS.map((l) => [l, t(l === "hu" ? "common.lang.hu" : "common.lang.en")])} onChange={setLang} />
      <Choice label={t("fantasyUi.pickup")} anchor={searchAnchor("playerSettings.gameplay.pickup")} title={t("fantasyUi.pickupHint")} value={pickup ?? "default"}
        options={[["default", t("fantasyUi.pickup.default")], ["click", t("fantasyUi.pickup.click")], ["auto", t("fantasyUi.pickup.auto")]]}
        onChange={(v) => setStoredPickupMode(v === "default" ? null : v)} />
      {!pointAndClick && <Advanced anchor={searchAnchor("playerSettings.gameplay.advanced")}>
        <Check label={t("fantasyUi.gridMovement")} anchor={searchAnchor("playerSettings.gameplay.gridMovement")} title={t("fantasyUi.gridMovementHint")} value={s.gridMovement} onChange={(v) => set({ gridMovement: v })} />
        <Check label={t("fantasyUi.aimMiniGame")} anchor={searchAnchor("playerSettings.gameplay.aimMiniGame")} title={t("fantasyUi.aimMiniGameHint")} value={s.aimMiniGame} onChange={(v) => set({ aimMiniGame: v })} />
        <Slider label={t("fantasyUi.stepTime")} anchor={searchAnchor("playerSettings.gameplay.stepTime")} title={t("fantasyUi.stepTimeHint")} value={s.moveDurationMs} min={0} max={2000} step={10} show={(v) => `${v} ms`} onChange={(v) => set({ moveDurationMs: v })} />
      </Advanced>}
    </>
  );
}
