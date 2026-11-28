import type { PropSpec, Vec2 } from "./types";

const indexes = new WeakMap<readonly PropSpec[], Map<string, PropSpec[]>>();
const empty: readonly PropSpec[] = [];

export function propsAtCell(props: readonly PropSpec[] | undefined, { x, y }: Vec2): readonly PropSpec[] {
  if (!props?.length) return empty;
  let index = indexes.get(props);
  if (!index) {
    // Parsed maps replace their prop arrays on edits and variation changes.
    index = new Map();
    for (const prop of props) {
      const key = `${prop.cell.x},${prop.cell.y}`;
      const entries = index.get(key);
      if (entries) entries.push(prop);
      else index.set(key, [prop]);
    }
    indexes.set(props, index);
  }
  return index.get(`${x},${y}`) ?? empty;
}
