import { useRef, type ReactNode } from "react";
import type { ViewportSettings, WallProfileId } from "./GameViewport";
import type { SmokeStyle } from "../game/renderLook";
import { LENS_MAX_STRENGTH } from "../render/lens";
import { GraphicsOff } from "../editor/GraphicsOff";
import { t, formatNumber, type Key } from "../i18n";
import { searchAnchor } from "../search/searchAnchor";

const WALL_PROFILE_OPTIONS: { id: WallProfileId; label: Key }[] = [
  { id: "relief", label: "debug.reliefMeshFromDepthMap" },
  { id: "flat", label: "debug.flat" },
  { id: "convex", label: "debug.beveledConvexBulgesOut" },
  { id: "concave", label: "debug.beveledConcaveRecedesIn" },
];

interface SliderConfig {
  key: keyof ViewportSettings;
  label: Key;
  min: number;
  max: number;
  step: number;
  anchor?: ReturnType<typeof searchAnchor>;
}

const LIGHT_SLIDERS: SliderConfig[] = [
  { key: "mapLightIntensity", label: "debug.mapLights", min: 0, max: 3, step: 0.05, anchor: searchAnchor("setting.light.map") },
  { key: "ambientIntensity", label: "debug.ambientLight", min: 0, max: 2, step: 0.05, anchor: searchAnchor("setting.light.ambient") },
];

// the distance fog: where it starts to thicken and where it is fully thick (0: automatic from the view distance)
const FOG_SLIDERS: SliderConfig[] = [
  { key: "fogStart", label: "debug.fogStart", min: 0, max: 20, step: 0.5, anchor: searchAnchor("setting.light.fogStart") },
  { key: "fogEnd", label: "debug.fogEnd", min: 0, max: 30, step: 0.5, anchor: searchAnchor("setting.light.fogEnd") },
];

const RELIEF_SLIDERS: SliderConfig[] = [
  { key: "reliefMinIsland", label: "debug.minFeatureSizePx1Off", min: 1, max: 16, step: 1, anchor: searchAnchor("setting.walls.reliefMinIsland") },
  { key: "aoIntensity", label: "debug.aOStrengthAmbient", min: 0, max: 1.5, step: 0.05, anchor: searchAnchor("setting.walls.aoIntensity") },
  { key: "aoDirect", label: "debug.aOOnDirectLight", min: 0, max: 1, step: 0.05, anchor: searchAnchor("setting.walls.aoDirect") },
  { key: "aoRadius", label: "debug.aORadiusPx", min: 1, max: 16, step: 1, anchor: searchAnchor("setting.walls.aoRadius") },
];

// the floors' own relief depth and normal strength (0: as the walls')
const FLOOR_SLIDERS: SliderConfig[] = [
  { key: "floorReliefDepth", label: "debug.floorReliefDepth", min: 0, max: 0.12, step: 0.005, anchor: searchAnchor("setting.floors.reliefDepth") },
  { key: "floorNormalStrength", label: "debug.floorNormalStrength", min: 0, max: 3, step: 0.1, anchor: searchAnchor("setting.floors.normalStrength") },
];

const BEVEL_SLIDERS: SliderConfig[] = [
  { key: "bevelFraction", label: "debug.bevelFraction", min: 0.05, max: 0.45, step: 0.01, anchor: searchAnchor("setting.walls.bevelFraction") },
  { key: "bevelAngleDeg", label: "debug.bevelAngleDegFromFloor", min: 15, max: 75, step: 1, anchor: searchAnchor("setting.walls.bevelAngle") },
];

// (non-relief walls only)
const DISPLACEMENT_SLIDER: SliderConfig = {
  key: "displacementScale",
  label: "debug.depthDisplacement",
  min: 0,
  max: 0.06,
  step: 0.005,
  anchor: searchAnchor("setting.walls.displacement"),
};

const MATERIAL_SLIDERS: SliderConfig[] = [
  { key: "roughness", label: "debug.roughness", min: 0.05, max: 1, step: 0.05, anchor: searchAnchor("setting.material.roughness") },
  { key: "metalness", label: "debug.metalness", min: 0, max: 1, step: 0.05, anchor: searchAnchor("setting.material.metalness") },
  { key: "normalStrength", label: "debug.normalMapStrength", min: 0, max: 3, step: 0.1, anchor: searchAnchor("setting.material.normalStrength") },
];

// the glow round bright things, and the rays from the sun's side of the screen (post passes, see glowPass.ts)
const GLOW_SLIDERS: SliderConfig[] = [
  { key: "glowStrength", label: "debug.glowStrength", min: 0, max: 3, step: 0.05, anchor: searchAnchor("setting.sky.glow") },
  { key: "glowThreshold", label: "debug.glowThreshold", min: 0, max: 3, step: 0.05, anchor: searchAnchor("setting.sky.glowThreshold") },
];
// the sun's shafts through the sky openings, and their dust
const SUN_BEAM_SLIDERS: SliderConfig[] = [
  { key: "sunBeamSwirl", label: "debug.sunBeamSwirl", min: 0, max: 1, step: 0.05, anchor: searchAnchor("setting.sky.beamSwirl") },
  { key: "sunBeamStrength", label: "debug.sunBeamStrength", min: 0, max: 3, step: 0.05, anchor: searchAnchor("setting.sky.beamStrength") },
  { key: "sunDustDensity", label: "debug.sunDustDensity", min: 0, max: 3, step: 0.05, anchor: searchAnchor("setting.sky.dustDensity") },
  { key: "sunDustSize", label: "debug.sunDustSize", min: 0.25, max: 3, step: 0.05, anchor: searchAnchor("setting.sky.dustSize") },
  { key: "sunDustOpacity", label: "debug.sunDustOpacity", min: 0, max: 2, step: 0.05, anchor: searchAnchor("setting.sky.dustOpacity") },
];

const PROBE_SLIDERS: SliderConfig[] = [
  { key: "probeReflectionStrength", label: "debug.probeReflectionStrength", min: 0, max: 1, step: 0.05, anchor: searchAnchor("setting.reflections.probeStrength") },
  { key: "probeReflectionDensity", label: "debug.probeReflectionDensity", min: 1, max: 3, step: 1, anchor: searchAnchor("setting.reflections.probeDensity") },
];
const CAMERA_SLIDERS: SliderConfig[] = [
  { key: "fov", label: "debug.fov", min: 40, max: 100, step: 1, anchor: searchAnchor("setting.camera.fov") },
  { key: "fisheye", label: "debug.fisheye", min: 0, max: LENS_MAX_STRENGTH, step: 0.05, anchor: searchAnchor("setting.camera.fisheye") },
  { key: "eyeHeight", label: "debug.eyeHeight", min: 0.1, max: 0.9, step: 0.01, anchor: searchAnchor("setting.camera.eyeHeight") },
  { key: "cameraPullback", label: "debug.cameraPullback", min: 0, max: 0.49, step: 0.01, anchor: searchAnchor("setting.camera.pullback") },
];
const SMOKE_OPTIONS: { id: SmokeStyle; label: Key }[] = [
  { id: "noise", label: "debug.noiseCloudsMadeInTheGame" },
  { id: "painted", label: "debug.paintedPuffs" },
  { id: "animated", label: "debug.paintedPlayedAsTheyLive" },
  { id: "paintedFew", label: "debug.paintedFewerThickerUpright" },
  { id: "paintedFewAnimated", label: "debug.paintedFewerThickerAll36FramesOnce" },
  { id: "squares", label: "debug.seeThroughSquaresUpright" },
  { id: "turnedSquares", label: "debug.seeThroughSquaresTurning" },
];

// times of day for the sky's light: strength, colour, where from, how high
const SKY_PRESETS: Record<string, Partial<ViewportSettings>> = {
  "Night (moon)": { skyDomeIntensity: 0.3, skyLightIntensity: 0.6, skyLightColor: "#8fa8ff", skyLightAzimuth: 200, skyLightElevation: 45 },
  "Dawn": { skyDomeIntensity: 0.5, skyLightIntensity: 1.0, skyLightColor: "#ffc08a", skyLightAzimuth: 95, skyLightElevation: 12 },
  "Noon": { skyDomeIntensity: 0.75, skyLightIntensity: 1.6, skyLightColor: "#fff4d6", skyLightAzimuth: 180, skyLightElevation: 75 },
  "Afternoon": { skyDomeIntensity: 0.65, skyLightIntensity: 1.3, skyLightColor: "#ffe6b0", skyLightAzimuth: 235, skyLightElevation: 40 },
  "Dusk": { skyDomeIntensity: 0.5, skyLightIntensity: 1.0, skyLightColor: "#ff8f5a", skyLightAzimuth: 265, skyLightElevation: 10 },
  "Off": { skyDomeIntensity: 0, skyLightIntensity: 0 },
};

const SKY_LABELS: Record<string, Key> = {"Night (moon)":"debug.sky.Nightmoon","Dawn":"debug.sky.Dawn","Noon":"debug.sky.Noon","Afternoon":"debug.sky.Afternoon","Dusk":"debug.sky.Dusk","Off":"debug.sky.Off"};
const SELECT = "bg-neutral-800 border border-neutral-700 text-[11px] px-1 py-0.5 rounded-sm";

// The map's render values (MapFile.render) as the pieces of the map settings' groups (see MapFields).
// (`merge`: changes of one gesture share it, and undo in one step)
// (`player`: the viewer's settings with the player's and the device's choices, for the notes on what they hold back)
export function useRenderControls(settings: ViewportSettings, onChange: (settings: ViewportSettings, merge?: string) => void, player: ViewportSettings = settings) {
  // (a new number each time a slider or colour field is taken hold of)
  const gesture = useRef(0);
  const grab = { onPointerDown: () => { gesture.current++; }, onFocus: () => { gesture.current++; } };

  function set<K extends keyof ViewportSettings>(key: K, value: ViewportSettings[K], drag = false) {
    onChange({ ...settings, [key]: value }, drag ? `${String(key)} ${gesture.current}` : undefined);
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
          aria-label={t(s.label)}
          min={s.min}
          max={s.max}
          step={s.step}
          value={settings[s.key] as number}
          {...grab}
          onChange={(e) => set(s.key, parseFloat(e.target.value) as ViewportSettings[typeof s.key], true)}
          className="w-full"
        />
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

  const beveled = settings.wallProfile === "convex" || settings.wallProfile === "concave";
  const relief = settings.wallProfile === "relief";

  const walls = (
    <>
      {select(
        t("debug.wallType"),
        <select
          {...searchAnchor("setting.walls.profile")}
          value={settings.wallProfile}
          onChange={(e) => set("wallProfile", e.target.value as WallProfileId)}
          className={SELECT}
        >
          {WALL_PROFILE_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {t(opt.label)}
            </option>
          ))}
        </select>,
      )}
      {relief &&
        select(
          t("debug.reliefShapePropsFollowTheWallType"),
          <select
            {...searchAnchor("setting.walls.reliefMode")}
            value={settings.reliefMode}
            onChange={(e) => set("reliefMode", e.target.value as ViewportSettings["reliefMode"])}
            className={SELECT}
          >
            <option value="steps">{t("debug.stepsDistinctLevelsMachineryPanels")}</option>
            <option value="smooth">{t("debug.smoothSlopesStoneHedgesTrees")}</option>
          </select>,
        )}
      {relief && RELIEF_SLIDERS.map(slider)}
      {beveled && BEVEL_SLIDERS.map(slider)}
      {!relief && slider(DISPLACEMENT_SLIDER)}
      {slider({ key: "wallHeight", label: "debug.wallHeight", min: 0.6, max: 2, step: 0.05, anchor: searchAnchor("setting.walls.height") })}
    </>
  );

  const floors = (
    <>
      {FLOOR_SLIDERS.map(slider)}
    </>
  );

  const material = (
    <>
      {MATERIAL_SLIDERS.map(slider)}
    </>
  );

  const lights = (
    <>
      {LIGHT_SLIDERS.map(slider)}
      <label className="flex items-center justify-between gap-2 text-[11px]">
        {t("debug.distanceFadesToFogColourSavedWith")}<input
          {...searchAnchor("setting.light.fogColor")}
          type="color"
          value={settings.fogColor}
          {...grab}
          onChange={(e) => set("fogColor", e.target.value, true)}
          className="w-8 h-6 bg-transparent border border-neutral-600"
        />
      </label>
      {select(t("debug.horizon"), (
        <select
          {...searchAnchor("setting.light.horizon")}
          value={settings.horizon ?? ""}
          onChange={(e) => set("horizon", (e.target.value || undefined) as ViewportSettings["horizon"])}
          className={SELECT}
        >
          <option value="">{t("debug.horizonAuto")}</option>
          <option value="fog">{t("debug.horizonFog")}</option>
          <option value="sky">{t("debug.horizonSky")}</option>
        </select>
      ))}
      {FOG_SLIDERS.map(slider)}
    </>
  );

  const headlamp = (
    <>
      {check("headlamp", t("debug.headlampOnLSavedWithTheMap"), searchAnchor("setting.gameplay.headlamp"))}
      {check("lightNeedsSource", t("debug.lightNeedsSource"), searchAnchor("setting.gameplay.lightNeedsSource"))}
      <label className="flex items-center justify-between gap-2 text-[11px]">
        {t("debug.headlampColour")}<input
          {...searchAnchor("setting.gameplay.headlampColor")}
          type="color"
          value={settings.headlampColor}
          {...grab}
          onChange={(e) => set("headlampColor", e.target.value, true)}
          className="w-8 h-6 bg-transparent border border-neutral-600"
        />
      </label>
      {slider({ key: "pointLightIntensity", label: "debug.headlamp", min: 0, max: 8, step: 0.1, anchor: searchAnchor("setting.light.headlamp") })}
    </>
  );

  // (a map without the switch has bloom when its glow slider is up)
  const bloomOn = settings.bloom ?? settings.glowStrength > 0;
  const bloom = (
    <>
      <label className="flex items-center gap-2 text-[11px] cursor-pointer">
        <input
          type="checkbox"
          {...searchAnchor("setting.light.bloom")}
          checked={bloomOn}
          onChange={(e) => onChange({ ...settings, bloom: e.target.checked, glowStrength: e.target.checked && !settings.glowStrength ? 0.6 : settings.glowStrength })}
        />
        {t("inspector.bloomOn")}
      </label>
      {bloomOn && !player.deviceBloom && <GraphicsOff />}
      {bloomOn && GLOW_SLIDERS.map(slider)}
    </>
  );

  const probe = (
    <>
      {check("probeReflections", t("debug.probeReflections"), searchAnchor("setting.reflections.probe"))}
      {settings.probeReflections && player.reflectionMode === "off" && <GraphicsOff />}
      {settings.probeReflections && PROBE_SLIDERS.map(slider)}
    </>
  );

  const camera = (
    <>
      {CAMERA_SLIDERS.map(slider)}
      {player.fov !== settings.fov && <div className="text-[10px] text-neutral-500">{t("inspector.ownFov", { v1: player.fov })}</div>}
    </>
  );

  const smoke = (
    <>
      {select(
        t("debug.smokePuffs"),
        <select {...searchAnchor("setting.smoke.style")} value={settings.smokeStyle} onChange={(e) => set("smokeStyle", e.target.value as SmokeStyle)} className={SELECT}>
          {SMOKE_OPTIONS.map((o) => <option key={o.id} value={o.id}>{t(o.label)}</option>)}
        </select>,
      )}
      {check("smokeWalls", t("debug.smokeBumpsIntoWallsFloorsCeilings"), searchAnchor("setting.smoke.walls"))}
      {check("smokeProps", t("debug.smokeBumpsIntoProps"), searchAnchor("setting.smoke.props"))}
      {check("smokeActors", t("debug.robotsPushSmokeAside"), searchAnchor("setting.smoke.actors"))}
    </>
  );

  const bakedLight = (
    <>
      {slider({ key: "lightBounce", label: "debug.lightBounce0UnlitRoomsStayDark", min: 0, max: 3, step: 0.05, anchor: searchAnchor("setting.light.bounce") })}
      {slider({ key: "skyDomeIntensity", label: "debug.skyDomeStrength0None", min: 0, max: 3, step: 0.05, anchor: searchAnchor("setting.sky.dome") })}
    </>
  );

  const sky = (
    <>
      {select(
        t("inspector.lightPreset"),
        <select
          {...searchAnchor("setting.sky.timeOfDay")}
          value=""
          onChange={(e) => {
            const p = SKY_PRESETS[e.target.value];
            if (p) onChange({ ...settings, ...p });
          }}
          className={SELECT}
        >
          <option value="">{t("debug.setFromAPreset")}</option>
          {Object.keys(SKY_PRESETS).map((name) => (
            <option key={name} value={name}>
              {t(SKY_LABELS[name])}
            </option>
          ))}
        </select>,
      )}
      {slider({ key: "skyLightIntensity", label: "debug.skyLightStrength0None", min: 0, max: 3, step: 0.05, anchor: searchAnchor("setting.sky.sunStrength") })}
      {slider({ key: "skyLightAzimuth", label: "debug.skyLightFromCompass0North", min: 0, max: 359, step: 1, anchor: searchAnchor("setting.sky.sunAzimuth") })}
      {slider({ key: "skyLightElevation", label: "debug.skyLightHeightDegrees", min: 5, max: 90, step: 1, anchor: searchAnchor("setting.sky.sunElevation") })}
      <label className="flex items-center justify-between gap-2 text-[11px]">
        {t("debug.skyLightColour")}<input
          {...searchAnchor("setting.sky.sunColor")}
          type="color"
          value={settings.skyLightColor}
          {...grab}
          onChange={(e) => set("skyLightColor", e.target.value, true)}
          className="w-8 h-6 bg-transparent border border-neutral-600"
        />
      </label>
      {check("sunBeams", t("debug.sunBeams"), searchAnchor("setting.sky.beams"))}
      {settings.sunBeams && !player.playerSunBeams && <GraphicsOff />}
      {settings.sunBeams && SUN_BEAM_SLIDERS.map(slider)}
      {slider({ key: "godRays", label: "debug.godRays", min: 0, max: 3, step: 0.05, anchor: searchAnchor("setting.sky.godRays") })}
    </>
  );

  const bob = (
    <>
      {check("bobEnabled", t("debug.idleHeadBobSavedWithTheMap"), searchAnchor("setting.gameplay.bob"))}
      {settings.bobEnabled && player.playerBob <= 0 && <GraphicsOff />}
    </>
  );

  return { walls, floors, material, lights, headlamp, bloom, bakedLight, sky, bob, probe, camera, smoke };
}

export function MapRenderFooter({ mapId, mapHasRender, onClearRender }: { mapId?: string; mapHasRender?: boolean; onClearRender?: () => void }) {
  const button = "text-[11px] border border-neutral-600 rounded-sm px-2 py-1 hover:bg-neutral-800 text-left";
  return (
    <>
      <div className="mt-1 border-t border-neutral-700 px-2 pt-2 text-[10px] text-neutral-400">
        {t("debug.valuesSavedWithTheMapJsonApplied", { v1: mapId ?? "map" })}
      </div>
      {mapHasRender && onClearRender && (
        <div className="flex gap-1 px-2 py-2">
          <button type="button" {...searchAnchor("setting.actions.clear")} onClick={onClearRender} className={button} title={t("debug.removeTheMapSRenderValues")}>{t("debug.clear")}</button>
        </div>
      )}
    </>
  );
}
