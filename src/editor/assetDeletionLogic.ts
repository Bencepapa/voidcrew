export type AssetKind = "texture" | "decal" | "item" | "portrait" | "sky" | "prop" | "door" | "actor" | "sound" | "dialogue" | "story" | "shop";
export type AssetTarget = { kind: AssetKind; id: string; world?: "fantasy" | "scifi"; legacy?: boolean };

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const slug = /^[a-z0-9][a-z0-9_-]{0,63}$/;

export const retiredFile = ({ kind, world, id }: AssetTarget) => `${world ?? "common"}--${kind}--${id}.json`;

export function assetLocation({ world, kind, id, legacy }: AssetTarget): { path: string; flat?: true } | undefined {
  if (kind === "shop" || kind === "dialogue") return slug.test(id) ? { path: `common/${kind}/${id}` } : undefined;
  if (world !== "fantasy" && world !== "scifi") return;
  if (kind === "story") return slug.test(id) ? { path: `${world}/story/${id}` } : undefined;
  const prefix = `${world}_${kind === "texture" ? "shared" : kind}_`;
  if (!id.startsWith(prefix)) return;
  const key = id.slice(prefix.length);
  if (kind === "texture" && legacy && /^[a-z0-9-]+$/.test(key)) return { path: `${world}/${key}.png`, flat: true };
  if (uuid.test(key)) return { path: kind === "texture" ? `${world}/${key}` : `${world}/${kind}/${key}` };
  if (kind === "texture" && /^[a-z0-9-]{37,}$/.test(key)) return { path: `${world}/${key}.png`, flat: true };
}

export const deletionOutcome = (requested: readonly string[], response: unknown) => {
  if (!requested.length) return "missing";
  if (!Array.isArray(response) || !response.length) return "refused";
  const names = new Set(response.map(row => row?.name));
  return requested.every(name => names.has(name)) ? "deleted" : "partial";
};

export type UsageSource = { group: "localMap" | "publishedMap" | "asset"; label: string; content: unknown; owner?: string };

function references(value: unknown, id: string, textMatch: RegExp): boolean {
  if (typeof value === "string") return value === id || (value.includes("\n") && textMatch.test(value));
  if (Array.isArray(value)) return value.some(item => references(item, id, textMatch));
  if (value && typeof value === "object" && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)) {
    return Object.entries(value).some(([key, item]) => key === id || references(item, id, textMatch));
  }
  return false;
}

export function findAssetUsage(id: string, sources: readonly UsageSource[]) {
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const textMatch = new RegExp(`(?:^|[^\\w-])${escaped}(?=$|[^\\w-])`);
  const seen = new Set<string>();
  return sources.filter(source => {
    const key = JSON.stringify([source.group, source.label]);
    if (source.owner === id || seen.has(key) || !references(source.content, id, textMatch)) return false;
    seen.add(key);
    return true;
  }).map(({ group, label }) => ({ group, label }));
}

type DeleteStore = {
  list: (path: string) => Promise<readonly { name: string; id?: string | null }[]>;
  remove: (paths: readonly string[]) => Promise<unknown>;
};

async function allFiles(path: string, list: DeleteStore["list"]): Promise<string[]> {
  const entries = await list(path);
  return (await Promise.all(entries.map(entry => {
    const child = `${path}/${entry.name}`;
    return entry.id === null ? allFiles(child, list) : [child];
  }))).flat();
}

export async function removeAssetObjects(location: NonNullable<ReturnType<typeof assetLocation>>, store: DeleteStore) {
  const paths = location.flat ? [location.path] : await allFiles(location.path, store.list);
  if (!paths.length) return "missing";
  for (let offset = 0; offset < paths.length; offset += 100) {
    const batch = paths.slice(offset, offset + 100);
    const result = deletionOutcome(batch, await store.remove(batch));
    if (result !== "deleted") return offset > 0 ? "partial" : result;
  }
  return "deleted";
}
