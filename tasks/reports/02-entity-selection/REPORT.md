# 02 entity-selection: report

## Files changed
- src/editor/entitySelection.ts (new): `EntityKind`, `EntityRef`, immutable `EntitySelection`
  (`emptySelection`, `selectionOf`, `toggleEntity`, `addEntities`, `removeEntities`, `hasEntity`,
  `listEntities`, `countByKind`), `entitiesInCells`, `ensureIds`, `resolveIds`, `deleteEntities`,
  plus `ENTITY_KINDS` (the stable kind order).
- src/editor/entitySelection.test.ts (new)
- tasks/reports/02-entity-selection/REPORT.md

## Tests run
- `npx tsx src/editor/entitySelection.test.ts`: passes ("entitySelection tests passed").
  Covers: toggle/add/remove/order/counts, entitiesInCells with hidden kinds, ids kept / unique
  (against a door's id, a `with` link name, another list's id) / stable when called twice
  (same ids, identical file), inputs not mutated, ensured file passes parseMap and keeps the
  ids (prop, light, sound, item), multi-delete across and within lists, emptied lists dropped,
  resolveIds after delete, unknown ids, bad ref throws.
- `npm run check` (typecheck + test-all): passes, 170/170 test files passed.

## Findings (map format)
- All seven kinds carry an optional `id` in MapFile and parseMap keeps it: props, items,
  actors, smokes, decals (explicit `id:`), lights (spread copy, `Linked`), sounds (`readSound`
  keeps a trimmed id up to 60 chars). No kind had to be left out of ensureIds; the format is
  unchanged. Generated ids look like `prop-3`, `light-1`.

## Findings (gameplay effect of an id)
- variation.ts rolls chance by `kind|index`, not by id, so adding an id does not change any roll.
- An id does matter as a link target: `with` / `without` (variation.ts: a name no item has
  does not count) and operable targets addressed by `id` (operables.ts: smokes, sounds,
  actors, items). A new id equal to such a dangling name would silently activate that link.
  ensureIds therefore treats every string anywhere in the file (values and keys, so doors',
  chance walls', triggers' and operables' strings too) as taken. With that, a new id cannot
  change gameplay.
- Story events use door ids (`door_opened`), not entity ids; doors are not an entity kind here.
- Saved state (killed actors, drops) is keyed by index / scope, not by entity id.

## Open issues
- deleteEntities shifts the indices of later entities of the same kind. Variation rolls and some
  saved state (actor keys) are index based, so a delete can change later chance entities' rolls.
  Inherent to the existing format (single deletes in mapEdits do the same), but worth knowing.
- Links (`with` / `without`, operable targets) pointing at a deleted entity's id are left
  dangling; deleteEntities does not clean them.
