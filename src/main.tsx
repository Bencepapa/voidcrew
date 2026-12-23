import { isTextEntry } from "./keyboardFocus";
import { isSearchShortcut, routeSearchKey } from "./search/searchKeyboard";
import { Profiler, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { START_MAP } from "./game/map";
import { WORLDS } from "./game/worlds";
import { resolveStartupMap, updateMapUrl } from "./editor/mapUrl";
import { t } from "./i18n";
import { initAndroidBack } from "./androidBack";
import { ActorEditor } from "./editor/ActorEditor";
import { installBundledDefinitions } from "./editor/bundledDefinitions";
import { initLightSourceSettings } from "./editor/lightSourceSettings";
import { initSharedServiceWorker } from "./editor/sharedServiceWorker";
import { editorPerformanceEnabled, recordEditorReactRender } from "./editor/editPerformance";
import { registerBundledMap } from "./editor/mapStore";
import { addons, loadGameModes } from "./addons/registry";
import { resolveMapPlayMode } from "./game/mapPlayMode";
import "./index.css";

installBundledDefinitions();
initLightSourceSettings();
// keeps the shared store's immutable files in the browser (only with the store configured; see sharedServiceWorker.ts)
initSharedServiceWorker();
initAndroidBack();

document.documentElement.classList.toggle("theme-fantasy", START_MAP.world === "fantasy");
document.title = WORLDS[START_MAP.world].name;

// Keys typed into a text field are the field's alone: the game's and the
// editor's key handlers (steps on WASD, R to turn a prop, Delete...) are all
// on the window, and this one - added before any of them - stops the event
// there. The field still gets its character: that's the key's own doing,
// not a handler's. Sliders, checkboxes and dropdowns don't count as typing.
for (const type of ["keydown", "keyup", "keypress"] as const) {
  window.addEventListener(type, (e) => {
    if (!(e.target instanceof HTMLElement) || !isTextEntry(e.target)) return;
    if (type === "keydown" && routeSearchKey(e)) {
      e.stopImmediatePropagation();
      return;
    }
    if (type === "keydown" && e.target.closest("[data-editor-search-scope]")) {
      if (isSearchShortcut(e)) return;
      if (e.key === "Escape") return; // the map dialog handles Escape
      if (e.key === "Enter" && e.target instanceof HTMLInputElement && e.target.form) {
        e.preventDefault();
        e.stopImmediatePropagation();
        e.target.form.requestSubmit();
        return;
      }
    }
    if (type === "keydown" && (e.key === "Escape" || (e.key === "Enter" && e.target instanceof HTMLInputElement))) {
      e.preventDefault();
      e.target.blur();
    }
    e.stopImmediatePropagation();
  }, true);
}

const root = createRoot(document.getElementById("root")!);
const query = new URLSearchParams(location.search);

function renderApp(app: React.ReactElement) {
  root.render(
    <StrictMode>
      {editorPerformanceEnabled ? <Profiler id="Editor" onRender={recordEditorReactRender}>{app}</Profiler> : app}
    </StrictMode>,
  );
}

async function start() {
  for (const { world, trialMap } of addons) {
    registerBundledMap(trialMap.id, world, (await trialMap.load()).default);
  }

  if (query.get("editor") === "actors") {
    renderApp(<ActorEditor />);
    return;
  }

  const addon = addons.find(({ id }) => id === query.get("mode"));
  if (addon) {
    query.set("world", addon.world);
    if (!query.has("map")) query.set("map", addon.trialMap.id);
    history.replaceState(history.state, "", `?${query}${location.hash}`);
  }

  const id = query.get("map");
  if (id !== null) root.render(<p role="status" className="p-4">{t("app.mapLinkLoading")}</p>);
  let error: "app.mapLinkMissing" | "app.mapLinkFailed" = "app.mapLinkMissing";
  try {
    const [map, gameModes] = await Promise.all([resolveStartupMap(query), loadGameModes()]);
    if (map) {
      if (id !== null && map.id !== id) updateMapUrl(map);
      const initialMode = resolveMapPlayMode(gameModes, map.playMode, addon?.id);
      renderApp(<App initialMap={map} initialEditMode={!!initialMode && query.get("edit") === "1"} gameModes={gameModes} modeOverride={addon?.id} />);
      return;
    }
  } catch {
    error = "app.mapLinkFailed";
  }

  const home = new URL(location.href);
  home.searchParams.delete("map");
  root.render(
    <main className="space-y-3 p-4">
      <p role="alert">{t(error, { id: id ?? "" })}</p>
      <a className="underline" href={home.href}>{t("app.mapLinkHome")}</a>
    </main>,
  );
}

void start();
