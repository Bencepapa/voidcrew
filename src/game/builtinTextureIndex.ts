import {
  assetFileHash, assetFilePath, builtinKey, isAssetId, isRevision as revision, readAssetFiles,
  readBuiltinImage, readBuiltinSound, record, type BuiltinAsset, type BuiltinImage, type BuiltinKind, type BuiltinSound,
} from "./builtinMediaIndex";
import { readBuiltinActor, readBuiltinProp, type BuiltinActor, type BuiltinProp } from "./builtinDefinitionIndex";
import type { TextureSetKind, TextureSetPaths } from "../render/textureSets";
import type { TextureTuning } from "../render/textureTuning";
import { readTextureTuning } from "./readTextureTuning";
import { readPerches, type PerchSpec } from "./perches";

export const BUILTIN_INDEX_FOLDER = "builtin/index";
export const BUILTIN_MAPS = ["diffuse", "normal", "depth", "surface", "emissive", "glow"] as const;
export type BuiltinMap = typeof BUILTIN_MAPS[number];
export type BuiltinFiles = Partial<Record<BuiltinMap, string>> & { diffuse: string };
export type BuiltinFields = Pick<TextureSetPaths, "kind" | "label" | "pixelArt" | "smooth" | "accent" | "grateLevels">;
export interface BuiltinTexture extends BuiltinFields {
  rev: number;
  publishedAt: string;
  tuning?: TextureTuning;
  perches?: PerchSpec[];
  files: BuiltinFiles;
}
export interface BuiltinIndex {
  rev: number;
  textures: Record<string, BuiltinTexture>;
  restored: Record<string, number>;
  restoredMedia?: Record<string, number>;
  images?: Record<string, BuiltinImage>;
  sounds?: Record<string, BuiltinSound>;
  actors?: Record<string, BuiltinActor>;
  props?: Record<string, BuiltinProp>;
  [key: string]: unknown;
}
export interface BuiltinLedgerEntry { hash: string; changedAt: string; storeOnly?: boolean; repoEdited?: boolean }
export type BuiltinLedger = Record<string, BuiltinLedgerEntry>;
export interface BuiltinSnapshot {
  indexRev: number;
  textures: Record<string, BuiltinTexture & { baseHash: string }>;
  images?: Record<string, BuiltinImage & { baseHash: string }>;
  sounds?: Record<string, BuiltinSound & { baseHash: string }>;
  actors?: Record<string, BuiltinActor & { baseHash: string }>;
  props?: Record<string, BuiltinProp & { baseHash: string }>;
}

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
  assetFilePath("textures", id, rev, role, hash, "png");
export const builtinFileHash = assetFileHash;

function readTexture(id: string, raw: unknown, indexRev: number): BuiltinTexture | undefined {
  const m = record(raw);
  if (!m || !revision(m.rev) || m.rev > indexRev || typeof m.publishedAt !== "string" ||
      !Number.isFinite(time(m.publishedAt)) || typeof m.label !== "string" || typeof m.pixelArt !== "boolean") return;
  const kind = m.kind;
  if (!(isKind(kind) || Array.isArray(kind) && kind.length && kind.every(isKind))) return;
  const files = readAssetFiles("textures", id, m.rev, m.files, BUILTIN_MAPS, "png");
  if (!files?.diffuse) return;
  const accent = record(m.accent);
  return {
    rev: m.rev, publishedAt: m.publishedAt, label: m.label, kind, pixelArt: m.pixelArt,
    smooth: m.smooth === true, files: { ...files, diffuse: files.diffuse }, tuning: readTextureTuning(m.tuning),
    ...(Array.isArray(m.perches) ? { perches: readPerches(m.perches, "texture") } : {}),
    ...(accent && finite(accent.hue) ? { accent: { hue: accent.hue, ...(finite(accent.range) ? { range: accent.range } : {}) } } : {}),
    ...(finite(m.grateLevels) ? { grateLevels: m.grateLevels } : {}),
  };
}

// Reject a damaged index as a whole. A missing row in a valid index means that the asset was restored.
export function parseBuiltinIndex(raw: unknown, rev: number): BuiltinIndex {
  const index = record(raw);
  const textures = record(index?.textures), restored = record(index?.restored);
  if (index?.rev !== rev || !revision(rev) || !textures || !restored) throw new Error("Invalid built-in texture index.");
  const restoredMedia = index.restoredMedia === undefined ? undefined : record(index.restoredMedia);
  if (index.restoredMedia !== undefined && !restoredMedia) throw new Error("Invalid built-in media restores.");
  const clean: BuiltinIndex = { ...index, rev, textures: {}, restored: {} };
  for (const [id, value] of Object.entries(textures)) {
    const entry = isAssetId(id) && readTexture(id, value, rev);
    if (!entry || Object.hasOwn(restored, id)) {
      throw new Error(`Invalid built-in texture index entry: ${id}.`);
    }
    clean.textures[id] = entry;
  }
  const readers = { images: readBuiltinImage, sounds: readBuiltinSound, actors: readBuiltinActor, props: readBuiltinProp };
  for (const kind of Object.keys(readers) as (keyof typeof readers)[]) {
    if (index[kind] === undefined) continue;
    const entries = record(index[kind]);
    if (!entries) throw new Error(`Invalid built-in ${kind} index.`);
    const rows = Object.entries(entries).map(([id, value]) => {
      const row = record(value);
      const entry = isAssetId(id) && row && revision(row.rev) && row.rev <= rev &&
        typeof row.publishedAt === "string" && Number.isFinite(time(row.publishedAt)) &&
        readers[kind](id, value, { rev: row.rev, publishedAt: row.publishedAt });
      if (!entry || Object.hasOwn(restoredMedia ?? {}, builtinKey(kind, id))) throw new Error(`Invalid built-in ${kind} entry: ${id}.`);
      return [id, entry] as const;
    });
    Object.assign(clean, { [kind]: Object.fromEntries(rows) });
  }
  for (const [id, stamp] of Object.entries(restored)) {
    if (!isAssetId(id) || !revision(stamp) || stamp > rev) throw new Error(`Invalid built-in texture restore: ${id}.`);
    clean.restored[id] = stamp;
  }
  if (restoredMedia) {
    clean.restoredMedia = {};
    for (const [key, stamp] of Object.entries(restoredMedia)) {
      const [kind, id, ...extra] = key.split(":");
      if (!id || extra.length || !isAssetId(kind) || !isAssetId(id) || !revision(stamp) || stamp > rev) {
        throw new Error(`Invalid built-in media restore: ${key}.`);
      }
      clean.restoredMedia[key] = stamp;
    }
  }
  return clean;
}

export const builtinAssetRevision = (index: BuiltinIndex, id: string, kind: BuiltinKind = "textures") =>
  index[kind]?.[id]?.rev ?? (kind === "textures" ? index.restored[id] : index.restoredMedia?.[builtinKey(kind, id)]) ?? 0;

export function mergeBuiltinIndex<T extends BuiltinAsset>(index: BuiltinIndex, id: string, entry?: T, kind: BuiltinKind = "textures"): BuiltinIndex {
  const rev = index.rev + 1;
  const rows: Record<string, BuiltinAsset> = { ...index[kind] };
  // Keep the released texture-only restore table readable by phase 1 clients.
  const table = kind === "textures" ? "restored" : "restoredMedia";
  const restored = { ...index[table] };
  const key = builtinKey(kind, id);
  if (entry) {
    rows[id] = { ...entry, rev };
    delete restored[key];
  } else {
    delete rows[id];
    restored[key] = rev;
  }
  return { ...index, rev, [kind]: rows, [table]: restored };
}

export const newerThanRepo = <T extends BuiltinAsset>(entry: T | undefined, repo: BuiltinLedgerEntry): entry is T =>
  !!entry && time(entry.publishedAt) > time(repo.changedAt);

export function builtinSource<T extends BuiltinAsset>(
  repo: BuiltinLedgerEntry, indexRev: number, baked?: T & { baseHash: string }, index?: { rev: number; entry?: T },
) {
  const local = baked?.baseHash === repo.hash && newerThanRepo(baked, repo) ? baked : undefined;
  if (!index || index.rev < indexRev) return local ? { entry: local as T, local } : undefined;
  const entry = index.entry;
  if (!newerThanRepo(entry, repo)) return;
  if (baked && !local && entry.rev <= baked.rev) return;
  return { entry, local };
}

export function builtinTextureSource(id: string, repo: BuiltinLedgerEntry, snapshot: BuiltinSnapshot, index?: BuiltinIndex) {
  return builtinSource<BuiltinTexture>(repo, snapshot.indexRev, snapshot.textures[id], index && { rev: index.rev, entry: index.textures[id] });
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
