import { existsSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { WorldId } from "../src/game/worlds";
import { isMissingMapTombstoneView, MAP_TOMBSTONE_FIELDS, mapTombstonesPath } from "../src/editor/mapTombstoneStore";
import type { SharedMapHead } from "../src/editor/sharedMapHeads";
import { confirmMapRemoval } from "./confirmMapRemoval";
import { addonMapFiles } from "./addonMapFiles";

type MapVersions = Partial<Record<WorldId, Record<string, number>>>;
interface MapCatalog {
  maps: MapVersions;
  retiredMaps?: MapVersions;
}
interface Revision { id: string; revision: number }

const isRevision = ({ id, revision }: Revision) =>
  /^[a-zA-Z0-9_-]{1,100}$/.test(id) && Number.isSafeInteger(revision) && revision > 0;
const versionOf = (versions: Record<string, number>, id: string) => Object.hasOwn(versions, id) ? versions[id] : 0;
const setVersion = (versions: Record<string, number>, id: string, revision: number) =>
  Object.defineProperty(versions, id, { value: revision, enumerable: true, writable: true, configurable: true });

export async function pullSharedMaps(root: string, world: WorldId, catalog: MapCatalog, {
  request, saveCatalog, dryRun, release, confirmRemoval = confirmMapRemoval,
}: {
  request: (path: string) => Promise<Response>;
  saveCatalog: () => Promise<void>;
  dryRun: boolean;
  release: boolean;
  confirmRemoval?: (world: WorldId, tombstone: SharedMapHead) => Promise<boolean>;
}) {
  async function revisions<T extends Revision>(pagePath: (offset: number) => string, optional = false): Promise<T[]> {
    const rows: T[] = [];
    for (let offset = 0; ; offset += 100) {
      const response = await request(pagePath(offset));
      if (!response.ok) {
        const detail = optional && offset === 0 ? await response.json().catch(() => undefined) : undefined;
        if (isMissingMapTombstoneView(detail?.code)) return [];
        throw new Error(`Shared map listing failed (HTTP ${response.status}).`);
      }
      const page = await response.json() as T[];
      rows.push(...page.filter(isRevision));
      if (page.length < 100) return rows;
    }
  }

  const [heads, tombstones] = await Promise.all([
    revisions(offset => `/rest/v1/void_map_heads?select=id,revision&world=eq.${world}&order=id&limit=100&offset=${offset}`),
    revisions<SharedMapHead>(offset => mapTombstonesPath(world, offset, MAP_TOMBSTONE_FIELDS), true),
  ]);
  const versions = catalog.maps[world] ?? {};
  const retired = catalog.retiredMaps?.[world] ?? {};
  const headVersions = new Map(heads.map(({ id, revision }) => [id, revision]));
  const targetOf = (id: string, where: WorldId = world) => join(root, "src/maps", where, id + ".json");
  const addonIds = new Set(addonMapFiles(root).filter(map => map.world === world).map(map => map.id));

  for (const tombstone of tombstones) {
    const { id, revision } = tombstone;
    if (addonIds.has(id)) continue;
    if (revision < Math.max(headVersions.get(id) ?? 0, versionOf(versions, id), versionOf(retired, id))) continue;
    const target = targetOf(id);
    const hasFile = existsSync(target);
    if (!hasFile && !Object.hasOwn(versions, id) && versionOf(retired, id) === revision) continue;
    if (dryRun) { console.log(`Would retire map ${world}/${id} (r${revision}).`); continue; }
    if (hasFile) {
      // (a release refreshes a temporary stage copy: nothing of the repo is removed there)
      if (!release && !await confirmRemoval(world, tombstone)) continue;
      await rm(target, { force: true });
    }
    delete versions[id];
    (catalog.retiredMaps ??= {})[world] = retired;
    setVersion(retired, id, revision);
    await saveCatalog();
    console.log(`Retired map ${world}/${id} (r${revision}).`);
  }

  const incomingDeletions = new Map(tombstones.map(({ id, revision }) => [id, revision]));
  for (const { id, revision } of heads) {
    // Keep a published revision available to the running app without copying it into the core maps.
    if (addonIds.has(id)) continue;
    const priorDeletion = versionOf(retired, id);
    if (revision <= Math.max(priorDeletion, incomingDeletions.get(id) ?? 0)) continue;
    const target = targetOf(id);
    const otherWorld = world === "fantasy" ? "scifi" : "fantasy";
    const otherExists = existsSync(targetOf(id, otherWorld));
    if (otherExists && release) throw new Error(`Map ID ${id} is already used in ${otherWorld}.`);
    const keep = release ? versionOf(versions, id) > revision : existsSync(target) || Object.hasOwn(versions, id);
    if (otherExists || (!priorDeletion && keep)) {
      if (versionOf(versions, id) !== revision) console.warn(`Kept existing map ${world}/${id}; shared revision: ${revision}.`);
      continue;
    }
    if (dryRun) { console.log(`Would bundle map ${world}/${id} (r${revision}).`); continue; }
    const response = await request(`/rest/v1/void_maps?select=body&world=eq.${world}&id=eq.${id}&revision=eq.${revision}`);
    if (!response.ok) throw new Error(`Could not download map ${id} (HTTP ${response.status}).`);
    const [row] = await response.json();
    if (!Array.isArray(row?.body?.layout)) throw new Error(`Invalid map ${id} (r${revision}).`);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, JSON.stringify(row.body, null, 2) + "\n", { flag: release || priorDeletion ? "w" : "wx" });
    catalog.maps[world] = versions;
    setVersion(versions, id, revision);
    delete retired[id];
    await saveCatalog();
    console.log(`Bundled map ${world}/${id} (r${revision}).`);
  }
}
