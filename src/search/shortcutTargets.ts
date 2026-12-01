import { shortcutGroups, shortcutRowId } from "../editor/shortcutRows";
import type { SearchTarget } from "./targets";

export const SHORTCUT_TARGETS: readonly SearchTarget[] = shortcutGroups.flatMap(group =>
  group.rows.map(([keys, titleKey]) => ({
    id: shortcutRowId(titleKey),
    kind: "shortcut",
    titleKey,
    synonyms: [...new Set([keys, ...keys.split(" / ")])],
    keywords: [],
    detail: keys,
  })),
);
