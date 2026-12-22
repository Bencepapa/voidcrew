// Told when the files of a shared texture in TEXTURE_SETS change (see src/editor/textureLibrary.ts), so the game's
// scene, which reads the table once when it is built, can rebuild - but only when the map on screen uses one of them.
// `looks`: textures where only the tuning the scene reads live changed (normal strength, roughness, metalness).
type Listener = (ids: readonly string[], looks: readonly string[]) => void;
const listeners = new Set<Listener>();
export function onSharedTexturesChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export function sharedTexturesChanged(ids: readonly string[], looks: readonly string[] = []) {
  for (const listener of listeners) listener(ids, looks);
}
