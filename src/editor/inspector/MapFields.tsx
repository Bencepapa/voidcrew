import { useContext } from "react";
import { t, type Key } from "../../i18n";
import type { EditorBarProps } from "../EditorBar";
import { Advanced, OptionalNumber, CommitContext, Section, slider, BUTTON, idle } from "./parts";
import { worldOfMap } from "../../game/worlds";
import { parsePickupMode } from "../../game/pickupMode";
import { LoadingImageField } from "./LoadingImageField";
import type { Direction } from "../../game/types";

import { textureSetsOfKind } from "../../render/textureSets";
import { TexturePicker, textureOptions } from "../TexturePicker";
import { SkyFields } from "./SkyFields";
import { HorizonBandFields } from "./HorizonBandFields";
import { LookFields } from "./LookFields";
import { AcousticsFields } from "./AcousticsFields";
import { MapReflectionFields } from "./MapReflectionFields";
import { MapVolumeField } from "./MapVolumeField";
import { ReliefSeamFields } from "../ReliefSeamFields";

import { LightningFields, WeatherFields } from "../WeatherFields";
import { MapMusicFields } from "../MapMusicFields";
import { MapRenderFooter, useRenderControls } from "../../components/MapRenderSettings";
import { searchAnchor } from "../../search/searchAnchor";
import { TimeOfDayField } from "./TimeOfDayField";
import { WindowShotsFields } from "./WindowShotsFields";
import { MapPlayModeField } from "./MapPlayModeField";
import { CreatureSpawnFields } from "./CreatureSpawnFields";
import { DEFAULT_REAR_STRENGTH } from "../../audio/rear";
import { DEFAULT_REVERB_AMOUNT } from "../../audio/roomMix";
const TEXTURE_SLOTS: { slot: string; label: Key; kind: "wall" | "floor" | "ceiling" | "door"; anchor: ReturnType<typeof searchAnchor> }[] = [
  { slot: "wall", label: "editorBar.wall", kind: "wall", anchor: searchAnchor("setting.textures.wall") },
  { slot: "accent", label: "debug.accentTextureSomeWalls", kind: "wall", anchor: searchAnchor("setting.textures.accent") },
  { slot: "floor", label: "editorBar.floor", kind: "floor", anchor: searchAnchor("setting.textures.floor") },
  { slot: "ceiling", label: "editorBar.ceiling", kind: "ceiling", anchor: searchAnchor("setting.textures.ceiling") },
  { slot: "door", label: "editorBar.door", kind: "door", anchor: searchAnchor("setting.textures.door") },
  { slot: "doorFrame", label: "editorBar.doorFrame", kind: "door", anchor: searchAnchor("setting.textures.doorFrame") },
  { slot: "liftDoor", label: "editorBar.liftDoor", kind: "door", anchor: searchAnchor("setting.textures.liftDoor") },
];
export function MapFields(p: EditorBarProps) {
const commit=useContext(CommitContext);
const world = worldOfMap(p.mapId);
const render = useRenderControls(p.mapRenderSettings, p.onMapRender, p.renderSettings);
const audioLevel = (key: "rear" | "reverb", value: number | undefined) => {
  const audio = { ...p.mapLook.audio, [key]: value };
  if (value === undefined) delete audio[key];
  p.onMapLook({ audio: Object.keys(audio).length ? audio : undefined }, key);
};
const subheading = (label: string) => <strong className="text-neutral-200">{label}</strong>;

return <>
{world === "scifi" && (["vacuum", "airSupply"] as const).map(field => (
  <label key={field} className="flex items-center gap-1">
    <input type="checkbox" checked={!!p.mapLook[field]} onChange={event => p.onMapLook({ [field]: event.target.checked || undefined })} />
    {t(field === "vacuum" ? "air.mapVacuum" : "air.supply")}
  </label>
))}
{world === "scifi" && <WindowShotsFields value={p.mapLook.windowShots} onChange={(windowShots, field) => p.onMapLook({ windowShots }, field)} />}
<MapPlayModeField value={p.mapLook.playMode} onChange={(playMode) => p.onMapLook({ playMode })} />
<Section kind="map" section="transform">
<span className="text-neutral-400">{t("editorBar.x", { v1: p.mapSize.width, v2: p.mapSize.height })}</span>
<div className="flex flex-wrap gap-1">{(["N", "S", "W", "E"] as Direction[]).map((edge) => (
              <span key={edge} className="flex items-center gap-0.5">
                <button type="button" className={`${BUTTON} ${idle}`} onClick={() => p.onResize(edge, true)} title={t("editorBar.growEdge", { edge })}>
                  +{edge}
                </button>
                <button type="button" className={`${BUTTON} ${idle}`} onClick={() => p.onResize(edge, false)} title={t("editorBar.cutEdge", { edge })}>
                  −{edge}
                </button>
              </span>
            ))}</div>
</Section>
<Section kind="map" section="look">
<LoadingImageField value={p.mapLook.loadingImage} world={world} label="link.mapLoadingImage" hint="link.mapLoadingImageHint" onChange={(loadingImage) => p.onMapLook({ loadingImage })} />
<label className="flex items-center gap-1" title={t("editorBar.theHueTheDeckSTrimIs")}>
              <input
                type="checkbox"
                checked={!!p.mapLook.accent}
                onChange={(e) => p.onMapLook({ accent: e.target.checked ? { hue: 0 } : undefined })}
              />
              {t("editorBar.accent")}</label>
{p.mapLook.accent &&
              slider(t("editorBar.hue"), p.mapLook.accent.hue, 0, 359, 1, (v) => p.onMapLook({ accent: { ...p.mapLook.accent!, hue: v } }))}
{p.mapLook.accent &&
              slider("+-", p.mapLook.accent.range ?? 30, 5, 90, 1, (v) =>
                p.onMapLook({ accent: { ...p.mapLook.accent!, range: v === 30 ? undefined : v } }),
              )}
{TEXTURE_SLOTS.map(({ slot, label, kind, anchor }) => (
<div key={slot} {...anchor}>
<TexturePicker label={t(label)} title={t("editorBar.defaultTexture", {surface:t(label).toLowerCase()})} value={typeof p.mapLook.textures?.[slot] === "string" ? p.mapLook.textures[slot] as string : ""} options={textureOptions(textureSetsOfKind(kind), [{value:"",label:t(slot === "accent" ? "debug.noneViewerDefault" : "editorBar.defaultLower")}])} onChange={v => {
 const textures = {...p.mapLook.textures,[slot]:v || undefined};
 for (const k of Object.keys(textures)) if (!textures[k]) delete textures[k];
 p.onMapLook({textures:Object.keys(textures).length ? textures : undefined});
}}/>
</div>
))}
{p.mapLook.textures?.accent && <div {...searchAnchor("setting.textures.accentRatio")}>
{slider(t("debug.accentShareOfWalls"), p.renderSettings.accentRatio, 0, 1, 0.05, (accentRatio) => p.onMapRender({ ...p.mapRenderSettings, accentRatio }, "accentRatio"), 0.35)}
</div>}
<div {...searchAnchor("setting.textures.sky")}><SkyFields value={p.mapLook.textures} onChange={(textures) => p.onMapLook({textures}, "sky")} /></div>
<HorizonBandFields world={world} value={p.mapLook.horizonBand} onChange={(horizonBand, merge) => p.onMapLook({ horizonBand }, merge)} />
<Advanced>
{subheading(t("inspector.walls"))}
<div {...searchAnchor("setting.walls.reliefDepth")} tabIndex={-1}><OptionalNumber label={t("editorBar.relief")} title={t("editorBar.howDeepTheWallsReliefIsRebuilds")} value={p.mapLook.reliefDepth} min={0.01} max={0.12} step={0.01} defaultValue={0.04} onChange={v=>p.onMapLook({reliefDepth:v})}/></div>
{render.walls}
<div {...searchAnchor("setting.walls.reliefSeam")} tabIndex={-1}><ReliefSeamFields value={p.mapLook} inherit onChange={patch => p.onMapLook(patch, "reliefSeam")} /></div>
{subheading(t("inspector.floors"))}
{render.floors}
{subheading(t("inspector.material"))}
{render.material}
</Advanced>
</Section>
<Section kind="map" section="grade">
<LookFields value={p.mapLook.look} onChange={(look, merge) => p.onMapLook({ look }, merge)} viewOff={p.renderSettings.postLookOff} onViewOff={(postLookOff) => p.onRenderSettings({ ...p.renderSettings, postLookOff })} />
</Section>
<Section kind="map" section="lights">
{render.lights}
{subheading(t("inspector.headlamp"))}
{render.headlamp}
{subheading(t("inspector.bloom"))}
{render.bloom}
<Advanced>
<div {...searchAnchor("setting.light.gridDensity")} tabIndex={-1}><OptionalNumber label={t("editorBar.bakedLight")} title={t("editorBar.fewSofterLightSpillsToTheCells")} value={p.mapLook.lightGridDensity} min={2} max={32} step={1} defaultValue={3} onChange={v=>p.onMapLook({lightGridDensity:v})}/></div>
<div {...searchAnchor("setting.light.gridAmbient")} tabIndex={-1}><OptionalNumber label={t("editorBar.ambient")} title={t("editorBar.theAmbientPartOfTheBakedLight")} value={p.mapLook.lightGridAmbient} min={2} max={4} step={1} defaultValue={3} onChange={v=>p.onMapLook({lightGridAmbient:v})}/></div>
{render.bakedLight}
</Advanced>
</Section>
<Section kind="map" section="skyLight">
<div {...searchAnchor("setting.map.timeOfDay")} tabIndex={-1}><TimeOfDayField value={p.mapLook.timeOfDay} lighting={p.renderSettings} onChange={(timeOfDay) => p.onMapLook({ timeOfDay })} /></div>
{render.sky}
</Section>
<Section kind="map" section="weather">
<WeatherFields onCommit={commit} value={p.mapLook.weather} onChange={weather=>p.onMapLook({weather})}/>
<LightningFields mapId={p.mapId} value={p.mapLook.lightning} onChange={lightning=>p.onMapLook({lightning})}/>
</Section>
<Section kind="map" section="reflections">
<MapReflectionFields mapLook={p.mapLook} defaultRoomReflections={p.defaultRoomReflections} onMapLook={p.onMapLook} settings={p.renderSettings} captureHeight={p.roomCaptureHeight} />
{render.probe}
</Section>
<Section kind="map" section="camera">
{render.camera}
{render.bob}
</Section>
<Section kind="map" section="smoke">
{render.smoke}
</Section>
<Section kind="map" section="creatures">
<CreatureSpawnFields key={p.mapId} rows={p.mapLook.creatures} world={world} onChange={creatures => p.onMapLook({ creatures })}/>
</Section>
<Section kind="map" section="acoustics" openWhen={p.acoustics.pickCount > 0}>
<MapVolumeField bus="effectsVolume" mapLook={p.mapLook} onMapLook={p.onMapLook} />
<div {...searchAnchor("setting.audio.rear")} tabIndex={-1}><OptionalNumber label={t("inspector.audioRear")} title={t("inspector.audioRearHint")} value={p.mapLook.audio?.rear} min={0} max={1} step={0.05} defaultValue={DEFAULT_REAR_STRENGTH} onChange={v=>audioLevel("rear",v)}/></div>
<div {...searchAnchor("setting.audio.reverb")} tabIndex={-1}><OptionalNumber label={t("inspector.audioReverb")} title={t("inspector.audioReverbHint")} value={p.mapLook.audio?.reverb} min={0} max={1} step={0.05} defaultValue={DEFAULT_REVERB_AMOUNT} onChange={v=>audioLevel("reverb",v)}/></div>
<AcousticsFields panel={p.acoustics}/>
</Section>
<Section kind="map" section="music">
<MapVolumeField bus="musicVolume" mapLook={p.mapLook} onMapLook={p.onMapLook} />
<MapMusicFields value={p.mapLook.music} mapVolume={p.mapLook.audio?.musicVolume} world={world} onChange={music => p.onMapLook({ music })} />
</Section>
<Section kind="map" section="gameplay">
<label className="flex items-center gap-1" title={t("pickup.mapHint")}>
  {t("pickup.mode")}
  <select {...searchAnchor("setting.map.pickup")} className="bg-neutral-800 border border-neutral-700 text-[11px] px-1 py-0.5 rounded-sm" value={p.mapLook.pickup ?? ""} onChange={(e) => p.onMapLook({ pickup: parsePickupMode(e.target.value) })}>
    <option value="">{t("pickup.mapDefault")}</option>
    <option value="auto">{t("pickup.auto")}</option>
    <option value="click">{t("pickup.click")}</option>
  </select></label>
<label className="flex items-center gap-1" title={t("mapDialog.showTitleHint")}>
  <input type="checkbox" {...searchAnchor("setting.map.showTitle")} checked={p.mapLook.showTitle ?? false} onChange={(e) => p.onMapLook({ showTitle: e.target.checked })} />
  {t("mapDialog.showTitle")}</label>
</Section>
<MapRenderFooter mapId={p.mapId} mapHasRender={p.mapHasRender} onClearRender={p.onClearRender}/>
</>;
}
