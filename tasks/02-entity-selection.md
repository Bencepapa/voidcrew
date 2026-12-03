# 02 entity-selection: group entity selection and stable instance ids

Pure logic on `MapFile`, no React, no DOM. See EDITOR_UI_PLAN.md 17.1 and 17.5.

## Scope
- src/editor/entitySelection.ts
- src/editor/entitySelection.test.ts
- tasks/reports/02-entity-selection/REPORT.md

## API (src/editor/entitySelection.ts)
- `EntityKind = "prop" | "item" | "actor" | "light" | "smoke" | "sound" | "decal"`
- `EntityRef = { kind: EntityKind; index: number }` (index into the map file's list)
- `EntitySelection`: immutable set of refs; `toggleEntity`, `addEntities`, `removeEntities`, `hasEntity`, `listEntities` (stable order: kind, then index), `countByKind`
- `entitiesInCells(file, cells: Vec2[], hidden?: ReadonlySet<EntityKind>): EntityRef[]` (hidden or locked layers are passed in as `hidden` and skipped)
- `ensureIds(file, refs): { file: MapFile; ids: string[] }`: every referred entity gets a stable `id`; existing ids are kept; new ids are unique across every list in the file that has ids (doors and chanceWalls too); the input file is not mutated
- `resolveIds(file, ids): EntityRef[]`: finds them again after indices moved
- `deleteEntities(file, refs): MapFile`: removes all of them in one go (indices must not shift under each other); empty lists are deleted from the file as mapEdits does; input not mutated

## Care
- Check in src/game/mapFormat.ts which of these entry types carry `id` and whether parseMap keeps it. If a kind cannot store an id without changing the map format, do not change the format: leave that kind out of ensureIds, and say so in the report.
- Check whether giving an `id` to an item, actor or prop changes gameplay (story flags, `with` / `without`, saved state). Report what you find.

## Acceptance
- Tests cover: multi-delete across and within lists, id uniqueness and stability (calling twice changes nothing), resolve after a delete, hidden kinds, inputs unchanged, and that a file with new ids still passes parseMap.

## Proof
    npx tsx src/editor/entitySelection.test.ts
    npm run check
