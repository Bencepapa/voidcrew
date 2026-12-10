import type { Key } from "../i18n";
import type { WorldId } from "../game/worlds";
import { DEBUG_TARGETS } from "./debugTargets";
import { PLAYER_SETTINGS_TARGETS } from "./playerSettingsTargets";
import { MAP_RENDER_TARGETS } from "./mapRenderTargets";
import { MAP_MANAGER_TARGETS } from "./mapManagerTargets";
import { ASSET_TREE_TARGETS } from "./assetTreeTargets";
import { ASSET_MANAGER_TARGETS, type PropSearchField } from "./assetManagerTargets";
import type { SearchAsset } from "./assetTargets";

import { EDITOR_UI_TARGETS } from "./editorUiTargets";
import { SHORTCUT_TARGETS } from "./shortcutTargets";

export type SearchTargetKind = "mapRender" | "assetTree" | "debug" | "playerSettings" | "shortcut" | "assetManager" | "editorUi" | "fileMenu" | "mapManager" | SearchAsset["kind"];

export interface SearchTarget {
  id: string;
  kind: SearchTargetKind;
  titleKey: Key;
  synonyms: readonly string[];
  keywords: readonly string[];
  detail?: string;
  world?: WorldId;
  oldIds?: readonly string[];
  asset?: SearchAsset;
  propField?: PropSearchField;
  assetSample?: "actor" | "decal";
  whenMounted?: boolean;
  // the switch to show when the control itself is hidden because that switch is off
  fallbackId?: string;
}

export const SEARCH_TARGETS: readonly SearchTarget[] = [
  {
    id: "setting.sky.timeOfDay", kind: "mapRender", titleKey: "inspector.lightPreset",
    synonyms: ["fény preset", "nap", "sun", "light preset", "sky preset", "égbolt"],
    keywords: ["hajnal", "dél", "alkonyat", "éjszaka", "dawn", "noon", "dusk", "night"],
  },
  {
    id: "setting.sky.sunAzimuth", kind: "mapRender", titleKey: "debug.skyLightFromCompass0North",
    synonyms: ["nap iránya", "azimut", "sun direction", "sun azimuth"],
    keywords: ["iránytű", "compass"], oldIds: ["skyLightAzimuth"],
  },
  {
    id: "setting.sky.sunElevation", kind: "mapRender", titleKey: "debug.skyLightHeightDegrees",
    synonyms: ["nap magassága", "napállás", "sun angle", "sun elevation"],
    keywords: ["szög", "horizon"], oldIds: ["skyLightElevation"],
  },
  {
    id: "setting.sky.sunColor", kind: "mapRender", titleKey: "debug.skyLightColour",
    synonyms: ["nap színe", "napfény szín", "sun color", "sun colour"],
    keywords: ["világítás", "lighting"], oldIds: ["skyLightColor"],
  },
  {
    id: "setting.sky.sunStrength", kind: "mapRender", titleKey: "debug.skyLightStrength0None",
    synonyms: ["nap erőssége", "napfényerő", "sun strength", "sun intensity", "sun brightness"],
    keywords: ["világítás", "lighting"], oldIds: ["skyLightIntensity"],
  },
  {
    id: "setting.sky.dome", kind: "mapRender", titleKey: "debug.skyDomeStrength0None",
    synonyms: ["égbolt ereje", "égkupola", "sky dome", "ambient sky light"],
    keywords: ["szórt fény", "ambient light"], oldIds: ["skyDomeIntensity"],
  },
  {
    id: "tool.roofAuto", kind: "assetTree", titleKey: "roofauto.group",
    synonyms: ["automata tető", "tetőzés", "auto roof", "roof tool", "roofing"],
    keywords: ["teljes tömb", "shift kattintás", "raised block", "shift click"],
    oldIds: ["roofauto"],
  },
  {
    id: "debug.lightProbes", kind: "debug", titleKey: "debug.showLightProbes",
    synonyms: ["fényprobe", "fényminták", "light probes", "show light probes"],
    keywords: ["sütött fény", "baked lighting", "debug"], oldIds: ["showLightProbes"],
  },
  ...MAP_RENDER_TARGETS,
  ...MAP_MANAGER_TARGETS,
  ...DEBUG_TARGETS,
  ...PLAYER_SETTINGS_TARGETS,
  ...ASSET_TREE_TARGETS,
  ...SHORTCUT_TARGETS,
  ...ASSET_MANAGER_TARGETS,
  ...EDITOR_UI_TARGETS,
];

export const findSearchTarget = (id: string) =>
  SEARCH_TARGETS.find(target => target.id === id || target.oldIds?.includes(id));
