import type { MapManagerRow } from "./mapManagerRows";
import type { SharedMapHead } from "./sharedMapHeads";

export type MapDeletion =
  | { kind: "deleteBuiltin"; id: string; revision: number }
  | { kind: "delete" | "restore"; head: SharedMapHead };

export function mapDeletion(row: MapManagerRow, latest: ReadonlyMap<string, SharedMapHead>, deleted: boolean): MapDeletion | undefined {
  if (deleted) return row.head && { kind: "restore", head: row.head };
  if (row.source === "local") return;
  const head = latest.get(row.key);
  if (head) return { kind: "delete", head };
  if (row.source === "builtin" && row.localId) return { kind: "deleteBuiltin", id: row.localId, revision: row.revision };
}
