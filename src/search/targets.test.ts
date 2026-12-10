import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ShortcutHelp } from "../editor/ShortcutHelp";
import { shortcutRowId } from "../editor/shortcutRows";
import { dictionaryText } from "../i18n";
import { ASSET_SEARCH_KINDS, assetTarget } from "./assetTargets";
import { registerEditorSearchOpeners } from "./editorSearchOpeners";
import { hasOpener, navigate } from "./openers";
import { searchAnchor } from "./searchAnchor";
import { findSearchTarget, SEARCH_TARGETS } from "./targets";

async function main() {
  const src = new URL("../", import.meta.url);
  const anchored = new Set<string>();
  for (const path of readdirSync(src, { recursive: true, encoding: "utf8" })) {
    if (!path.endsWith(".tsx")) continue;
    const source = readFileSync(new URL(path.replaceAll("\\", "/"), src), "utf8");
    for (const match of source.matchAll(/\bsearchAnchor\(["']([^"']+)["']\)/g)) anchored.add(match[1]);
  }
  const markup = renderToStaticMarkup(createElement(ShortcutHelp, { open: true, onClose: () => {} }));
  for (const match of markup.matchAll(/data-search-target="([^"]+)"/g)) anchored.add(match[1]);
  let openedShortcut: string | undefined;
  const unregister = registerEditorSearchOpeners({
    openMapRender: () => {},
    openAssetTree: () => {},
    openDebug: () => {},
    openPlayerSettings: () => {},
    openShortcutHelp: id => { openedShortcut = id; },
    openAssetManager: () => {},
    openAsset: () => {},
    openEditorUi: () => {},
    openFileMenu: () => {},
    openMapManager: () => {},
  });
  const ids = new Set<string>();
  for (const target of SEARCH_TARGETS) {
    assert.match(target.id, /^[\w]+(?:\.[\w]+)+$/);
    assert.ok(hasOpener(target.kind), `Missing opener for ${target.id}`);
    for (const lang of ["en", "hu"] as const) {
      assert.ok(dictionaryText(target.titleKey, lang), `Missing ${lang} ${target.titleKey} for ${target.id}`);
    }
    assert.ok(anchored.has(target.id), `Missing searchAnchor for ${target.id}`);
    for (const id of [target.id, ...(target.oldIds ?? [])]) {
      assert.ok(!ids.has(id), `Duplicate target ID or alias ${id}`);
      ids.add(id);
      assert.equal(findSearchTarget(id), target);
    }
  }
  for (const kind of ASSET_SEARCH_KINDS) {
    const target = assetTarget({ kind, id: "catalog-item_1", name: "Fixture", category: "test" });
    assert.ok(hasOpener(target.kind), `Missing opener for ${target.kind}`);
    for (const lang of ["en", "hu"] as const) assert.ok(dictionaryText(target.titleKey, lang), `Missing ${lang} ${target.titleKey}`);
  }
  for (const id of anchored) {
    if (id.startsWith("playerSettings.")) assert.equal(findSearchTarget(id)?.id, id, `Unregistered Settings control ${id}`);
  }
  assert.deepEqual(searchAnchor("tool.roofAuto"), { "data-search-target": "tool.roofAuto" });
  await assert.doesNotReject(async () => assert.equal(await navigate("missing"), false));
  const rotate = shortcutRowId("editorShell.scTurn");
  const calls: string[] = [];
  const row = {
    parentElement: null,
    getClientRects: () => [{}],
    hasAttribute: () => false,
    matches: () => false,
    closest: () => null,
    scrollIntoView: () => calls.push("scroll"),
    focus: () => calls.push("focus"),
    animate: () => { calls.push("highlight"); },
  };
  Object.assign(globalThis, {
    document: {
      querySelector(selector: string) {
        assert.equal(openedShortcut, rotate);
        assert.equal(selector, `[data-search-target="${rotate}"]`);
        return anchored.has(rotate) ? row : null;
      },
    },
    CSS: { escape: (id: string) => id },
    requestAnimationFrame: (callback: () => void) => callback(),
    matchMedia: () => ({ matches: false }),
  });
  assert.equal(await navigate(rotate), true);
  assert.deepEqual(calls, ["scroll", "focus", "highlight"]);
  unregister();
  assert.ok(SEARCH_TARGETS.every(target => !hasOpener(target.kind)));
}

void main();
