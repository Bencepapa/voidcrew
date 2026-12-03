import { createHash } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  builtinFileHash, builtinIndexPath, builtinTextureSource, latestBuiltinRevision, parseBuiltinIndex,
  type BuiltinLedger, type BuiltinSnapshot,
} from "../src/game/builtinTextureIndex";

interface Source {
  listIndex(): Promise<{ name: string }[]>;
  get(path: string): Promise<Buffer>;
}

export async function pullBuiltinTextures(
  root: string, ledger: BuiltinLedger, previous: BuiltinSnapshot, source: Source, dryRun: boolean,
): Promise<BuiltinSnapshot> {
  const indexRev = latestBuiltinRevision(await source.listIndex());
  if (!indexRev || indexRev < previous.indexRev) return previous;
  const index = parseBuiltinIndex(JSON.parse((await source.get(builtinIndexPath(indexRev))).toString("utf8")), indexRev);
  const snapshot: BuiltinSnapshot = { indexRev, textures: {} };
  for (const [id, base] of Object.entries(ledger)) {
    const entry = builtinTextureSource(id, base, previous, index)?.entry;
    const baked = previous.textures[id];
    if (!entry) {
      if (baked) console.log(`${dryRun ? "Would remove" : "Removed"} the bundled built-in override for ${id}.`);
      continue;
    }
    snapshot.textures[id] = { ...entry, baseHash: base.hash };
    if (dryRun) {
      if (baked?.rev !== entry.rev) console.log(`Would bundle built-in texture ${id} (r${entry.rev}).`);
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
    if (baked?.rev !== entry.rev) console.log(`Bundled built-in texture ${id} (r${entry.rev}).`);
  }
  return snapshot;
}

export async function removeObsoleteBuiltinFiles(root: string, previous: BuiltinSnapshot, next: BuiltinSnapshot) {
  const paths = (snapshot: BuiltinSnapshot) => new Set(Object.values(snapshot.textures).flatMap(entry => Object.values(entry.files)));
  const kept = paths(next);
  for (const file of paths(previous)) {
    if (!kept.has(file) && /^builtin\/texture\/[a-z0-9][a-z0-9_-]*\/r[1-9]\d*\/[a-z]+-[0-9a-f]{64}\.png$/.test(file)) {
      await rm(join(root, "public", file), { force: true });
    }
  }
}
