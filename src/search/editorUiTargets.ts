import type { Key } from "../i18n";
import type { SearchTarget } from "./targets";

// controls of the editor's shell: the File menu and the minimap
const u = (id: string, titleKey: Key, synonyms: readonly string[], world?: SearchTarget["world"]): SearchTarget =>
  ({ id, kind: "editorUi", titleKey, synonyms, keywords: ["minimap", "térkép"], world });

export const EDITOR_UI_TARGETS: readonly SearchTarget[] = [
  { ...u("setting.editor.gameSettings", "fantasyUi.settings", ["beállítások", "fogaskerék", "settings", "gear", "options"], "fantasy"), keywords: [] },
  u("tool.minimap.enlarge", "minimap.enlargeTheMinimap", ["nagy térkép", "big minimap", "enlarge map"]),
  u("tool.minimap.floor", "minimap.floor", ["padló szerkesztése térképen", "minimap floor"]),
  u("tool.minimap.ceiling", "minimap.ceiling", ["plafon szerkesztése térképen", "minimap ceiling"]),
  u("tool.minimap.sight", "minimap.sight", ["látható cellák", "látómező", "visible cells", "line of sight"]),
  u("tool.minimap.zones", "minimap.zones", ["hangzónák", "sound zones"]),
  u("tool.minimap.textures", "minimap.textures", ["textúrák a térképen", "minimap textures"]),
];
