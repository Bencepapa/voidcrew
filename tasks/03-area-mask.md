# 03 area-mask: copy and paste an area that is not a rectangle

See EDITOR_UI_PLAN.md 17.1-17.3: holes of the mask and the space between islands are neither copied nor overwritten.

## Scope
- src/editor/areaClipboard.ts
- src/editor/areaMask.test.ts
- tasks/reports/03-area-mask/REPORT.md

## What
- `collectArea(file, area, options)` accepts, besides the `Rect` it takes now, a list of cells (`Vec2[]`); the clip is the cells' bounding box with an optional `mask` (relative cells, e.g. runs or "x,y"). A full rectangle produces no mask, so today's clips are unchanged.
- Only masked cells' layout, layers, entities, restricted cells and sound zones are collected.
- rotateClip, flipClip, orientClip carry the mask. pasteArea writes and clears only masked cells. A window crossing the mask's edge is left out whole.
- parseClip / saveClip keep the mask and reject a malformed one. Old stored clips (no mask) still load.
- Export `clipHasCell(clip, x, y): boolean` for the preview.

## Acceptance
- src/editor/areaClipboard.test.ts passes unchanged. The new test covers L shape, hole, two islands, turn and mirror of a mask, storage round trip, and that the target's content under holes survives a paste.

## Proof
    npx tsx src/editor/areaClipboard.test.ts
    npx tsx src/editor/areaMask.test.ts
    npm run check
