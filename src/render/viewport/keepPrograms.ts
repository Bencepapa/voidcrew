import type { Object3D, ShaderMaterial, WebGLRenderer } from "three";

/** More than this many are not kept: a deck needs some 150, and most are the same on the next. */
const MOST = 600;
const kept = new WeakSet<object>();
const heldSources = new WeakMap<object, Set<string>>();

/**
 * three throws a compiled shader away with the last material that uses it. A map that goes takes all of its materials along, and
 * the next one compiles nearly the same shaders again. Called before a map goes, this keeps them for as long as the renderer lives.
 */
export function keepPrograms(renderer: Pick<WebGLRenderer, "info">) {
  const programs = renderer.info.programs ?? [];
  if (programs.length > MOST) return;
  for (const program of programs as unknown as { usedTimes: number }[]) {
    if (kept.has(program)) continue;
    kept.add(program);
    program.usedTimes++;
  }
}

/**
 * A hand-written shader (ShaderMaterial) needs more: three knows its source by a number that it forgets with the last material that has
 * it, and then the kept program is not found again. So one material of each source is never let go. Called, like keepPrograms, before the
 * map goes: `roots` are what holds the map's materials, `more` those that hang on no object (the passes over the picture).
 */
export function keepShaderSources(renderer: object, roots: readonly Object3D[], more: readonly ShaderMaterial[] = []) {
  let held = heldSources.get(renderer);
  if (!held) heldSources.set(renderer, held = new Set());
  const sources = held;
  const keep = (material: ShaderMaterial) => {
    const source = material.vertexShader + material.fragmentShader;
    // (one never drawn has no number to lose)
    const drawn = !!(material as unknown as { _listeners?: { dispose?: unknown[] } })._listeners?.dispose?.length;
    if (!drawn || sources.has(source) || sources.size >= MOST) return;
    sources.add(source);
    // (what it was drawn with goes all the same: only the material stays)
    material.dispose = () => queueMicrotask(() => { material.uniforms = {}; });
  };
  for (const root of roots) root.traverse(object => {
    const { material } = object as Object3D & { material?: unknown };
    for (const one of Array.isArray(material) ? material : [material]) if ((one as ShaderMaterial | undefined)?.isShaderMaterial) keep(one as ShaderMaterial);
  });
  for (const material of more) keep(material);
}
