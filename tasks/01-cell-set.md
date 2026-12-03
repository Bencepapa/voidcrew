# 01 cell-set: the area selection as a set of cells

Pure logic, no React, no DOM.

## Scope
- src/editor/cellSet.ts
- src/editor/cellSet.test.ts
- tasks/reports/01-cell-set/REPORT.md

## API (src/editor/cellSet.ts)
Import `Vec2` from "../game/types" and `Rect` from "./mapEdits" (types only). `CellSet` is immutable: `ReadonlySet<string>` of "x,y" keys.
- `cellKey(cell: Vec2): string`
- `emptyCells(): CellSet`
- `hasCell(set, cell): boolean`
- `toggleCell(set, cell): CellSet`
- `addRect(set, rect: Rect): CellSet` and `removeRect(set, rect): CellSet` (the rect's corners may be given in any order, inclusive)
- `listCells(set): Vec2[]` in reading order (y, then x)
- `boundsOf(set): Rect | null`
- `islandsOf(set): Vec2[][]` 4-connected parts, each in reading order, ordered by their first cell
- `clipCells(set, width, height): CellSet` drops cells outside the map

## Acceptance
- No function mutates its input. L shapes, holes and separate islands are covered by tests.
- Tests follow the style of src/editor/areaClipboard.test.ts (plain script run by tsx).

## Proof
    npx tsx src/editor/cellSet.test.ts
    npm run check
