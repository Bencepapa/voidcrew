// Which placed thing an object of the scene, or an edit target, stands for ("prop:3", "door:5,3"); and the things under
// the pointer one behind the other, for the Select tool's Shift+click. Pure.
import type { EditTarget } from "./contracts";

type Node = { userData: Record<string, unknown>; parent: Node | null };
const FIELDS = [["propIndex", "prop"], ["decalIndex", "decal"], ["itemIndex", "item"], ["actorId", "actor"], ["smokeIndex", "smoke"],
  ["soundIndex", "sound"], ["mapLight", "light"]] as const;

export function objectKey(object: Node): string | undefined {
  for (let node: Node | null = object; node; node = node.parent) {
    for (const [field, kind] of FIELDS) if (node.userData[field] !== undefined) return `${kind}:${String(node.userData[field])}`;
    const door = node.userData.doorCell as { x: number; y: number } | undefined;
    if (door) return `door:${door.x},${door.y}`;
  }
  return undefined;
}

export function targetKey(target: EditTarget): string | undefined {
  for (const kind of ["actor", "item", "prop", "decal", "light", "smoke", "sound"] as const) if (target[kind] !== undefined) return `${kind}:${target[kind]}`;
  return target.door && `door:${target.door.x},${target.door.y}`;
}

/** The things in line, nearest first, up to the first bare wall or floor. `look` finds what is there with some left out. */
export function thingsInLine(look: (past: ReadonlySet<string>) => EditTarget | null, most = 12): EditTarget[] {
  const past = new Set<string>();
  const things: EditTarget[] = [];
  while (things.length < most) {
    const target = look(past);
    const key = target && targetKey(target);
    if (!target || !key || past.has(key)) break;
    past.add(key);
    things.push(target);
  }
  return things;
}

const SAME_SPOT_PX = 6;
/** Shift+click: the thing behind the one picked last on that spot (elsewhere: behind the nearest), and round to the first. */
export function createBehindPicker() {
  let last: { x: number; y: number; key: string | undefined } | undefined;
  /** What a click picked. */
  function picked(x: number, y: number, target: EditTarget | null | undefined) {
    last = { x, y, key: target ? targetKey(target) : undefined };
  }
  function pick(x: number, y: number, things: readonly EditTarget[]): EditTarget | undefined {
    const here = last && Math.hypot(x - last.x, y - last.y) <= SAME_SPOT_PX ? things.findIndex(thing => targetKey(thing) === last!.key) : -1;
    const next = things[(Math.max(0, here) + 1) % things.length];
    picked(x, y, next);
    return next;
  }
  return { picked, pick };
}
