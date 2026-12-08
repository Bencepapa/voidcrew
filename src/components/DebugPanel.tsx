import { setDebugMortars, useWorkshop } from "../game/workshopStore";
import { useEffect, useState } from "react";
import { requestLightningStrike } from "../render/lightning";
import type { ReactNode } from "react";
import { LIVERY_HUES, MOOD_LEVELS, moodOf } from "../game/variation";
import type { ShipMood } from "../game/variation";
import type { ViewportSettings, ViewportStats } from "./GameViewport";
import { downloadMap } from "../editor/mapStore";
import { TEXTURE_SETS, textureSetsOfKind } from "../render/textureSets";
import { LENS_MAX_STRENGTH } from "../render/lens";
import { defaultPostSettings, hueOfHex, hueToHex } from "../render/postSettings";
import type { PostMaskMode, PostOthersMode, PostRule, PostRuleMode } from "../render/postSettings";
import { LOCKED_WORLD, WORLDS, switchWorld } from "../game/worlds";
import { setAutoLoadShared, useAutoLoadShared } from "../editor/autoSharedPrefs";
import { GRAPHICS_PRESETS, VIEW_DISTANCE_HIGH, VIEW_DISTANCE_MAX, effectiveViewDistance, presetOf } from "../render/graphics";
import { SUN_BEAM_MODES, isSunBeamMode } from "../render/sunBeamMode";
import { REFLECTION_MODES, isReflectionMode, puddleSsrMode } from "../render/reflectionMode";
import type { WorldId } from "../game/worlds";
import { LangSwitch } from "../i18n/LangSwitch";
import { storyEnabled, useStoryRevision } from "../game/story/storyRuntime";
import { PlayToggle } from "./PlayToggle";
import { StoryDebugSection } from "./StoryDebugSection";
import { AudioProbeSection } from "./AudioProbeSection";
import { RenderExperimentControls } from "./RenderExperimentControls";
import { parsePostText, postToText } from "../render/postSettingsStore";
import { SoundSection } from "./SoundSection";
import { SharedCacheDebugSection } from "./SharedCacheDebugSection";
import { parsePickupMode, worldDefaultPickup } from "../game/pickupMode";
import { setEnemiesOff, setStoredPickupMode, useEnemiesOff, useStoredPickupMode } from "../game/playPrefs";
import { sharedConfigured } from "../editor/sharedAuth";
import { useSharedImages } from "../render/sharedImages";
import { t, formatNumber, type Key } from "../i18n";
import type { TextureSetKind } from "../render/textureSets";
import type { MapFile } from "../game/mapFormat";
import { searchAnchor } from "../search/searchAnchor";

interface DebugPanelProps {
  settings: ViewportSettings;
  onChange: (settings: ViewportSettings) => void;
  stats: ViewportStats | null;
  // translucent, non-scrolling variant for the mobile overlay layout (the
  // overlay container scrolls instead)
  compact?: boolean;
  // the current map, for its download button
  mapId?: string;
  // opens the map editor
  onEditMap?: () => void;
  onReleaseNotes?: () => void;
  onRestartLevel: () => void;
  restartLevelDisabled: boolean;
  resetEditorActors: boolean;
  onResetEditorActorsChange: (value: boolean) => void;
  // the deck variation being played (see variation.ts), and a new one
  seed?: number;
  onReroll?: () => void;
  // the ship's mood (see variation.ts): as played, and the parts set here
  // instead of rolled
  mood?: ShipMood;
  moodOverride?: Partial<ShipMood>;
  onMood?: (override: Partial<ShipMood>) => void;
  // the world the map belongs to (switching reopens the game in another)
  world?: WorldId;
  // inside the map editor the map's own tab is one click away already
  inEditor?: boolean;
  // the map's default texture sets (MapFile.textures) and changing one
  mapTextures?: MapFile["textures"];
  onMapTexture?: (slot: string, setId: string | undefined) => void;
}

interface SliderConfig {
  key: keyof ViewportSettings;
  label: Key;
  min: number;
  max: number;
  step: number;
  anchor?: ReturnType<typeof searchAnchor>;
}

const VIEW_SLIDERS: SliderConfig[] = [
  { key: "fov", label: "debug.fov", min: 40, max: 100, step: 1, anchor: searchAnchor("debug.camera.fov") },
  { key: "fisheye", label: "debug.fisheye", min: 0, max: LENS_MAX_STRENGTH, step: 0.05, anchor: searchAnchor("debug.camera.fisheye") },
  { key: "moveDurationMs", label: "debug.stepDurationMs", min: 60, max: 600, step: 10, anchor: searchAnchor("debug.camera.stepDuration") },
];

const ACCENT_RATIO_SLIDER: SliderConfig = { key: "accentRatio", label: "debug.accentShareOfWalls", min: 0, max: 1, step: 0.05, anchor: searchAnchor("debug.textures.accentRatio") };

// how vivid a texture's pixel must be to count as accent (see accent.ts)
const ACCENT_SLIDERS: SliderConfig[] = [{ key: "accentMinSat", label: "debug.accentMinSaturation", min: 0, max: 1, step: 0.05, anchor: searchAnchor("debug.lights.accentMinSat") }];
const LIVERY_NAMES: Record<number, Key> = {"0":"debug.color.red","30":"debug.color.orange","55":"debug.color.yellow","120":"debug.color.green","185":"debug.color.cyan","215":"debug.color.blue","280":"debug.color.purple"};

const CAMERA_SLIDERS: SliderConfig[] = [
  { key: "eyeHeight", label: "debug.eyeHeight", min: 0.1, max: 0.9, step: 0.01, anchor: searchAnchor("debug.camera.eyeHeight") },
  { key: "cameraPullback", label: "debug.cameraPullback", min: 0, max: 0.49, step: 0.01, anchor: searchAnchor("debug.camera.pullback") },
];

const GRAPHICS_LABELS: Record<string, Key> = {"Low":"debug.preset.Low","Medium":"debug.preset.Medium","High":"debug.preset.High","Ultra":"debug.preset.Ultra","Custom":"debug.preset.Custom"};
const MOOD_LABELS: Record<string, Key> = {"light":"debug.mood.light","threat":"debug.mood.threat","clutter":"debug.mood.clutter","smoke":"debug.mood.smoke","fire":"debug.mood.fire","doors":"debug.mood.doors","locks":"debug.mood.locks","robots":"debug.mood.robots","bright":"debug.mood.bright","dim":"debug.mood.dim","dark":"debug.mood.dark","low":"debug.mood.low","medium":"debug.mood.medium","high":"debug.mood.high","sparse":"debug.mood.sparse","normal":"debug.mood.normal","cluttered":"debug.mood.cluttered","clear":"debug.mood.clear","hazy":"debug.mood.hazy","smoky":"debug.mood.smoky","cold":"debug.mood.cold","smouldering":"debug.mood.smouldering","burning":"debug.mood.burning","few":"debug.mood.few","some":"debug.mood.some","many":"debug.mood.many","dormant":"debug.mood.dormant","fooled":"debug.mood.fooled","hostile":"debug.mood.hostile"};
const SELECT = "bg-neutral-800 border border-neutral-700 text-[11px] px-1 py-0.5 rounded-sm";

export function DebugPanel({
  settings,
  onChange,
  stats,
  compact,
  mapId,
  onEditMap,
  onReleaseNotes,
  onRestartLevel,
  restartLevelDisabled,
  resetEditorActors,
  onResetEditorActorsChange,
  seed,
  onReroll,
  mood,
  moodOverride,
  onMood,
  world,
  inEditor,
  mapTextures,
  onMapTexture,
}: DebugPanelProps) {
  useStoryRevision();
  const workshop = useWorkshop();
  function set<K extends keyof ViewportSettings>(key: K, value: ViewportSettings[K]) {
    onChange({ ...settings, [key]: value });
  }

  function slider(s: SliderConfig) {
    return (
      <div key={s.key} className="flex flex-col gap-0.5">
        <div className="flex justify-between text-[10px] text-neutral-300">
          <span>{t(s.label)}</span>
          <span>{formatNumber(settings[s.key] as number, s.step >= 1 ? 0 : s.step >= 0.01 ? 2 : 3)}</span>
        </div>
        <input
          type="range"
          {...s.anchor}
          min={s.min}
          max={s.max}
          step={s.step}
          value={settings[s.key] as number}
          onChange={(e) => set(s.key, parseFloat(e.target.value) as ViewportSettings[typeof s.key])}
          className="w-full"
        />
      </div>
    );
  }

  function range(label: string, value: number, min: number, max: number, step: number, onValue: (value: number) => void, anchor?: ReturnType<typeof searchAnchor>) {
    return (
      <div className="flex flex-col gap-0.5">
        <div className="flex justify-between text-[10px] text-neutral-300">
          <span>{label}</span>
          <span>{formatNumber(value, step >= 1 ? 0 : step >= 0.01 ? 2 : 3)}</span>
        </div>
        <input
          type="range"
          {...anchor}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onValue(parseFloat(e.target.value))}
          className="w-full"
        />
      </div>
    );
  }

  function setRule(index: number, patch: Partial<PostRule>) {
    set("postRules", settings.postRules.map((rule, i) => (i === index ? { ...rule, ...patch } : rule)));
  }

  function ruleEditor(rule: PostRule, index: number) {
    const first = index === 0;
    return (
      <div key={index} className="flex flex-col gap-1 border border-neutral-800 rounded-sm p-1.5">
        <div className="flex items-center gap-2 text-[11px] font-semibold">
          <input type="checkbox" {...(first ? searchAnchor("debug.post.ruleOn") : {})} checked={rule.on} onChange={(e) => setRule(index, { on: e.target.checked })} />
          <span>{t("debug.postRule", { v1: index + 1 })}</span>
        </div>
        <label className="flex items-center justify-between gap-2 text-[10px] text-neutral-300">
          <span>{t("debug.postRuleSource")}</span>
          <input
            type="color"
            {...(first ? searchAnchor("debug.post.ruleHue") : {})}
            value={hueToHex(rule.hue)}
            onChange={(e) => setRule(index, { hue: hueOfHex(e.target.value) })}
            className="h-6 w-10 bg-transparent"
          />
        </label>
        {range(t("debug.postRuleWidth"), rule.width, 5, 90, 1, (v) => setRule(index, { width: v }), first ? searchAnchor("debug.post.ruleWidth") : undefined)}
        {range(t("debug.postRuleMinSat"), rule.minSat, 0, 1, 0.01, (v) => setRule(index, { minSat: v }), first ? searchAnchor("debug.post.ruleMinSat") : undefined)}
        {select(
          t("debug.postRuleMode"),
          <select {...(first ? searchAnchor("debug.post.ruleMode") : {})} value={rule.mode} onChange={(e) => setRule(index, { mode: e.target.value as PostRuleMode })} className={SELECT}>
            <option value="keep">{t("debug.postRuleModeKeep")}</option>
            <option value="shift">{t("debug.postRuleModeShift")}</option>
            <option value="fade">{t("debug.postRuleModeFade")}</option>
          </select>,
        )}
        <label className="flex items-center justify-between gap-2 text-[10px] text-neutral-300">
          <span>{t("debug.postRuleTarget")}</span>
          <input
            type="color"
            {...(first ? searchAnchor("debug.post.ruleTarget") : {})}
            value={rule.target}
            onChange={(e) => setRule(index, { target: e.target.value })}
            className="h-6 w-10 bg-transparent"
          />
        </label>
        {range(t("debug.postRuleSaturation"), rule.sat, 0, 2, 0.05, (v) => setRule(index, { sat: v }), first ? searchAnchor("debug.post.ruleSaturation") : undefined)}
        {range(t("debug.postRuleValue"), rule.val, 0.2, 3, 0.05, (v) => setRule(index, { val: v }), first ? searchAnchor("debug.post.ruleValue") : undefined)}
      </div>
    );
  }

  function check(key: keyof ViewportSettings, label: string, anchor?: ReturnType<typeof searchAnchor>) {
    return (
      <label key={key} className="flex items-center gap-2 text-[11px] cursor-pointer">
        <input
          type="checkbox"
          {...anchor}
          checked={settings[key] as boolean}
          onChange={(e) => set(key, e.target.checked as ViewportSettings[typeof key])}
        />
        {label}
      </label>
    );
  }

  const select = (label: string, control: ReactNode) => (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] text-neutral-300">{label}</span>
      {control}
    </label>
  );

  // the sky images there are (public/skies/index.json)
  const [skies, setSkies] = useState<string[]>([]);
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}skies/index.json`)
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => setSkies(Array.isArray(list) ? list : []))
      .catch(() => {});
  }, []);
  // (and the shared skies uploaded in the Assets manager)
  const sharedSkies = useSharedImages().filter((image) => image.type === "sky");
  // a map default texture: a drop-down of the sets of one kind
  const textureSelect = (slot: string, label: string, kind: TextureSetKind, accent = false, anchor?: ReturnType<typeof searchAnchor>) =>
    select(
      label,
      <select
        {...anchor}
        value={typeof mapTextures?.[slot] === "string" ? mapTextures[slot] as string : ""}
        onChange={(e) => onMapTexture?.(slot, e.target.value || undefined)}
        className={SELECT}
      >
        <option value="">{accent ? t("debug.noneViewerDefault") : t("debug.default")}</option>
        {textureSetsOfKind(kind).map((id) => (
          <option key={id} value={id}>
            {TEXTURE_SETS[id].label}
          </option>
        ))}
      </select>,
    );

  const relief = settings.wallProfile === "relief";
  const autoShared = useAutoLoadShared();
  const enemiesInactive = useEnemiesOff();
  const storedPickup = useStoredPickupMode();

  // a collapsible category, closed until opened
  const section = (title: string, children: ReactNode, hint?: string) => (
    <details className="border border-neutral-800 rounded-sm bg-black/20">
      <summary className="text-[10px] font-semibold text-neutral-200 uppercase tracking-wide cursor-pointer px-2 py-1 select-none">
        {title}
        {hint && <span className="ml-2 normal-case font-normal text-neutral-400">{hint}</span>}
      </summary>
      <div className="flex flex-col gap-2 px-2 pb-2 pt-1">{children}</div>
    </details>
  );
  const button = "text-[11px] border border-neutral-600 rounded-sm px-2 py-1 hover:bg-neutral-800 text-left";

  // the dark fantasy look to / from the clipboard (see render/postSettingsStore.ts); where the browser will not give the
  // clipboard (no permission, an embedded pane) a text box takes its place: the text to copy by hand, or a place to paste into
  const [postNote, setPostNote] = useState("");
  const [postBox, setPostBox] = useState<{ mode: "copy" | "paste"; text: string } | null>(null);
  const copyPost = () => {
    const text = postToText(settings);
    const manual = () => {
      setPostBox({ mode: "copy", text });
      setPostNote("");
    };
    if (!navigator.clipboard?.writeText) return manual();
    navigator.clipboard.writeText(text).then(() => { setPostBox(null); setPostNote(t("debug.postCopied")); }, manual);
  };
  const applyPostText = (text: string | null) => {
    const read = text ? parsePostText(text) : undefined;
    if (!read) {
      setPostNote(t("debug.postPasteInvalid"));
      return;
    }
    onChange({ ...settings, ...read });
    setPostBox(null);
    setPostNote(t("debug.postPasted"));
  };
  const pastePost = () => {
    const manual = () => {
      setPostBox({ mode: "paste", text: "" });
      setPostNote("");
    };
    if (!navigator.clipboard?.readText) return manual();
    navigator.clipboard.readText().then(applyPostText, manual);
  };

  return (
    <div
      className={`w-full flex flex-col gap-1 border border-neutral-700 rounded-sm p-2 text-neutral-200 ${compact ? "bg-neutral-950/95" : "h-full bg-neutral-900/80 overflow-y-auto"}`}
    >
      <div className="relative flex items-center justify-between gap-2 text-[11px] font-semibold text-neutral-200 uppercase tracking-wide">
        {t("debug.debug")}
        {!inEditor && <PlayToggle />}
      </div>
      <div {...searchAnchor("debug.language")} className="flex items-center justify-between gap-2 text-[11px] text-neutral-300">
        <span>{t("common.language")}</span>
        <LangSwitch />
      </div>
      {onReleaseNotes && <button type="button" {...searchAnchor("debug.releaseNotes")} className={button} onClick={onReleaseNotes}>{t("app.releaseArchive")}</button>}
      {world && !LOCKED_WORLD &&
        select(
          t("debug.world"),
          <select {...searchAnchor("debug.world")} value={world} onChange={(e) => switchWorld(e.target.value as WorldId)} className={SELECT}>
            {(Object.values(WORLDS) as { id: WorldId; name: string }[]).map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>,
        )}

      {!inEditor && (onEditMap || mapId) && (
        <div className="flex flex-col gap-1 pt-1">
          {onEditMap && (
            <button type="button" {...searchAnchor("debug.editMap")} onClick={onEditMap} className={`${button} border-amber-500/60 text-amber-200`}>{t("debug.editMapTab")}</button>
          )}
          {mapId && (
            <button type="button" {...searchAnchor("debug.downloadMap")} onClick={() => downloadMap(mapId)} className={button}>{t("debug.downloadMapJson", { v1: mapId })}</button>
          )}
        </div>
      )}

      {section(
        t("debug.lights"),
        <>
          {check("bakedLights", t("debug.bakedLightingOffEveryMapLightReal"), searchAnchor("debug.lights.baked"))}
          {check("showLightProbes", t("debug.showLightProbes"), inEditor ? searchAnchor("debug.lightProbes") : undefined)}
          {settings.bakedLights && (
            <>
              {select(
                t("debug.bakedLight"),
                <select
                  {...searchAnchor("debug.lights.gridMode")}
                  value={settings.lightGridMode}
                  onChange={(e) => set("lightGridMode", e.target.value as ViewportSettings["lightGridMode"])}
                  className={SELECT}
                >
                  <option value="directional">{t("debug.directionalMainLightAmbient")}</option>
                  <option value="cube">{t("debug.cubeSixDirections")}</option>
                </select>,
              )}
              {slider({ key: "lightGridDensity", label: "debug.bakedSamplesPerCellUnlessTheMap", min: 2, max: 32, step: 1, anchor: searchAnchor("debug.lights.gridDensity") })}
              {slider({ key: "lightGridQuickDensity", label: "debug.quickBakeSamplesPerCell", min: 0, max: 4, step: 1, anchor: searchAnchor("debug.lights.quickDensity") })}
              {slider({ key: "lightBounce", label: "debug.lightBounce0UnlitRoomsStayDark", min: 0, max: 3, step: 0.05, anchor: searchAnchor("debug.lights.bounce") })}
              {slider({ key: "skyDomeIntensity", label: "debug.skyDomeStrength0None", min: 0, max: 3, step: 0.05, anchor: searchAnchor("debug.lights.skyDome") })}
              <button type="button" {...searchAnchor("debug.lights.lightning")} className={button} onClick={() => requestLightningStrike()}>{t("effects.lightningStrike")}</button>
            </>
          )}
          {check("probeReflections", t("debug.probeReflections"), searchAnchor("debug.lights.probeReflections"))}
          {slider({ key: "probeReflectionStrength", label: "debug.probeReflectionStrength", min: 0, max: 1, step: 0.05, anchor: searchAnchor("debug.lights.probeReflectionStrength") })}
          {slider({ key: "probeReflectionDensity", label: "debug.probeReflectionDensity", min: 1, max: 3, step: 1, anchor: searchAnchor("debug.lights.probeReflectionDensity") })}
          {check("reflectionTestCubemap", t("debug.reflectionTestCubemap"), searchAnchor("debug.lights.reflectionTestCubemap"))}
          {check("roomMaterialReflections", t("debug.roomMaterialReflections"), searchAnchor("debug.lights.roomMaterialReflections"))}
          {check("showRoomReflectionCube", t("debug.showRoomReflectionCube"), searchAnchor("debug.lights.showRoomReflectionCube"))}
          {select(
            t("debug.shipLivery"),
            <select
              {...searchAnchor("debug.lights.shipLivery")}
              value={String(settings.shipAccent)}
              onChange={(e) => {
                const v = e.target.value;
                set("shipAccent", v === "rolled" || v === "painted" ? v : Number(v));
              }}
              className={SELECT}
            >
              <option value="rolled">{t("debug.rolledForTheShip")}</option>
              <option value="painted">{t("debug.asPainted")}</option>
              {LIVERY_HUES.map((hue) => (
                <option key={hue} value={hue}>
                  {LIVERY_NAMES[hue] ? t(LIVERY_NAMES[hue]) : hue}
                </option>
              ))}
            </select>,
          )}
          {ACCENT_SLIDERS.map(slider)}
        </>,
      )}

      {section(
        t("debug.textureDefaults"),
        <>
          <div className="text-[10px] text-neutral-300">{t("debug.theMapSDefaultTextureSetsWhat")}</div>
          {onMapTexture && (
            <>
              {textureSelect("wall", t("debug.wallTexture"), "wall", false, searchAnchor("debug.textures.wall"))}
              {textureSelect("accent", t("debug.accentTextureSomeWalls"), "wall", true, searchAnchor("debug.textures.accent"))}
              {mapTextures?.accent && slider(ACCENT_RATIO_SLIDER)}
              {textureSelect("floor", t("debug.floorTexture"), "floor", false, searchAnchor("debug.textures.floor"))}
              {textureSelect("ceiling", t("debug.ceilingTexture"), "ceiling", false, searchAnchor("debug.textures.ceiling"))}
              {textureSelect("door", t("debug.door"), "door", false, searchAnchor("debug.textures.door"))}
              {textureSelect("doorFrame", t("debug.doorFrame"), "door", false, searchAnchor("debug.textures.doorFrame"))}
              {textureSelect("liftDoor", t("debug.liftDoor"), "door", false, searchAnchor("debug.textures.liftDoor"))}
              {textureSelect("window", t("debug.window"), "window", false, searchAnchor("debug.textures.window"))}
              {select(
                t("debug.skyImageOpenAirMaps"),
                <select {...searchAnchor("debug.textures.sky")} value={mapTextures?.sky ?? ""} onChange={(e) => onMapTexture("sky", e.target.value || undefined)} className={SELECT}>
                  <option value="">{t("debug.starrySkyGenerated")}</option>
                  {skies.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                  {sharedSkies.map((image) => (
                    <option key={image.id} value={image.id}>
                      {image.name}
                    </option>
                  ))}
                  {mapTextures?.sky && !skies.includes(mapTextures.sky) && !sharedSkies.some((image) => image.id === mapTextures.sky) && (
                    <option value={mapTextures.sky}>{t("editorBar.skyNotLoaded", { id: mapTextures.sky })}</option>
                  )}
                </select>,
              )}
            </>
          )}
        </>,
        t("debug.wallAccentFloorCeilingDoors"),
      )}

      {section(
        t("look.section"),
        <>
          <div className="text-[10px] text-neutral-300">{t("look.debugOffHint")}</div>
          {check("postLookOff", t("look.debugOff"), searchAnchor("debug.look.off"))}
        </>,
      )}

      {section(
        t("debug.postDark"),
        <>
          <div className="text-[10px] text-neutral-300">{t("debug.postDarkHint")}</div>
          {check("postDark", t("debug.postDarkOn"), searchAnchor("debug.post.enabled"))}
          <div className="flex flex-wrap items-center gap-1">
            <button type="button" {...searchAnchor("debug.post.copy")} className={button} title={t("debug.postCopyHint")} onClick={copyPost}>{t("debug.postCopy")}</button>
            <button type="button" {...searchAnchor("debug.post.paste")} className={button} title={t("debug.postPasteHint")} onClick={pastePost}>{t("debug.postPaste")}</button>
          </div>
          {postBox && (
            <div className="flex flex-col gap-1">
              <textarea
                rows={5}
                value={postBox.text}
                readOnly={postBox.mode === "copy"}
                onFocus={(e) => postBox.mode === "copy" && e.target.select()}
                onChange={(e) => setPostBox({ ...postBox, text: e.target.value })}
                placeholder={postBox.mode === "paste" ? t("debug.postPasteHere") : undefined}
                className="w-full bg-neutral-900 border border-neutral-700 rounded-sm text-[10px] p-1 font-mono"
              />
              <div className="flex gap-1">
                {postBox.mode === "paste" && <button type="button" className={button} onClick={() => applyPostText(postBox.text)}>{t("debug.postPasteApply")}</button>}
                <button type="button" className={button} onClick={() => setPostBox(null)}>{t("debug.postClose")}</button>
              </div>
            </div>
          )}
          {postNote && <div className="text-[10px] text-neutral-300">{postNote}</div>}
          {settings.postDark && (
            <>
              {slider({ key: "postDarkness", label: "debug.postDarkness", min: 0, max: 1, step: 0.01, anchor: searchAnchor("debug.post.darkness") })}
              {slider({ key: "postWarm", label: "debug.postWarm", min: 0.5, max: 3, step: 0.05, anchor: searchAnchor("debug.post.warm") })}
              {slider({ key: "postCold", label: "debug.postCold", min: 0.5, max: 3, step: 0.05, anchor: searchAnchor("debug.post.cold") })}
              {slider({ key: "postSaturation", label: "debug.postSaturation", min: 0.5, max: 2, step: 0.05, anchor: searchAnchor("debug.post.saturation") })}
              {slider({ key: "postPalette", label: "debug.postPalette", min: 0, max: 1, step: 0.01, anchor: searchAnchor("debug.post.palette") })}
              {slider({ key: "postVignette", label: "debug.postVignette", min: 0, max: 1, step: 0.01, anchor: searchAnchor("debug.post.vignette") })}
              {select(
                t("debug.postMask"),
                <select {...searchAnchor("debug.post.mask")} value={settings.postMask} onChange={(e) => set("postMask", e.target.value as PostMaskMode)} className={SELECT}>
                  <option value="off">{t("debug.postMaskOff")}</option>
                  <option value="rules">{t("debug.postMaskRules")}</option>
                </select>,
              )}
              <div className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400">{t("debug.postRules")}</div>
              {settings.postRules.map(ruleEditor)}
              <div className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400">{t("debug.postOthers")}</div>
              {select(
                t("debug.postOthersMode"),
                <select
                  {...searchAnchor("debug.post.othersMode")}
                  value={settings.postOthers.mode}
                  onChange={(e) => set("postOthers", { ...settings.postOthers, mode: e.target.value as PostOthersMode })}
                  className={SELECT}
                >
                  <option value="keep">{t("debug.postOthersKeep")}</option>
                  <option value="fade">{t("debug.postOthersFade")}</option>
                </select>,
              )}
              {settings.postOthers.mode === "fade" &&
                range(t("debug.postOthersFadeAmount"), settings.postOthers.fade, 0, 1, 0.01, (v) =>
                  set("postOthers", { ...settings.postOthers, fade: v }),
                searchAnchor("debug.post.othersFade"))}
              <button
                type="button"
                {...searchAnchor("debug.post.reset")}
                onClick={() => onChange({ ...settings, ...defaultPostSettings(), postDark: settings.postDark, postLookOff: settings.postLookOff })}
                className={button}
              >
                {t("debug.postReset")}
              </button>
            </>
          )}
        </>,
      )}

      {section(
        t("debug.graphics"),
        <>
          <div className="text-[10px] text-neutral-300">{t("debug.forAWeakerDeviceFewerParticlesCoarser")}</div>
          {select(
            t("debug.preset"),
            <select
              {...searchAnchor("debug.graphics.preset")}
              value={presetOf(settings)}
              onChange={(e) => {
                const preset = GRAPHICS_PRESETS[e.target.value];
                // (the view distance goes out to the preset's limit: Ultra
                // is for seeing far, and High at 7 cells of its 9 left a
                // lit hall 7 cells off in the dark; Low's and Medium's are
                // their limits anyway)
                if (preset) onChange({ ...settings, ...preset, viewDistance: preset.viewDistanceCap });
              }}
              className={SELECT}
            >
              {presetOf(settings) === "Custom" && <option value="Custom">{t("debug.custom")}</option>}
              {Object.keys(GRAPHICS_PRESETS).map((name) => (
                <option key={name} value={name}>
                  {t(GRAPHICS_LABELS[name])}
                </option>
              ))}
            </select>,
          )}
          {slider({ key: "ambientCreatures", label: "debug.ambientCreatures", min: 0, max: 100, step: 5, anchor: searchAnchor("debug.graphics.ambientCreatures") })}
          {slider({ key: "particleQuality", label: "debug.particlesSmokeFlamesPetals", min: 0.1, max: 1, step: 0.05, anchor: searchAnchor("debug.graphics.particles") })}
          {select(
            t("debug.particleUpdates"),
            <select {...searchAnchor("debug.graphics.particleUpdates")} value={settings.particleEvery} onChange={(e) => set("particleEvery", Number(e.target.value))} className={SELECT}>
              <option value={1}>{t("debug.everyFrame")}</option>
              <option value={2}>{t("debug.every2ndFrame")}</option>
              <option value={3}>{t("debug.every3rdFrame")}</option>
            </select>,
          )}
          {select(
            t("debug.smoothWallPolygons"),
            <select {...searchAnchor("debug.graphics.wallDetail")} value={settings.wallDetail} onChange={(e) => set("wallDetail", Number(e.target.value))} className={SELECT}>
              <option value={16}>{t("debug.low512TrianglesAWall")}</option>
              <option value={32}>{t("debug.medium2048")}</option>
              <option value={64}>{t("debug.high8192")}</option>
            </select>,
          )}
          {select(
            t("debug.doorDetail"),
            <select {...searchAnchor("debug.graphics.doorDetail")} value={settings.doorDetail} onChange={(e) => set("doorDetail", Number(e.target.value))} className={SELECT} title={t("debug.doorDetailHint")}>
              <option value={0}>{t("debug.doorDetailAuto")}</option>
              <option value={16}>16</option>
              <option value={32}>32</option>
              <option value={64}>64</option>
              <option value={96}>96</option>
            </select>,
          )}
          {select(
            t("debug.resolutionDevicePixelsPerPixel"),
            <select {...searchAnchor("debug.graphics.resolution")} value={settings.pixelRatioCap} onChange={(e) => set("pixelRatioCap", Number(e.target.value))} className={SELECT}>
              <option value={0.5}>{t("debug.05xBlurryLightest")}</option>
              <option value={0.75}>{t("debug.075xSoft")}</option>
              <option value={1}>{t("debug.1x")}</option>
              <option value={1.25}>{t("debug.125x")}</option>
              <option value={1.5}>{t("debug.15x")}</option>
              <option value={2}>{t("debug.2xSharpest")}</option>
            </select>,
          )}
          {select(
            t("debug.viewDistanceLimitFogClosesIn"),
            <select {...searchAnchor("debug.graphics.viewDistanceCap")} value={settings.viewDistanceCap} onChange={(e) => set("viewDistanceCap", Number(e.target.value))} className={SELECT}>
              <option value={5}>{t("debug.5Cells")}</option>
              <option value={6}>{t("debug.6Cells")}</option>
              <option value={7}>{t("debug.7Cells")}</option>
              <option value={VIEW_DISTANCE_HIGH}>{t("debug.cells", { v1: VIEW_DISTANCE_HIGH })}</option>
              <option value={VIEW_DISTANCE_MAX}>{t("debug.noneCells", { v1: VIEW_DISTANCE_MAX })}</option>
            </select>,
          )}
          {select(
            t("debug.distantDetailWallsDoorsProps"),
            <select {...searchAnchor("debug.graphics.lod")} value={settings.lodScale} onChange={(e) => set("lodScale", Number(e.target.value))} className={SELECT}>
              <option value={1}>{t("debug.normalCoarserFrom2Cells")}</option>
              <option value={3}>{t("debug.farCoarserFrom7Cells")}</option>
              <option value={0}>{t("debug.fullDetailEverywhere")}</option>
            </select>,
          )}
          {select(
            t("debug.smoothedEdgesAntialiasing"),
            <select {...searchAnchor("debug.graphics.antialias")} value={settings.antialias} onChange={(e) => set("antialias", Number(e.target.value))} className={SELECT}>
              <option value={0}>{t("debug.off")}</option>
              <option value={1}>{t("debug.on")}</option>
            </select>,
          )}
          {select(
            t("debug.realLightsAtOnceTorchesFiresFlashes"),
            <select {...searchAnchor("debug.graphics.lightPool")} value={settings.lightPool} onChange={(e) => set("lightPool", Number(e.target.value))} className={SELECT}>
              <option value={2}>{t("debug.2Lightest")}</option>
              <option value={4}>4</option>
              <option value={6}>6</option>
              <option value={8}>{t("debug.8All")}</option>
            </select>,
          )}
          {select(
            t("debug.surfaceNormalMapsFineBumps"),
            <select {...searchAnchor("debug.graphics.normalMaps")} value={settings.normalMaps} onChange={(e) => set("normalMaps", Number(e.target.value))} className={SELECT}>
              <option value={0}>{t("debug.off")}</option>
              <option value={1}>{t("debug.on")}</option>
            </select>,
          )}
          {select(
            t("debug.graphicsReflections"),
            <select {...searchAnchor("debug.graphics.reflections")} value={settings.reflectionMode} onChange={(e) => {
              const mode = e.target.value;
              if (isReflectionMode(mode)) set("reflectionMode", mode);
            }} className={SELECT}>
              {REFLECTION_MODES.map(mode => <option key={mode} value={mode}>{t(`debug.reflectionMode.${mode}`)}</option>)}
            </select>,
          )}
          {select(
            t("debug.graphicsSunBeamMode"),
            <select {...searchAnchor("debug.graphics.sunBeamMode")} value={settings.sunBeamMode} onChange={(e) => {
              const mode = e.target.value;
              if (isSunBeamMode(mode)) set("sunBeamMode", mode);
            }} className={SELECT}>
              {SUN_BEAM_MODES.map(mode => <option key={mode} value={mode}>{t(`debug.sunBeamMode.${mode}`)}</option>)}
            </select>,
          )}
          <label className="flex items-center gap-2">
            <input type="checkbox" {...searchAnchor("debug.graphics.surfaceSsr")} checked={settings.surfaceSsr}
              disabled={settings.reflectionMode === "off"} onChange={(e) => set("surfaceSsr", e.target.checked)} />
            {t("debug.graphicsSurfaceSsr")}
          </label>
          {/* (past VIEW_DISTANCE_HIGH only when the limit above allows) */}
          {slider({
            key: "viewDistance",
            label: "debug.viewDistanceCells",
            min: 5,
            max: Math.max(VIEW_DISTANCE_HIGH, settings.viewDistanceCap),
            step: 0.5,
            anchor: searchAnchor("debug.graphics.viewDistance"),
          })}
          {effectiveViewDistance(settings) < settings.viewDistance && (
            <div className="text-[10px] text-neutral-300">{t("debug.limitedToByThisDeviceSSetting", { v1: effectiveViewDistance(settings) })}</div>
          )}
        </>,
        t("debug.particlesWallPolygonsResolutionViewDistanceLights"),
      )}

      {section(
        t("debug.viewCamera"),
        <>
          {VIEW_SLIDERS.map(slider)}
          {CAMERA_SLIDERS.map(slider)}
          {check("decalsEnabled", t("debug.decals"), searchAnchor("debug.camera.decals"))}
          {check("vegetationImpostors", t("debug.vegetationImpostors"), searchAnchor("debug.camera.vegetationImpostors"))}
          {settings.vegetationImpostors && slider({ key: "vegetationImpostorDistance", label: "debug.vegetationImpostorDistance", min: 2, max: 12, step: 0.5, anchor: searchAnchor("debug.camera.vegetationImpostorDistance") })}
          {select(
            t("debug.geometryView"),
            <select
              {...searchAnchor("debug.camera.geometryView")}
              value={settings.geometryView}
              onChange={(e) => set("geometryView", e.target.value as ViewportSettings["geometryView"])}
              className={SELECT}
            >
              <option value="textured">{t("debug.textured")}</option>
              <option value="faces">{t("debug.facesOnlyColoredByDirection")}</option>
              <option value="wireframe">{t("debug.wireframe")}</option>
              <option value="normals">{t("debug.normalMapsWhatTheSpritesShowInstead")}</option>
              <option value="depth">{t("debug.depthMaps")}</option>
            </select>,
          )}
          {check("showNormals", t("debug.normalMaps"), searchAnchor("debug.camera.showNormals"))}
          {check("showMetal", t("debug.metalGloss"), searchAnchor("debug.camera.showMetal"))}
          {check("showGlow", t("debug.glowMaps"), searchAnchor("debug.camera.showGlow"))}
          {check("showAO", t("debug.ambientOcclusion"), searchAnchor("debug.camera.showAO"))}
        </>,
      )}

      {section(
        t("debug.smoke"),
        <>
          {select(
            t("debug.smokePuffs"),
            <select
              {...searchAnchor("debug.smoke.style")}
              value={settings.smokeStyle}
              onChange={(e) => set("smokeStyle", e.target.value as ViewportSettings["smokeStyle"])}
              className={SELECT}
            >
              <option value="noise">{t("debug.noiseCloudsMadeInTheGame")}</option>
              <option value="painted">{t("debug.paintedPuffs")}</option>
              <option value="animated">{t("debug.paintedPlayedAsTheyLive")}</option>
              <option value="paintedFew">{t("debug.paintedFewerThickerUpright")}</option>
              <option value="paintedFewAnimated">{t("debug.paintedFewerThickerAll36FramesOnce")}</option>
              <option value="squares">{t("debug.seeThroughSquaresUpright")}</option>
              <option value="turnedSquares">{t("debug.seeThroughSquaresTurning")}</option>
            </select>,
          )}
          {check("smokeWalls", t("debug.smokeBumpsIntoWallsFloorsCeilings"), searchAnchor("debug.smoke.walls"))}
          {check("smokeProps", t("debug.smokeBumpsIntoProps"), searchAnchor("debug.smoke.props"))}
          {check("smokeActors", t("debug.robotsPushSmokeAside"), searchAnchor("debug.smoke.actors"))}
        </>,
      )}

      {section(
        t("debug.playTesting"),
        <>
          <label className="flex items-center gap-2 text-[11px] cursor-pointer">
            <input type="checkbox" {...searchAnchor("debug.play.autoShared")} checked={autoShared} onChange={(e) => setAutoLoadShared(e.target.checked)} />
            {t("debug.autoLoadShared")}
          </label>
          {check("gridMovement", t("debug.gridMovementOffFreeJoysticks"), searchAnchor("debug.play.gridMovement"))}
          {check("aimMiniGame", t("debug.aimingMiniGameOffChanceRoll"), searchAnchor("debug.play.aimMiniGame"))}
          {check("immortalCrew", t("debug.immortalCrewHPStopsAt1"), searchAnchor("debug.play.immortalCrew"))}
          {check("noclip", t("debug.noclipWalkThroughWalls"), searchAnchor("debug.play.noclip"))}
          {check("wallBacking", t("debug.blackWallPillarBacking"), searchAnchor("debug.play.wallBacking"))}
          {check("backingInspect", t("debug.inspectBackingTranslucentWallsColouredPanels"), searchAnchor("debug.play.backingInspect"))}
          {check("enemyScanner", t("debug.scannerEnemyOutlinesCrewGear"), searchAnchor("debug.play.enemyScanner"))}
          <label className="flex items-center gap-2 text-[11px] cursor-pointer">
            <input type="checkbox" {...searchAnchor("debug.play.enemiesInactive")} checked={enemiesInactive} onChange={(e) => setEnemiesOff(e.target.checked)} />
            {t("debug.enemiesInactive")}
          </label>
          <label className="flex items-center gap-2 text-[11px] cursor-pointer">
            <input type="checkbox" {...searchAnchor("debug.play.resetEditorActors")} checked={resetEditorActors} onChange={(e) => onResetEditorActorsChange(e.target.checked)} />
            {t("debug.resetEditorActors")}
          </label>
          {world === "fantasy" && (
            <label className="flex items-center gap-2 text-[11px] cursor-pointer">
              <input type="checkbox" {...searchAnchor("debug.play.debugMortars")} checked={workshop.debugMortars} onChange={(e) => setDebugMortars(e.target.checked)} />
              {t("fantasyUi.debugMortars")}
            </label>
          )}
          <button type="button" {...searchAnchor("debug.play.restartLevel")} onClick={onRestartLevel} disabled={restartLevelDisabled}
            className="self-start border border-neutral-600 rounded-sm px-2 py-0.5 text-[11px] hover:bg-neutral-800 disabled:opacity-50">
            {t("debug.restartLevel")}
          </button>
          {select(
            t("pickup.mode"),
            <select
              {...searchAnchor("debug.play.pickupMode")}
              value={storedPickup ?? ""}
              title={t("pickup.modeHint")}
              onChange={(e) => setStoredPickupMode(parsePickupMode(e.target.value) ?? null)}
              className={SELECT}
            >
              <option value="">{t("pickup.default", { mode: t(`pickup.${worldDefaultPickup(world ?? "scifi")}`) })}</option>
              <option value="auto">{t("pickup.auto")}</option>
              <option value="click">{t("pickup.click")}</option>
            </select>,
          )}
        </>,
      )}

      {sharedConfigured && section(t("debug.swTitle"), <SharedCacheDebugSection />)}

      {section(t("sound.section"), <SoundSection />)}

      {section(t("debug.audioProbe"), <AudioProbeSection />)}

      {storyEnabled() && section(t("debug.story"), <StoryDebugSection />)}

      {seed !== undefined &&
        section(
          t("debug.variationMood"),
          <>
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span>{t("debug.variation", { v1: seed })}</span>
              {onReroll && (
                <button type="button" {...searchAnchor("debug.mood.reroll")} onClick={onReroll} className="border border-neutral-600 rounded-sm px-2 py-0.5 hover:bg-neutral-800">{t("debug.reroll")}</button>
              )}
            </div>
            {mood && onMood && (
              <div className="flex flex-wrap items-center gap-1 text-[11px]">
                {(Object.keys(MOOD_LEVELS) as (keyof ShipMood)[]).map((key) => (
                  <select
                    key={key}
                    value={moodOverride?.[key] ?? ""}
                    title={t("debug.moodHint", { part: t(MOOD_LABELS[key]) })}
                    onChange={(e) => onMood({ ...moodOverride, [key]: e.target.value || undefined })}
                    className={SELECT}
                  >
                    <option value="">{t("debug.rolled", { v1: t(MOOD_LABELS[key]), v2: t(MOOD_LABELS[moodOf(seed ?? 0)[key]]) })}</option>
                    {MOOD_LEVELS[key].map((level) => (
                      <option key={level} value={level}>
                        {t("debug.moodValue", { part: t(MOOD_LABELS[key]), level: t(MOOD_LABELS[level]) })}
                      </option>
                    ))}
                  </select>
                ))}
              </div>
            )}
          </>,
        )}

      {section(t("debug.experiments"), <RenderExperimentControls />)}
      {stats &&
        section(
          t("debug.stats"),
          <div className="text-[10px] text-neutral-300 flex flex-col">
            <span className={stats.fps < 30 ? "text-red-500 font-semibold" : stats.fps < 50 ? "text-amber-600 font-semibold" : "font-semibold"}>{t("debug.fpsMs", { v1: formatNumber(stats.fps, 0), v2: formatNumber(stats.frameMs, 1) })}</span>
            <span>{t("debug.renderedTriangles", { v1: formatNumber(stats.renderedTriangles, 0) })}</span>
            <span>{t("debug.drawCalls", { v1: stats.drawCalls })}</span>
            <span>{t("debug.propInstanceStats", { v1: stats.instancedDrawCalls, v2: stats.instancesDrawn })}</span>
            <span>{t("debug.cellsInSight", { v1: stats.visibleCells })}</span>
            <span>{reflectionFrameText(stats.reflection)}</span>
            {relief && stats.relief && (
              <span>{t("debug.reliefTrianglesWallLevels", { v1: formatNumber(stats.relief.trianglesPerWall, 0), v2: stats.relief.levelCount })}</span>
            )}
            <button
              type="button"
              {...searchAnchor("debug.stats.copy")}
              className={`${button} mt-1 self-start`}
              onClick={() => {
                const puddleMode = puddleSsrMode(settings.reflectionMode, new URLSearchParams(window.location.search).get("puddleSSR"));
                const lines = [
                  t("debug.statsGraphics", { v1: String(mapId), v2: t(GRAPHICS_LABELS[presetOf(settings)]), v3: settings.particleQuality, v4: settings.particleEvery, v5: settings.wallDetail, v6: settings.lodScale, v7: settings.pixelRatioCap, v8: settings.antialias, v9: settings.lightPool, v10: settings.normalMaps, v11: settings.viewDistance }),
                  t("debug.statsScreen", { v1: window.innerWidth, v2: window.innerHeight, v3: window.devicePixelRatio }),
                  t("debug.statsReflections", {
                    v1: t(`debug.reflectionMode.${settings.reflectionMode}`),
                    v2: puddleMode === "only" ? t("debug.statsSsrOnly") : t(`debug.reflectionMode.${puddleMode ?? "off"}`),
                  }),
                  t("debug.fpsMs", { v1: formatNumber(stats.fps, 0), v2: formatNumber(stats.frameMs, 1) }),
                  t("debug.renderedTriangles", { v1: stats.renderedTriangles }),
                  t("debug.drawCalls", { v1: stats.drawCalls }),
                  t("debug.propInstanceStats", { v1: stats.instancedDrawCalls, v2: stats.instancesDrawn }),
                  t("debug.cellsInSight", { v1: stats.visibleCells }),
                  reflectionFrameText(stats.reflection),
                  ...(stats.relief ? [t("debug.reliefTrianglesWallLevels", { v1: stats.relief.trianglesPerWall, v2: stats.relief.levelCount })] : []),
                ];
                copyText(lines.join("\n"));
              }}
            >{t("debug.copyStats")}</button>
          </div>,
        )}
    </div>
  );
}

function reflectionFrameText({ ssrRan, roomForMap, roomCapture }: { ssrRan: boolean; roomForMap: boolean; roomCapture: boolean }) {
  return t("debug.statsReflectionFrame", {
    v1: t(ssrRan ? "common.on" : "common.off"),
    v2: t(roomForMap ? "common.on" : "common.off"),
    v3: t(roomCapture ? "common.on" : "common.off"),
  });
}

// copy text to the clipboard - also over plain http (a phone on the LAN), where
// navigator.clipboard isn't there: a hidden textarea and execCommand then
function copyText(text: string) {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).catch(() => {});
    return;
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  try {
    document.execCommand("copy");
  } catch {
    // (nothing to do)
  }
  area.remove();
}
