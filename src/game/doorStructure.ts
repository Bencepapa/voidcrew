// What of a placed door shapes the scene around it. Its look (type, own textures, label, place in the cell) is put on the
// door alone, in place; its sounds and interaction are not built at all. Pure.

const LOOK = ["type", "leafTexture", "frameTexture", "label", "labelVertical", "offset"] as const;
const NOT_BUILT = ["sounds", "interaction"] as const;
type Look = { [key in typeof LOOK[number]]?: unknown };
type Placed = Look & { cell: { x: number; y: number } };

/** The door without what can change with the scene standing: for the map's structure key. */
export function doorStructure<T extends object>(door: T) {
  const rest = { ...door } as Record<string, unknown>;
  for (const key of [...LOOK, ...NOT_BUILT]) delete rest[key];
  return rest;
}

const lookKey = (door: Look | undefined) => JSON.stringify(LOOK.map(key => door?.[key] ?? null));
const byCell = (doors: readonly Placed[] | undefined) => new Map((doors ?? []).map(door => [`${door.cell.x},${door.cell.y}`, door]));

/** The cells ("x,y") whose door looks different in `next`. */
export function changedDoorLooks(prev: readonly Placed[] | undefined, next: readonly Placed[] | undefined): Set<string> {
  if (prev === next) return new Set();
  const before = byCell(prev), after = byCell(next);
  return new Set([...new Set([...before.keys(), ...after.keys()])].filter(key => lookKey(before.get(key)) !== lookKey(after.get(key))));
}
