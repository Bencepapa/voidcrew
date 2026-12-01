import assert from "node:assert/strict";
import { t } from "../i18n";
import { shortcutRowId } from "../editor/shortcutRows";
import { buildSearchIndex } from "./searchIndex";
import { SEARCH_TARGETS } from "./targets";

const rotate = shortcutRowId("editorShell.scTurn");
for (const language of ["en", "hu"] as const) {
  const index = buildSearchIndex(
    SEARCH_TARGETS,
    target => t(target.titleKey, undefined, language),
    target => target.kind === "shortcut" ? t(target.titleKey, undefined, language === "en" ? "hu" : "en") : "",
  );
  for (const query of ["45", "Shift+R", "Shift + R", "forgat", "Turn 90"]) {
    assert.ok(index.query(query).some(target => target.id === rotate), query);
  }
  assert.equal(index.query("?")[0]?.id, shortcutRowId("editorShell.scHelp"));
}
