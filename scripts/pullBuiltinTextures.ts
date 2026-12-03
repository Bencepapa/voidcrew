import { BUILTIN_KINDS, builtinKey, type BuiltinAsset, type BuiltinKind } from "../src/game/builtinMediaIndex";
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  builtinFileHash, builtinIndexPath, builtinSource, latestBuiltinRevision, parseBuiltinIndex,
  type BuiltinLedger, type BuiltinSnapshot,
} from "../src/game/builtinTextureIndex";

interface Source {
  listIndex(): Promise<{ name: string }[]>;
  get(path: string): Promise<Buffer>;
}

export async function pullBuiltinAssets(
  root: string, ledger: BuiltinLedger, previous: BuiltinSnapshot, source: Source, dryRun: boolean,
): Promise<BuiltinSnapshot> {
  const indexRev = latestBuiltinRevision(await source.listIndex());
  if (!indexRev || indexRev < previous.indexRev) return previous;
  const index = parseBuiltinIndex(JSON.parse((await source.get(builtinIndexPath(indexRev))).toString("utf8")), indexRev);
  const snapshot: BuiltinSnapshot = { indexRev, textures: {} };
  async function sync<T extends BuiltinAsset>(
    kind: BuiltinKind, current?: Record<string, T>, bundled?: Record<string, T & { baseHash: string }>,
  ) {
    const rows: Record<string, T & { baseHash: string }> = {};
    for (const id of new Set([...Object.keys(current ?? {}), ...Object.keys(bundled ?? {})])) {
      const base = ledger[builtinKey(kind, id)];
      const baked = bundled?.[id];
      const entry = base && builtinSource(base, previous.indexRev, baked, { rev: indexRev, entry: current?.[id] })?.entry;
      if (!entry) {
        if (baked) console.log(`${dryRun ? "Would remove" : "Removed"} the bundled built-in override for ${id}.`);
        continue;
      }
      rows[id] = { ...entry, baseHash: base.hash };
      if (dryRun) {
        if (baked?.rev !== entry.rev) console.log(`Would bundle built-in ${kind.slice(0, -1)} ${id} (r${entry.rev}).`);
        continue;
      }
      for (const file of Object.values(entry.files)) {
        const target = join(root, "public", file);
        const hash = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
        const expected = builtinFileHash(file);
        const existing = await readFile(target).catch(error => {
          if (error.code !== "ENOENT") throw error;
        });
        if (existing && hash(existing) === expected) continue;
        const bytes = await source.get(file);
        if (hash(bytes) !== expected) throw new Error(`Invalid contents for ${file}.`);
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target + ".tmp", bytes);
        await rename(target + ".tmp", target);
      }
      if (baked?.rev !== entry.rev) console.log(`Bundled built-in ${kind.slice(0, -1)} ${id} (r${entry.rev}).`);
    }
    return rows;
  }
  snapshot.textures = await sync("textures", index.textures, previous.textures);
  if (index.images || previous.images) snapshot.images = await sync("images", index.images, previous.images);
  if (index.sounds || previous.sounds) snapshot.sounds = await sync("sounds", index.sounds, previous.sounds);
  if (index.props || previous.props) snapshot.props = await sync("props", index.props, previous.props);
  if (index.actors || previous.actors) snapshot.actors = await sync("actors", index.actors, previous.actors);
  return snapshot;
}

export const pullBuiltinTextures = pullBuiltinAssets;

export async function removeObsoleteBuiltinFiles(root: string, previous: BuiltinSnapshot, next: BuiltinSnapshot) {
  const paths = (snapshot: BuiltinSnapshot) => new Set(BUILTIN_KINDS.flatMap(kind => Object.values(snapshot[kind] ?? {}).flatMap(entry => Object.values(entry.files))));
  const kept = paths(next);
  for (const file of paths(previous)) {
    if (!kept.has(file) && /^builtin\/(?:texture|image|sound|actor)\/[a-z0-9][a-z0-9_-]*\/r[1-9]\d*\/[a-z]+-[0-9a-f]{64}\.(?:png|mp3|wav|ogg)$/.test(file)) {
      await rm(join(root, "public", file), { force: true });
    }
  }
}
