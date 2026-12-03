# 04 selection-ui

## Files changed

- `src/editor/useMultiSelection.ts` manages minimap Area and Entities selections. It stores Area as a `CellSet`, filters Entities by hidden and locked layers, and deletes the group in one edit using the existing operable-target repairs. Entity references expire when the source map file changes. Selecting makes no map edit.
- `src/editor/SelectionModeBar.tsx` adds the localized mode switch and selected-entity count.
- `src/components/Minimap.tsx` handles drag previews, modifier gestures, cell highlights and masked paste previews. Plain clicks and Shift-clicks keep their existing routes.
- `src/App.tsx` connects the selection to area edits, the clipboard, group deletion and the map problem navigator.
- `src/editor/useAreaClipboard.ts` copies the selected cells and supplies the oriented clip mask for preview.
- `src/i18n/en/area.ts` and `src/i18n/hu/area.ts` add the English and Hungarian strings.
- `src/releaseNotes.ts` adds one Hungarian release item to version 14.
- `concept/verification-checklist.md` adds an unchecked Hungarian browser scenario.
- `tasks/reports/04-selection-ui/REPORT.md` records the handoff.

## Verification

- `npm.cmd run check` passed. TypeScript completed and all 172 assertion files passed.
- `git diff --check` passed. The repository's duplicate-block detector found no repeated blocks in the working changes, including the two new source files.
- The default `npm.cmd run build` failed at Vite config loading because the sandbox denies writing the shared dependency directory's `.vite-temp` folder. Vite's runner config loader avoids that write.
- `npm.cmd run build -- --configLoader runner` passed. Vite reported non-fatal import and chunk-size warnings.

## Open verification and scope notes

- Browser interactions were reviewed in code. The manual checklist is pending.
- The operable and acoustic block controls use the selection when it forms a filled rectangle. Sparse selections work with the area edit and clipboard actions.
- Masked paste previews apply on the minimap. The 3D viewport still shows its bounding outline.
- No commit was made. Token usage was unavailable.
