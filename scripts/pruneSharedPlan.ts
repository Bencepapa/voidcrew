// Which files of the shared store belong to superseded asset revisions (see prune-shared.ts). Pure: no network.

export interface StoreFile { path: string; size: number }

/** Folders that are never pruned: the built-in assets are addressed by an index that keeps its own history. */
export const KEPT_PREFIXES = ["builtin/"];

const REVISION = /^(.+)\/r([1-9]\d*)\/[^/]+$/;

export interface PrunePlan {
  /** The files that can go, by path. */
  remove: StoreFile[];
  /** Assets that lose at least one revision. */
  assets: number;
  /** Revision folders left in place because something still names them. */
  referenced: string[];
}

/**
 * A revision is complete when it has a meta.json (it is uploaded last). Of every asset the newest `keep` complete
 * revisions stay, and everything newer than the oldest of those (a publish may be under way). An asset with no
 * complete revision, a file outside a revision folder and a folder that `references` names are left alone.
 */
export function planPrune(files: readonly StoreFile[], keep = 1, references: readonly string[] = []): PrunePlan {
  if (!Number.isInteger(keep) || keep < 1) throw new Error("At least one revision has to be kept.");
  const assets = new Map<string, Map<number, StoreFile[]>>();
  for (const file of files) {
    const match = REVISION.exec(file.path);
    if (!match || KEPT_PREFIXES.some((prefix) => file.path.startsWith(prefix))) continue;
    const revisions = assets.get(match[1]) ?? assets.set(match[1], new Map()).get(match[1])!;
    const rev = Number(match[2]);
    (revisions.get(rev) ?? revisions.set(rev, []).get(rev)!).push(file);
  }
  const plan: PrunePlan = { remove: [], assets: 0, referenced: [] };
  const named = references.join("\n");
  for (const [asset, revisions] of assets) {
    const complete = [...revisions.keys()]
      .filter((rev) => revisions.get(rev)!.some((file) => file.path.endsWith("/meta.json")))
      .sort((a, b) => b - a);
    if (!complete.length) continue;
    const oldestKept = complete[Math.min(keep, complete.length) - 1];
    let lost = false;
    for (const [rev, list] of revisions) {
      if (rev >= oldestKept) continue;
      const folder = `${asset}/r${rev}/`;
      if (named.includes(folder)) { plan.referenced.push(folder); continue; }
      plan.remove.push(...list);
      lost = true;
    }
    if (lost) plan.assets++;
  }
  plan.remove.sort((a, b) => a.path.localeCompare(b.path));
  plan.referenced.sort();
  return plan;
}
