// Opening a shared map revision as a local working copy. Guests can do this;
// saving and publishing still need a signed-in editor.

import { MAPS } from "../game/map";
import { t } from "../i18n";
import type { MapFile } from "../game/mapFormat";
import type { GameMap } from "../game/types";
import type { WorldId } from "../game/worlds";
import { createMap, markSaved } from "./mapStore";
import { SharedHttpError, sharedProject, sharedRequest } from "./sharedAuth";
import type { SharedMapHead } from "./sharedMapHeads";
import { newerMapRevision, nextMapRevision } from "./sharedMapRevisions";
import { splitMapTitle } from "./mapManagerRows";

export async function publishSharedMap(
  world: WorldId, id: string, title: string, body: MapFile, base: number,
  confirmOverwrite?: (mine: number, theirs: number) => Promise<boolean>,
): Promise<SharedMapHead> {
  async function readHead() {
    const rows = await sharedRequest<Pick<SharedMapHead, "revision">[]>(
      "/rest/v1/void_map_heads?select=revision&world=eq." + world + "&id=eq." + encodeURIComponent(id),
      { cache: "no-store" },
    );
    return rows[0]?.revision;
  }

  let revision = nextMapRevision(base);
  for (;;) {
    const head = { id, title, revision };
    try {
      await sharedRequest("/rest/v1/void_maps", {
        method: "POST", body: JSON.stringify({ ...head, world, body }),
      });
      return head;
    } catch (error) {
      if (!(error instanceof SharedHttpError) || error.status !== 409 || !confirmOverwrite) throw error;
      const theirs = newerMapRevision(revision - 1, await readHead());
      if (theirs === undefined || !await confirmOverwrite(base, theirs)) throw error;
      const current = await readHead();
      if (current === undefined) throw error;
      revision = nextMapRevision(theirs, current);
    }
  }
}

const origins = new Map<string, SharedMapHead>();
const originKey = (world: WorldId, id: string) => JSON.stringify([sharedProject, world, id]);

// Persisted origins resolve URLs across visits. Only a session origin describes the in-memory file.
export const loadedSharedOrigin = (world: WorldId, id: string) => origins.get(originKey(world, id));

export function sharedOrigin(world: WorldId, id: string): SharedMapHead | undefined {
  const key = originKey(world, id);
  try {
    return origins.get(key) ?? JSON.parse(localStorage.getItem("voidcrew:shared:" + key) ?? "null");
  } catch {
    return origins.get(key);
  }
}

export function rememberSharedOrigin(world: WorldId, id: string, head: SharedMapHead) {
  const key = originKey(world, id);
  origins.set(key, head);
  try {
    localStorage.setItem("voidcrew:shared:" + key, JSON.stringify(head));
  } catch {
    /* the session cache remains available */
  }
}

export function forgetSharedOrigin(world: WorldId, id: string) {
  const key = originKey(world, id);
  origins.delete(key);
  try {
    localStorage.removeItem("voidcrew:shared:" + key);
  } catch {
    /* nothing was kept */
  }
}

export async function readSharedMapFile(world: WorldId, head: SharedMapHead, init?: RequestInit): Promise<MapFile> {
  const rows = await sharedRequest<{ body: MapFile }[]>(
    "/rest/v1/void_maps?select=body&world=eq." + world + "&id=eq." + encodeURIComponent(head.id) + "&revision=eq." + head.revision,
    init,
  );
  if (!rows.length) throw new Error(t("editorShell.shared.mapVersionUnavailable"));
  // (a version saved before places existed: the place comes from the title, else "Shared")
  const body = { ...rows[0].body };
  if (!body.place) {
    const { place, name } = splitMapTitle(head.title);
    body.place = place ?? t("mapDialog.sharedPlace");
    body.name = name;
    body.showTitle ??= false;
  }
  return body;
}

// Fetches the revision's body and creates a new local map from it.
export async function loadSharedMap(world: WorldId, head: SharedMapHead, init?: RequestInit): Promise<GameMap> {
  const body = await readSharedMapFile(world, head, init);
  // (under its own id when that is free: gates and stairs name maps by it)
  const id = Object.hasOwn(MAPS, head.id) ? "shared-" + crypto.randomUUID() : head.id;
  const result = createMap(id, body, undefined, world);
  if ("error" in result) throw new Error(result.error);
  rememberSharedOrigin(world, id, head);
  markSaved(id);
  return result.map;
}
