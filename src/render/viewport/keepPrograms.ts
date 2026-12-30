import type { WebGLRenderer } from "three";

/** More than this many are not kept: a deck needs some 150, and most are the same on the next. */
const MOST = 600;
const kept = new WeakSet<object>();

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
