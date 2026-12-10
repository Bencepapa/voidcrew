import { useEffect, useRef, useState } from "react";
import type { WorldId } from "../game/worlds";
import { openAssetManager, type Sample } from "../editor/AssetManager";
import { getSharedImages } from "../render/sharedImages";
import type { AssetSearchKind, SearchAsset } from "./assetTargets";
import { registerEditorSearchOpeners } from "./editorSearchOpeners";
import { readSearchHistory, saveSearchHistory, type SearchHistoryEntry } from "./history";
import { SearchDialog } from "./SearchDialog";
import { isSearchShortcut } from "./searchKeyboard";

export interface AssetSearchRequest { id: string; tree?: SearchAsset["tree"] }

const managerCategory: Record<AssetSearchKind, Sample> = {
  assetProp: "prop", assetTexture: "material", assetSound: "sound", assetActor: "actor", assetItem: "item",
};

const storage = () => window.localStorage;

export function useEditorSearch(
  enabled: boolean,
  world: WorldId,
  openers: {
    openMapRender: () => void; openDebug: (id: string) => void; openShortcutHelp: () => void; revealAssetTree: (id: string) => void;
    openEditorUi: (id: string) => void; openFileMenu: () => void; openMapManager: (id: string) => void; openPlayerSettings: (id: string) => void;
  },
) {
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState(() => readSearchHistory(storage));
  const panels = useRef(openers);
  panels.current = openers;
  const [assetRequest, setAssetRequest] = useState<AssetSearchRequest | null>(null);

  useEffect(() => {
    if (!enabled) {
      setOpen(false);
      setAssetRequest(null);
      return;
    }
    return registerEditorSearchOpeners({
      openMapRender: () => { setAssetRequest(null); panels.current.openMapRender(); },
      openDebug: (id) => { setAssetRequest(null); panels.current.openDebug(id); },
      openPlayerSettings: id => { setAssetRequest(null); panels.current.openPlayerSettings(id); },
      openShortcutHelp: () => { setAssetRequest(null); panels.current.openShortcutHelp(); },
      openEditorUi: id => { setAssetRequest(null); panels.current.openEditorUi(id); },
      openFileMenu: () => panels.current.openFileMenu(),
      openMapManager: (id, target) => { if (!target.whenMounted) panels.current.openMapManager(id); },
      openAssetManager: (id, target) => {
        setAssetRequest(null);
        const request = { targetId: id, propField: target.propField };
        if (target.propField) openAssetManager("prop", "", request);
        else if (target.assetSample === "actor") openAssetManager("actor", "", request);
        else if (target.assetSample === "decal") openAssetManager("prop", firstDecalId(world), request);
        else openAssetManager();
      },
      openAsset: (id, { asset }) => {
        if (!asset) return;
        if (asset.tree && (!asset.world || asset.world === world || asset.tree.group === "fence")) {
          panels.current.revealAssetTree(id);
          setAssetRequest({ id, tree: asset.tree });
        } else {
          setAssetRequest(null);
          openAssetManager(managerCategory[asset.kind], asset.id, { targetId: id });
        }
      },
      openAssetTree: id => {
        panels.current.revealAssetTree(id);
        setAssetRequest({ id });
      },
    });
  }, [enabled, world]);

  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || !isSearchShortcut(e)) return;
      if (open || hasVisibleModal(true)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) setOpen(true);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [enabled, open]);

  function updateHistory(next: SearchHistoryEntry[]) {
    setHistory(next);
    saveSearchHistory(storage, next);
  }

  return {
    open: (trigger: HTMLButtonElement) => {
      if (!hasVisibleModal()) {
        trigger.focus();
        setOpen(true);
      }
    },
    dialog: enabled && open ? (
      <SearchDialog world={world} history={history} onHistoryChange={updateHistory} onClose={() => setOpen(false)} />
    ) : null,
    assetRequest,
    closeAssetTree: () => setAssetRequest(null),
  };
}

// a decal the Asset Manager can show its map controls on
function firstDecalId(world: string) {
  const decals = getSharedImages().filter(image => image.type === "decal");
  const found = decals.find(image => image.world === world) ?? decals[0];
  return found ? "decal:" + found.id : "";
}

function hasVisibleModal(allowSearchScope = false) {
  return Array.from(document.querySelectorAll('[aria-modal="true"], dialog[open]')).some(element =>
    (!allowSearchScope || !element.hasAttribute("data-editor-search-scope")) &&
    element.getClientRects().length > 0 && getComputedStyle(element).visibility === "visible",
  );
}
