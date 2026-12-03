# 04 selection-ui: multi-selection on the zoomed minimap (depends on 01, 02, 03)

See EDITOR_UI_PLAN.md 17.1. Minimap only: FPS and top-down box selection, group move and additive entity paste are later steps.

## Scope
- src/App.tsx
- src/components/Minimap.tsx
- src/editor/useAreaClipboard.ts
- src/editor/useMultiSelection.ts
- src/editor/SelectionModeBar.tsx
- src/i18n/en/area.ts
- src/i18n/hu/area.ts
- src/releaseNotes.ts
- concept/verification-checklist.md
- tasks/reports/04-selection-ui/REPORT.md

## What
- An Entities / Area switch in the zoomed minimap's header.
- Area mode: drag selects a rectangle as now; Ctrl+click adds or removes one cell; Ctrl+drag adds a rectangle. The selection is a CellSet (src/editor/cellSet.ts) and is drawn cell by cell. Dig, fill, height, paint, clear and the area copy (Ctrl+C / Ctrl+V) act on exactly those cells (mask support from task 03; the paste preview skips holes).
- Entities mode: drag selects the entities in the rectangle's cells, Ctrl+click on a cell adds or removes its entities, hidden / locked layers are skipped, Delete removes the group as one undo step. Use src/editor/entitySelection.ts; keep the selection by stable ids across edits only if this needs no map write on mere selecting, otherwise keep refs and clear the selection when the map changes.
- Shift+click for sound zones, plain tools and the single-thing selection keep working.
- Keep new logic in useMultiSelection.ts / SelectionModeBar.tsx; App.tsx is large, add as little as possible there.
- en and hu strings. One release note line (follow the file's existing style). One checklist item in Hungarian.

## Acceptance
- `npm run check` and `npm run build` pass. The report says what was verified and what was not (no browser session is required of the worker).

## Proof
    npm run check
    npm run build
