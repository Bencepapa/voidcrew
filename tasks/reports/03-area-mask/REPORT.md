# 03 area-mask: report

## Files changed
- `src/editor/areaClipboard.ts`
  - `AreaClip.mask?: CellRun[]`: the clip's own cells, relative to the corner, stored as runs `[y, x0, x1]` (same format as sound zones). Left out when the cells fill the box, so rectangle clips are unchanged.
  - `collectArea(file, area: Rect | Vec2[], options)`: a cell list becomes its bounding box plus a mask. Cells outside the map are dropped, and no cells inside the map gives `null`. Only masked cells' layout, layers, entities, restricted cells and sound zones are collected. Unmasked cells are stored as `W` / `null` and are never pasted. Windows, ladders and patrol routes that cross the mask's edge are left out the same way as at the box edge.
  - `clipHasCell(clip, x, y)` is exported. It caches the mask as a set per clip (WeakMap), so the preview can call it per cell.
  - `rotateClip`, `flipClip` and `orientClip` (through `transformClip`) carry the mask.
  - `pasteArea` writes, clears and counts (`cells`, `clipped`, `kept`) only masked cells, so holes and the gaps between islands are untouched. A window with a panel off the mask is left out whole.
  - `parseClip` checks the mask (a non-empty array of integer runs inside the box, with x0 <= x1), returns `null` for a malformed one, and tidies valid runs. Things stored outside the mask are dropped. Old clips with no mask still load.
- `src/editor/areaMask.test.ts` (new) covers the L shape, a ring with a hole (the target's content under the hole survives a paste), two islands (including counting off the map edge), a window across the mask edge (when copying and when pasting), turn and mirror of a mask (including a non-square box, four turns, double flip), the storage round trip, malformed masks, and loading an old clip.

## Tests run
- `npx tsx src/editor/areaClipboard.test.ts`: passed, file unchanged
- `npx tsx src/editor/areaMask.test.ts`: passed
- `npm run check`: passed (typecheck + 170/170 test files, 0 failed, exit 0)

## Open issues
- The editor UI (Ctrl+click cell selection, mask preview using `clipHasCell`) is not part of this task.
- The test file has its own compact version of the import.meta loader hook instead of sharing the one in `areaClipboard.test.ts`. That file is out of scope, and copying the hook would trip the duplicate-block gate.
