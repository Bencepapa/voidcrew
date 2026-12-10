import { ASSET_SEARCH_KINDS } from "./assetTargets";
import { registerOpener, type OpenForTarget } from "./openers";

export function registerEditorSearchOpeners(openers: {
  openMapRender: OpenForTarget; openAssetTree: OpenForTarget; openDebug: OpenForTarget; openShortcutHelp: OpenForTarget;
  openAssetManager: OpenForTarget; openAsset: OpenForTarget; openEditorUi: OpenForTarget; openPlayerSettings: OpenForTarget;
  openFileMenu: OpenForTarget; openMapManager: OpenForTarget;
}) {
  const unregister = [
    registerOpener("mapRender", openers.openMapRender),
    registerOpener("assetTree", openers.openAssetTree),
    registerOpener("debug", openers.openDebug),
    registerOpener("playerSettings", openers.openPlayerSettings),
    registerOpener("shortcut", openers.openShortcutHelp),
    registerOpener("editorUi", openers.openEditorUi),
    registerOpener("assetManager", openers.openAssetManager),
    registerOpener("fileMenu", openers.openFileMenu),
    registerOpener("mapManager", openers.openMapManager),
    ...ASSET_SEARCH_KINDS.map(kind => registerOpener(kind, openers.openAsset)),
  ];
  return () => unregister.forEach(remove => remove());
}
