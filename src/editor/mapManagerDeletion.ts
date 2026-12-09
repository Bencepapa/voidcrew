import type { MapManagerRow } from "./mapManagerRows";
import type { SharedMapHead } from "./sharedMapHeads";

export type MapDeletion =
  | { kind: "disk"; id: string }
  | { kind: "delete" | "restore"; head: SharedMapHead };

export function mapDeletion(row: MapManagerRow, latest: ReadonlyMap<string, SharedMapHead>, deleted: boolean, dev: boolean): MapDeletion | undefined {
  if (deleted) return row.head && { kind: "restore", head: row.head };
  if (row.source === "local") return;
  const head = latest.get(row.key);
  if (head) return { kind: "delete", head };
  if (dev && row.source === "builtin" && row.localId) return { kind: "disk", id: row.localId };
}
