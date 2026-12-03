import type { TextureSetKind, TextureSetPaths } from "../render/textureSets";
import type { TextureTuning } from "../render/textureTuning";
import { readTextureTuning } from "./readTextureTuning";

export const BUILTIN_INDEX_FOLDER = "builtin/index";
export const BUILTIN_MAPS = ["diffuse", "normal", "depth", "surface", "emissive", "glow"] as const;
export type BuiltinMap = typeof BUILTIN_MAPS[number];
export type BuiltinFiles = Partial<Record<BuiltinMap, string>> & { diffuse: string };
export type BuiltinFields = Pick<TextureSetPaths, "kind" | "label" | "pixelArt" | "smooth" | "accent" | "grateLevels">;
export interface BuiltinTexture extends BuiltinFields {
  rev: number;
  publishedAt: string;
  tuning?: TextureTuning;
  files: BuiltinFiles;
}
export interface BuiltinIndex {
  rev: number;
  textures: Record<string, BuiltinTexture>;
  restored: Record<string, number>;
}
export interface BuiltinLedgerEntry { hash: string; changedAt: string }
export type BuiltinLedger = Record<string, BuiltinLedgerEntry>;
export interface BuiltinSnapshot {
  indexRev: number;
  textures: Record<string, BuiltinTexture & { baseHash: string }>;
}

const record = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
const revision = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0;
const assetId = (id: string) => /^[a-z0-9][a-z0-9_-]*$/.test(id) && !Object.hasOwn(Object.prototype, id);
const kinds: readonly TextureSetKind[] = ["wall", "floor", "ceiling", "door", "window", "propFace"];
const isKind = (kind: unknown): kind is TextureSetKind => kinds.includes(kind as TextureSetKind);
const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const time = (date: string) => Date.parse(date);

export const emptyBuiltinIndex = (): BuiltinIndex => ({ rev: 0, textures: {}, restored: {} });
export const builtinIndexPath = (rev: number) => `${BUILTIN_INDEX_FOLDER}/r${rev}.json`;
export function latestBuiltinRevision(entries: readonly { name: string }[]): number {
  return entries.reduce((latest, { name }) => {
    const rev = Number(/^r([1-9]\d*)\.json$/.exec(name)?.[1]);
    return revision(rev) ? Math.max(latest, rev) : latest;
  }, 0);
}

export const builtinFilePath = (id: string, rev: number, role: BuiltinMap, hash: string) =>
  `builtin/texture/${id}/r${rev}/${role}-${hash}.png`;
const fileHashPattern = /-([0-9a-f]{64})\.png$/;
export const builtinFileHash = (path: string) => fileHashPattern.exec(path)?.[1];

function readTexture(id: string, raw: unknown, indexRev: number): BuiltinTexture | undefined {
  const m = record(raw);
  if (!m || !revision(m.rev) || m.rev > indexRev || typeof m.publishedAt !== "string" ||
      !Number.isFinite(time(m.publishedAt)) || typeof m.label !== "string" || typeof m.pixelArt !== "boolean") return;
  const kind = m.kind;
  if (!(isKind(kind) || Array.isArray(kind) && kind.length && kind.every(isKind))) return;
  const files = record(m.files);
  if (!files || typeof files.diffuse !== "string") return;
  const clean: BuiltinFiles = { diffuse: files.diffuse };
  for (const role of BUILTIN_MAPS) {
    const path = files[role];
    if (path === undefined) continue;
    if (typeof path !== "string") return;
    const rev = Number(path.split("/")[3]?.slice(1));
    const hash = builtinFileHash(path);
    if (!hash || !revision(rev) || rev > m.rev || path !== builtinFilePath(id, rev, role, hash)) return;
    clean[role] = path;
  }
  const accent = record(m.accent);
  return {
    rev: m.rev, publishedAt: m.publishedAt, label: m.label, kind, pixelArt: m.pixelArt,
    smooth: m.smooth === true, files: clean, tuning: readTextureTuning(m.tuning),
    ...(accent && finite(accent.hue) ? { accent: { hue: accent.hue, ...(finite(accent.range) ? { range: accent.range } : {}) } } : {}),
    ...(finite(m.grateLevels) ? { grateLevels: m.grateLevels } : {}),
  };
}

// Reject a damaged index as a whole. A missing row in a valid index means that the asset was restored.
export function parseBuiltinIndex(raw: unknown, rev: number): BuiltinIndex {
  const index = record(raw);
  const textures = record(index?.textures), restored = record(index?.restored);
  if (index?.rev !== rev || !revision(rev) || !textures || !restored) throw new Error("Invalid built-in texture index.");
  const clean = emptyBuiltinIndex();
  clean.rev = rev;
  for (const [id, value] of Object.entries(textures)) {
    const entry = assetId(id) && readTexture(id, value, rev);
    if (!entry || Object.hasOwn(restored, id)) throw new Error(`Invalid built-in texture index entry: ${id}.`);
    clean.textures[id] = entry;
  }
  for (const [id, stamp] of Object.entries(restored)) {
    if (!assetId(id) || !revision(stamp) || stamp > rev) throw new Error(`Invalid built-in texture restore: ${id}.`);
    clean.restored[id] = stamp;
  }
  return clean;
}

export const builtinAssetRevision = (index: BuiltinIndex, id: string) =>
  index.textures[id]?.rev ?? index.restored[id] ?? 0;

export function mergeBuiltinIndex(index: BuiltinIndex, id: string, entry?: BuiltinTexture): BuiltinIndex {
  const rev = index.rev + 1;
  const next = { rev, textures: { ...index.textures }, restored: { ...index.restored } };
  if (entry) {
    next.textures[id] = { ...entry, rev };
    delete next.restored[id];
  } else {
    delete next.textures[id];
    next.restored[id] = rev;
  }
  return next;
}

export const newerThanRepo = (entry: BuiltinTexture | undefined, repo: BuiltinLedgerEntry): entry is BuiltinTexture =>
  !!entry && time(entry.publishedAt) > time(repo.changedAt);

export function builtinTextureSource(id: string, repo: BuiltinLedgerEntry, snapshot: BuiltinSnapshot, index?: BuiltinIndex) {
  const baked = snapshot.textures[id];
  const local = baked?.baseHash === repo.hash && newerThanRepo(baked, repo) ? baked : undefined;
  if (!index || index.rev < snapshot.indexRev) return local ? { entry: local, local } : undefined;
  const entry = index.textures[id];
  if (!newerThanRepo(entry, repo)) return;
  if (baked && !local && entry.rev <= baked.rev) return;
  return { entry, local };
}

export function builtinTexturePaths(entry: BuiltinTexture, url: (role: BuiltinMap, file: string) => string, base: string): TextureSetPaths {
  const { files, kind, label, pixelArt, smooth, accent, grateLevels } = entry;
  const path = (role: BuiltinMap) => files[role] ? url(role, files[role]!) : undefined;
  return {
    kind, label, pixelArt, smooth, accent, grateLevels, diffuse: url("diffuse", files.diffuse),
    normal: path("normal") ?? base + "textures/flat/normal.png",
    depth: path("depth") ?? base + "textures/flat/depth.png",
    surface: path("surface"), emissive: path("emissive"), glow: path("glow"),
  };
}
