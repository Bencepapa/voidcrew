// The fantasy Settings window: a dark panel over the game (the world stands still while it is open, see
// App.tsx), tabs Graphics / Audio / Gameplay, each with a folding Advanced part; Esc or Done closes it.
// Every control works on the game's real settings: the device's graphics (render/graphics.ts, saved by
// App.tsx), the player's view choices (game/playerViewPrefs.ts), the sound (audio/engine.ts,
// audio/mapMusic.ts), the screen's own choices (game/fantasyUiPrefs.ts). The footer opens the Debug panel.
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { LANGS, setLang, t, useLang } from "../../i18n";
import { setFantasyUiPrefs, useFantasyUiPrefs, FANTASY_UI_DEFAULTS, type MobileGui, type PanelMode } from "../../game/fantasyUiPrefs";
import { clearPlayerView, PLAYER_VIEW_KEYS, savePlayerView, type PlayerView, type PlayerViewKey } from "../../game/playerViewPrefs";
import { GRAPHICS_PRESETS, VIEW_DISTANCE_HIGH, VIEW_DISTANCE_MAX, deviceGraphics, presetOf } from "../../render/graphics";
import { REFLECTION_MODES, isReflectionMode } from "../../render/reflectionMode";
import { DEFAULT_REAR_STRENGTH } from "../../audio/rear";
import { DEFAULT_REVERB_AMOUNT } from "../../audio/roomMix";
import { MAX_REVERB_AMOUNT, MAX_VOLUME_MULTIPLIER } from "../../audio/mapAudioMix";
import { getSoundSettings, setHrtf, setMasterVolume, setMuted, setRearStrength, setReverbAmount, setReverbOn, subscribeSoundSettings } from "../../audio/engine";
import { getMusicSettings, setMusicMuted, setMusicVolume, subscribeMusicSettings } from "../../audio/mapMusic";
import { fpsCounterEnabled, setFpsCounter, subscribeFpsCounter } from "../../render/fpsCounter";
import { setStoredPickupMode, useStoredPickupMode } from "../../game/playPrefs";
import type { ViewportSettings } from "../GameViewport";
import { searchAnchor } from "../../search/searchAnchor";
import { setFantasyUiState, useFantasyUiState } from "./fantasyUiState";

const TABS = ["graphics", "audio", "gameplay"] as const;
type Tab = (typeof TABS)[number];

function Row({ label, title, children }: { label: string; title?: string; children: ReactNode }) {
  return <label className="fui-row"><span title={title}>{label}</span>{children}</label>;
}
function Check({ label, value, onChange, title, anchor }: { label: string; value: boolean; onChange: (v: boolean) => void; title?: string; anchor?: ReturnType<typeof searchAnchor> }) {
  return <Row label={label} title={title}><input type="checkbox" {...anchor} checked={value} onChange={(e) => onChange(e.target.checked)} /></Row>;
}
function Slider({ label, value, min, max, step, show, onChange, title, anchor }: { label: string; value: number; min: number; max: number; step: number; show: (v: number) => string; onChange: (v: number) => void; title?: string; anchor?: ReturnType<typeof searchAnchor> }) {
  return (
    <Row label={label} title={title}>
      <input type="range" {...anchor} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <output>{show(value)}</output>
    </Row>
  );
}
function Choice<T extends string | number>({ label, value, options, onChange, title }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void; title?: string }) {
  return (
    <Row label={label} title={title}>
      <select value={String(value)} onChange={(e) => {
        const picked = options.find(([v]) => String(v) === e.target.value);
        if (picked) onChange(picked[0]);
      }}>
        {options.map(([v, text]) => <option key={String(v)} value={String(v)}>{text}</option>)}
      </select>
    </Row>
  );
}
const pct = (v: number) => `${Math.round(v * 100)}%`;
const cells = (v: number) => t("fantasyUi.cells", { n: v });

function Advanced({ children, forceOpen }: { children: ReactNode; forceOpen?: boolean }) {
  const [open, setOpen] = useState(!!forceOpen);
  useEffect(() => { if (forceOpen) setOpen(true); }, [forceOpen]);
  return (
    <>
      <button type="button" className="fui-advanced" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "▾" : "▸"} {t("fantasyUi.advanced")}
      </button>
      {open && children}
    </>
  );
}

export function useFullscreen() {
  const [on, setOn] = useState(() => !!document.fullscreenElement);
  useEffect(() => {
    const update = () => setOn(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);
  const set = (want: boolean) => {
    const done = want ? document.documentElement.requestFullscreen?.() : document.exitFullscreen?.();
    done?.catch(() => setOn(!!document.fullscreenElement));
  };
  return [on, set] as const;
}

interface ViewProps {
  settings: ViewportSettings;
  set: (patch: Partial<ViewportSettings>) => void;
}

function Graphics({ settings: s, set, forceAdvanced }: ViewProps & { forceAdvanced?: boolean }) {
  const [fullscreen, setFullscreen] = useFullscreen();
  const preset = presetOf(s);
  const presetNames = Object.keys(GRAPHICS_PRESETS);
  return (
    <>
      <Choice label={t("fantasyUi.quality")} value={preset}
        title={t("fantasyUi.qualityHint")}
        options={[...(preset === "Custom" ? [["Custom", t("debug.preset.Custom")] as [string, string]] : []), ...presetNames.map((n) => [n, t(`debug.preset.${n}` as "debug.preset.Low")] as [string, string])]}
        onChange={(name) => {
          const p = GRAPHICS_PRESETS[name];
          if (p) set({ ...p, viewDistance: p.viewDistanceCap });
        }} />
      <Slider label={t("fantasyUi.brightness")} title={t("fantasyUi.brightnessHint")} value={s.brightness} min={0.5} max={1.8} step={0.05} show={pct} onChange={(v) => set({ brightness: v })} />
      <Slider label={t("fantasyUi.viewDistance")} value={s.viewDistance} min={5} max={Math.max(VIEW_DISTANCE_HIGH, s.viewDistanceCap)} step={0.5} show={cells} onChange={(v) => set({ viewDistance: v })} />
      <Slider label={t("fantasyUi.ao")} title={t("fantasyUi.aoHint")} value={s.aoIntensity} min={0} max={2} step={0.05} show={pct} onChange={(v) => set({ aoIntensity: v })} />
      <Choice label={t("fantasyUi.reflections")} title={t("fantasyUi.reflectionsHint")} value={s.reflectionMode}
        options={REFLECTION_MODES.map((m) => [m, t(`fantasyUi.reflections.${m}`)])}
        onChange={(m) => { if (isReflectionMode(m)) set({ reflectionMode: m }); }} />
      <Check label={t("fantasyUi.surfaceSsr")} title={t("fantasyUi.surfaceSsrHint")} value={s.surfaceSsr && s.reflectionMode !== "off"} onChange={(v) => set({ surfaceSsr: v })} />
      <Check label={t("fantasyUi.fullscreen")} value={fullscreen} onChange={setFullscreen} />
      <Advanced forceOpen={forceAdvanced}>
        <Choice label={t("fantasyUi.viewDistanceCap")} title={t("fantasyUi.viewDistanceCapHint")} value={s.viewDistanceCap}
          options={[5, 6, 7, VIEW_DISTANCE_HIGH, VIEW_DISTANCE_MAX].map((n) => [n, n === VIEW_DISTANCE_MAX ? t("fantasyUi.noLimit") : cells(n)])}
          onChange={(v) => set({ viewDistanceCap: v })} />
        <Choice label={t("fantasyUi.resolution")} title={t("fantasyUi.resolutionHint")} value={s.pixelRatioCap} options={[0.5, 0.75, 1, 1.25, 1.5, 2].map((n) => [n, `${n}×`])} onChange={(v) => set({ pixelRatioCap: v })} />
        <Check label={t("fantasyUi.antialias")} title={t("fantasyUi.antialiasHint")} value={s.antialias === 1} onChange={(v) => set({ antialias: v ? 1 : 0 })} />
        <Choice label={t("fantasyUi.lightPool")} title={t("fantasyUi.lightPoolHint")} value={s.lightPool} options={[2, 4, 6, 8].map((n) => [n, String(n)])} onChange={(v) => set({ lightPool: v })} />
        <Check label={t("fantasyUi.normalMaps")} title={t("fantasyUi.normalMapsHint")} value={s.normalMaps === 1} onChange={(v) => set({ normalMaps: v ? 1 : 0 })} />
        <Choice label={t("fantasyUi.wallDetail")} title={t("fantasyUi.wallDetailHint")} value={s.wallDetail}
          options={[[16, t("debug.preset.Low")], [32, t("debug.preset.Medium")], [64, t("debug.preset.High")]]} onChange={(v) => set({ wallDetail: v })} />
        <Choice label={t("fantasyUi.lod")} title={t("fantasyUi.lodHint")} value={s.lodScale}
          options={[[1, t("fantasyUi.lod.normal")], [3, t("fantasyUi.lod.far")], [0, t("fantasyUi.lod.full")]]} onChange={(v) => set({ lodScale: v })} />
        <Slider label={t("fantasyUi.particles")} title={t("fantasyUi.particlesHint")} value={s.particleQuality} min={0.1} max={1} step={0.05} show={pct} onChange={(v) => set({ particleQuality: v })} />
        <Slider label={t("fantasyUi.creatures")} title={t("fantasyUi.creaturesHint")} value={s.ambientCreatures} min={0} max={100} step={5} show={String} onChange={(v) => set({ ambientCreatures: v })} />
        <Check label={t("fantasyUi.impostors")} title={t("fantasyUi.impostorsHint")} value={s.vegetationImpostors} onChange={(v) => set({ vegetationImpostors: v })} />
        <Check label={t("fantasyUi.decals")} title={t("fantasyUi.decalsHint")} value={s.decalsEnabled} onChange={(v) => set({ decalsEnabled: v })} />
        <Check label={t("fantasyUi.sunBeams")} title={t("fantasyUi.sunBeamsHint")} value={s.playerSunBeams} onChange={(v) => set({ playerSunBeams: v })} anchor={searchAnchor("fantasy.graphics.sunBeams")} />
        <Check label={t("fantasyUi.bloom")} title={t("fantasyUi.bloomHint")} value={s.deviceBloom} onChange={(v) => set({ deviceBloom: v })} anchor={searchAnchor("fantasy.graphics.bloom")} />
        <Slider label={t("fantasyUi.bloomStrength")} title={t("fantasyUi.bloomStrengthHint")} value={s.playerBloom} min={0} max={2} step={0.05} show={pct} onChange={(v) => set({ playerBloom: v })} anchor={searchAnchor("fantasy.graphics.bloomStrength")} />
        <Slider label={t("fantasyUi.fov")} title={t("fantasyUi.fovHint")} value={s.fov} min={40} max={100} step={1} show={(v) => `${v}°`} onChange={(v) => set({ fov: v })} />
        <Slider label={t("fantasyUi.fisheye")} title={t("fantasyUi.fisheyeHint")} value={s.fisheye} min={0} max={1} step={0.01} show={pct} onChange={(v) => set({ fisheye: v })} anchor={searchAnchor("fantasy.graphics.fisheye")} />
        <Slider label={t("fantasyUi.bob")} title={t("fantasyUi.bobHint")} value={s.playerBob} min={0} max={2} step={0.05} show={pct} onChange={(v) => set({ playerBob: v })} anchor={searchAnchor("fantasy.graphics.bob")} />
      </Advanced>
    </>
  );
}

function Audio({ forceAdvanced }: { forceAdvanced?: boolean }) {
  const sound = useSyncExternalStore(subscribeSoundSettings, getSoundSettings);
  const music = useSyncExternalStore(subscribeMusicSettings, getMusicSettings);
  return (
    <>
      <Slider label={t("sound.effectsMultiplier")} title={t("sound.volumeMultiplierHint")} value={sound.volume} min={0} max={MAX_VOLUME_MULTIPLIER} step={0.05} show={pct} onChange={setMasterVolume} anchor={searchAnchor("fantasy.audio.effectsVolume")} />
      <Slider label={t("sound.musicMultiplier")} title={t("sound.volumeMultiplierHint")} value={music.volume} min={0} max={MAX_VOLUME_MULTIPLIER} step={0.05} show={pct} onChange={setMusicVolume} anchor={searchAnchor("fantasy.audio.musicVolume")} />
      <Check label={t("fantasyUi.mute")} value={sound.muted && music.muted} onChange={(v) => { setMuted(v); setMusicMuted(v); }} />
      <Advanced forceOpen={forceAdvanced}>
        <Check label={t("fantasyUi.reverb")} title={t("fantasyUi.reverbHint")} value={sound.reverbOn} onChange={setReverbOn} />
        <Slider label={t("fantasyUi.reverbAmount")} title={t("fantasyUi.reverbAmountHint")} value={sound.reverbAmount} min={0} max={MAX_REVERB_AMOUNT} step={DEFAULT_REVERB_AMOUNT / 20} show={(v) => pct(v / DEFAULT_REVERB_AMOUNT)} onChange={setReverbAmount} anchor={searchAnchor("fantasy.audio.reverbAmount")} />
        <Slider label={t("fantasyUi.rear")} title={t("fantasyUi.rearHint")} value={sound.rearStrength} min={0} max={2 * DEFAULT_REAR_STRENGTH} step={DEFAULT_REAR_STRENGTH / 20} show={(v) => pct(v / DEFAULT_REAR_STRENGTH)} onChange={setRearStrength} anchor={searchAnchor("fantasy.audio.rear")} />
        <Check label={t("fantasyUi.hrtf")} value={sound.hrtf} onChange={setHrtf} title={t("fantasyUi.hrtfHint")} anchor={searchAnchor("fantasy.audio.hrtf")} />
      </Advanced>
    </>
  );
}

function Gameplay({ settings: s, set, forceAdvanced }: ViewProps & { forceAdvanced?: boolean }) {
  const prefs = useFantasyUiPrefs();
  const lang = useLang();
  const pickup = useStoredPickupMode();
  const showFps = useSyncExternalStore(subscribeFpsCounter, fpsCounterEnabled);
  return (
    <>
      <Check label={t("fantasyUi.showFps")} value={showFps} onChange={setFpsCounter} />
      <Slider label={t("fantasyUi.uiScale")} value={Math.round(prefs.uiScale * 100)} min={60} max={100} step={5} show={(v) => `${v}%`} onChange={(v) => setFantasyUiPrefs({ uiScale: v / 100 })} />
      <Check label={t("fantasyUi.mergeHands")} value={prefs.mergeHands} onChange={(v) => setFantasyUiPrefs({ mergeHands: v })} />
      <Check label={t("fantasyUi.arrows")} value={prefs.arrows} onChange={(v) => setFantasyUiPrefs({ arrows: v })} />
      <Choice<PanelMode> label={t("fantasyUi.panels")} title={t("fantasyUi.panelsHint")} value={prefs.panels}
        options={[["full", t("fantasyUi.panels.full")], ["dock", t("fantasyUi.panels.dock")], ["compact", t("fantasyUi.panels.compact")]]}
        onChange={(v) => setFantasyUiPrefs({ panels: v })} />
      <Choice<MobileGui> label={t("fantasyUi.mobileGui")} value={prefs.mobileGui}
        options={[["auto", t("fantasyUi.mobileGui.auto")], ["on", t("fantasyUi.on")], ["off", t("fantasyUi.off")]]}
        onChange={(v) => setFantasyUiPrefs({ mobileGui: v })} />
      <Choice label={t("fantasyUi.language")} value={lang} options={LANGS.map((l) => [l, t(l === "hu" ? "common.lang.hu" : "common.lang.en")])} onChange={setLang} />
      <Choice label={t("fantasyUi.pickup")} title={t("fantasyUi.pickupHint")} value={pickup ?? "default"}
        options={[["default", t("fantasyUi.pickup.default")], ["click", t("fantasyUi.pickup.click")], ["auto", t("fantasyUi.pickup.auto")]]}
        onChange={(v) => setStoredPickupMode(v === "default" ? null : v)} />
      <Advanced forceOpen={forceAdvanced}>
        <Check label={t("fantasyUi.gridMovement")} title={t("fantasyUi.gridMovementHint")} value={s.gridMovement} onChange={(v) => set({ gridMovement: v })} />
        <Check label={t("fantasyUi.aimMiniGame")} title={t("fantasyUi.aimMiniGameHint")} value={s.aimMiniGame} onChange={(v) => set({ aimMiniGame: v })} />
        <Slider label={t("fantasyUi.stepTime")} title={t("fantasyUi.stepTimeHint")} value={s.moveDurationMs} min={0} max={2000} step={10} show={(v) => `${v} ms`} onChange={(v) => set({ moveDurationMs: v })} anchor={searchAnchor("fantasy.gameplay.stepTime")} />
      </Advanced>
    </>
  );
}

export interface FantasySettingsProps {
  stageW: number;
  settings: ViewportSettings;
  onSettings: (next: ViewportSettings) => void;
  // the world's and the map's own values, what Defaults goes back to
  viewBase: ViewportSettings;
  // what the Debug button does (default: close this and open the screen's debug panel)
  onDebug?: () => void;
}

export function FantasySettings({ stageW, settings, onSettings, viewBase, onDebug }: FantasySettingsProps) {
  const focus = useFantasyUiState().settingsFocus;
  const [tab, setTab] = useState<Tab>(() => focus?.tab ?? "graphics");
  useEffect(() => { if (focus) setTab(focus.tab); }, [focus]);
  const close = () => setFantasyUiState({ settingsOpen: false, settingsFocus: null });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      close();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
  const set = (patch: Partial<ViewportSettings>) => {
    onSettings({ ...settings, ...patch });
    const player = Object.fromEntries(Object.entries(patch).filter(([k]) => (PLAYER_VIEW_KEYS as readonly string[]).includes(k))) as PlayerView;
    if (Object.keys(player).length) savePlayerView(player);
  };
  const defaults = () => {
    if (tab === "gameplay") {
      setFantasyUiPrefs(FANTASY_UI_DEFAULTS);
      setStoredPickupMode(null);
    }
    if (tab === "audio") {
      setMasterVolume(0.8);
      setMusicVolume(0.7);
      setMuted(false);
      setMusicMuted(false);
      return;
    }
    clearPlayerView();
    const base = Object.fromEntries(PLAYER_VIEW_KEYS.map((k: PlayerViewKey) => [k, viewBase[k]]));
    const device = deviceGraphics();
    onSettings({ ...settings, ...base, ...(tab === "graphics" ? { ...device, viewDistance: device.viewDistanceCap, fisheye: 0 } : {}) });
  };
  const x = (stageW - 1100) / 2;
  return (
    <>
      <div className="fui-shade" onClick={close} />
      <div className="fui-panel fui-window" role="dialog" aria-label={t("fantasyUi.settings")} style={{ left: x, top: 70, width: 1100, height: 940 }}>
        <div className="fui-title">{t("fantasyUi.settings")}</div>
        <button type="button" className="fui-btn fui-close" onClick={close} aria-label={t("dialog.close")}>✕</button>
        <div className="fui-tabs">
          {TABS.map((name) => (
            <button key={name} type="button" className={`fui-btn${tab === name ? " on" : ""}`} onClick={() => setTab(name)}>
              {t(`fantasyUi.tab.${name}`)}
            </button>
          ))}
        </div>
        <div className="fui-form">
          {tab === "graphics" && <Graphics settings={settings} set={set} forceAdvanced={focus?.tab === "graphics"} />}
          {tab === "audio" && <Audio forceAdvanced={focus?.tab === "audio"} />}
          {tab === "gameplay" && <Gameplay settings={settings} set={set} forceAdvanced={focus?.tab === "gameplay"} />}
        </div>
        <div className="fui-footer">
          <button type="button" className="fui-btn" onClick={defaults}>{t("fantasyUi.defaults")}</button>
          <button type="button" className="fui-btn" onClick={onDebug ?? (() => setFantasyUiState({ settingsOpen: false, settingsFocus: null, debugOpen: true }))}>{t("fantasyUi.debug")}</button>
          <button type="button" className="fui-btn on" onClick={close}>{t("fantasyUi.done")}</button>
        </div>
      </div>
    </>
  );
}
