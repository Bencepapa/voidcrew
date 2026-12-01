export function mapUrlTarget<Map>(
  requestedId: string,
  local: Map | undefined,
  sharedOriginId: string | undefined,
): { kind: "local"; map: Map } | { kind: "shared"; id: string } {
  return local === undefined
    ? { kind: "shared", id: sharedOriginId ?? requestedId }
    : { kind: "local", map: local };
}

export function latestMapHead<Head extends { id: string; revision: number }>(
  heads: readonly Head[], id: string,
): Head | undefined {
  let latest: Head | undefined;
  for (const head of heads) {
    if (head.id === id && (!latest || head.revision > latest.revision)) latest = head;
  }
  return latest;
}
