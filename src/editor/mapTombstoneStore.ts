import type { MapFile } from "../game/mapFormat";
import type { WorldId } from "../game/worlds";
import { MAP_TITLE_SEPARATOR } from "./mapManagerRows";
import type { SharedMapHead } from "./sharedMapHeads";
import { nextMapRevision } from "./sharedMapRevisions";

type Request = <T>(path: string, init?: RequestInit) => Promise<T>;

export const MAP_TOMBSTONE_FIELDS = "id,revision,title,saved_by,saved_at";

export function isMissingMapTombstoneView(code: unknown): boolean {
  return code === "PGRST205" || code === "42P01";
}

export function mapTombstonesPath(world: WorldId, offset: number, fields: string): string {
  return `/rest/v1/void_map_tombstones?select=${fields}&world=eq.${world}&order=id&limit=100&offset=${offset}`;
}

export async function readMapTombstones(request: Request, world: WorldId, init?: RequestInit): Promise<SharedMapHead[]> {
  const tombstones: SharedMapHead[] = [];
  for (let offset = 0; ; offset += 100) {
    const rows = await request<SharedMapHead[]>(mapTombstonesPath(world, offset, MAP_TOMBSTONE_FIELDS), init);
    tombstones.push(...rows);
    if (rows.length < 100) return tombstones;
  }
}

async function insertMapDeletion(request: Request, world: WorldId, head: SharedMapHead, body: MapFile, deleted: boolean) {
  await request("/rest/v1/void_maps", { method: "POST", body: JSON.stringify({ ...head, world, body, deleted }) });
  return head;
}

export async function appendBuiltinMapTombstone(
  request: Request, world: WorldId, id: string, base: number, body: MapFile,
): Promise<SharedMapHead | undefined> {
  // The list may have changed since confirmation. Check all revisions, including tombstones.
  const rows = await request<unknown[]>(
    `/rest/v1/void_maps?select=revision&world=eq.${world}&id=eq.${encodeURIComponent(id)}&limit=1`,
    { cache: "no-store" },
  );
  if (rows.length) return;
  const place = body.place?.trim();
  const title = place ? `${place}${MAP_TITLE_SEPARATOR}${body.name}` : body.name;
  const head = { id, title, revision: nextMapRevision(base) };
  return insertMapDeletion(request, world, head, body, true);
}

// Carry forward the stored body verbatim. Claiming the next revision of the
// confirmed row lets the primary key reject a concurrent save/delete/restore.
export async function appendMapDeletion(request: Request, world: WorldId, from: SharedMapHead, deleted: boolean): Promise<SharedMapHead | undefined> {
  const at = `world=eq.${world}&id=eq.${encodeURIComponent(from.id)}&revision=eq.${from.revision}`;
  const [row] = await request<{ body: MapFile }[]>(`/rest/v1/void_maps?select=body&${at}`);
  if (!row) return;
  const head = { id: from.id, title: from.title, revision: nextMapRevision(from.revision) };
  return insertMapDeletion(request, world, head, row.body, deleted);
}

export function currentMapTombstones(tombstones: readonly SharedMapHead[], heads: readonly SharedMapHead[]): Map<string, SharedMapHead> {
  const live = new Map(heads.map(head => [head.id, head.revision]));
  return new Map(tombstones.filter(row => row.revision >= (live.get(row.id) ?? 0)).map(row => [row.id, row]));
}
