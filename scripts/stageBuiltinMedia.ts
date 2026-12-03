import { builtinKey, type BuiltinAsset, type BuiltinKind } from "../src/game/builtinMediaIndex";
import { builtinSource, type BuiltinLedger, type BuiltinSnapshot } from "../src/game/builtinTextureIndex";
import type { Ref } from "./releaseClosure";

export function activeBuiltinOverlays(snapshot: BuiltinSnapshot | undefined, ledger: BuiltinLedger) {
  function active<T extends BuiltinAsset>(kind: BuiltinKind, entries?: Record<string, T & { baseHash: string }>) {
    return Object.fromEntries(Object.entries(entries ?? {}).filter(([id, entry]) => {
      const base = ledger[builtinKey(kind, id)];
      return base && builtinSource(base, snapshot!.indexRev, entry);
    }));
  }
  return {
    textures: active("textures", snapshot?.textures),
    images: active("images", snapshot?.images),
    sounds: active("sounds", snapshot?.sounds),
    props: active("props", snapshot?.props),
    actors: active("actors", snapshot?.actors),
  };
}

export function builtinImageRef(id: string, entry: { type?: unknown; purpose?: unknown }): Ref {
  if (entry.type === "item") return { kind: "texture", id: "item_" + id, depth: true };
  if (entry.type === "portrait" && entry.purpose !== "portrait") return { kind: "image", id };
  return { kind: typeof entry.type === "string" ? entry.type : "image", id };
}
