// The lasting identity of what a map places and the game remembers: its NPCs, items and props. A killed NPC, an emptied
// chest, a chance roll are kept by it, not by the place in the map's list, which any edit moves. (Not the `id` of Linked:
// that is a name its author gives, for others to refer to.)
//
// An entry without one is known by its place, "0", "1"...: that is what the maps and saves from before had. An edit
// writes it out only for the entries whose place no longer tells it (see mapStore.ts), and gives a new one its own.
// Pure.

type Entry = { uid?: unknown; auto?: unknown };
type Lists = { actors?: Entry[]; items?: Entry[]; props?: Entry[] };
export const UID_LISTS = ["actors", "items", "props"] as const;

const given = (entry: Entry) => typeof entry.uid === "string" && entry.uid ? entry.uid : undefined;

/** The identity of each entry of a list. A piece of an automatic roof has none: nothing of it is remembered. */
export function uidsOf(list: readonly Entry[]): (string | undefined)[] {
  const used = new Set<string>();
  const own = list.map(entry => {
    const uid = entry.auto ? undefined : given(entry);
    if (uid === undefined || used.has(uid)) return undefined;
    used.add(uid);
    return uid;
  });
  return list.map((entry, index) => {
    if (entry.auto) return undefined;
    if (own[index] !== undefined) return own[index];
    // (a place whose number another entry already has: a file edited by hand)
    let uid = String(index);
    while (used.has(uid)) uid += "x";
    used.add(uid);
    return uid;
  });
}

/** Writes every identity out, for an edit to carry them along. Changes the file given. */
export function stampUids<T extends object>(file: T): T {
  for (const key of UID_LISTS) {
    const list = (file as Lists)[key];
    if (!list) continue;
    const uids = uidsOf(list);
    list.forEach((entry, i) => {
      if (uids[i] === undefined) delete entry.uid;
      else entry.uid = uids[i];
    });
  }
  return file;
}

const randomUid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => "abcdefghijklmnopqrstuvwxyz234567"[byte & 31]).join("");

/** After an edit of a stamped file: what is new, or a copy, gets an identity of its own; the ones their place tells are left out again. */
export function sealUids<T extends object>(file: T, make: () => string = randomUid): T {
  for (const key of UID_LISTS) {
    const list = (file as Lists)[key];
    if (!list) continue;
    const used = new Set<string>();
    list.forEach((entry, i) => {
      if (entry.auto) {
        delete entry.uid;
        return;
      }
      let uid = given(entry);
      while (uid === undefined || used.has(uid)) uid = make();
      used.add(uid);
      if (uid === String(i)) delete entry.uid;
      else entry.uid = uid;
    });
  }
  return file;
}

/** Entries by index, as kept with a list of identities `then`, put to where they are in the list `now`; what is gone is left out. */
export function movedIndices<T>(values: Readonly<Record<string, T>>, then: readonly (string | undefined)[], now: readonly (string | undefined)[]): Record<string, T> {
  const places = new Map(now.flatMap((uid, i) => uid === undefined ? [] : [[uid, i] as const]));
  return Object.fromEntries(Object.entries(values).flatMap(([index, value]) => {
    const uid = then[Number(index)];
    const place = uid === undefined ? undefined : places.get(uid);
    return place === undefined ? [] : [[String(place), value]];
  }));
}
