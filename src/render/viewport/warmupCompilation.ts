import { Group, WebGLRenderTarget, type Camera, type Object3D, type Scene, type WebGLRenderer } from "three";

export type WarmupOutput = "screen" | "linear";
export type WarmupCompilation = ReturnType<typeof startWarmupCompilation>;

export function startWarmupCompilation(
  renderer: WebGLRenderer, scene: Scene, camera: Camera, outputs: readonly WarmupOutput[],
  detached: readonly Object3D[], isDisposed: () => boolean, root: Object3D = scene,
) {
  const start = performance.now();
  const initialPrograms = new Set(renderer.info.programs);
  const target = outputs.includes("linear") ? new WebGLRenderTarget(1, 1) : null;
  const previous = renderer.getRenderTarget();
  const face = renderer.getActiveCubeFace();
  const mip = renderer.getActiveMipmapLevel();
  let pending: Promise<Object3D>[];
  try {
    for (const prop of detached) root.add(prop);
    pending = outputs.map(async output => {
      renderer.setRenderTarget(output === "linear" ? target : null);
      // Three traverses every drawable, including culled meshes and inactive
      // LODs, and deduplicates programs by its exact cache key.
      return renderer.compileAsync(root, camera, scene);
    });
  } finally {
    for (const prop of detached) root.remove(prop);
    renderer.setRenderTarget(previous, face, mip);
    target?.dispose();
  }
  const submitMs = performance.now() - start;
  const programs = () => (renderer.info.programs ?? []).filter(program => !initialPrograms.has(program));
  const outstanding = new Set(programs());
  const ready = Promise.all(pending).then(async () => {
    // Three polls each material's current program. A second pass or a
    // double-sided material can replace it before every variant is ready.
    while (outstanding.size && !isDisposed()) {
      // a program released meanwhile (material disposed, map swapped) must not be
      // queried: GL reports "Program object expected" for a deleted program
      const live = new Set(renderer.info.programs ?? []);
      for (const program of outstanding) {
        const status = program as typeof program & { isReady?: () => boolean };
        if (!live.has(program) || !status.program || (status.isReady?.() ?? true)) outstanding.delete(program);
      }
      if (outstanding.size) await new Promise<void>(resolve => setTimeout(resolve, 10));
    }
    return performance.now();
  });
  return { start, submitMs, programs, ready };
}

export function startEarlyWarmupCompilation(
  renderer: WebGLRenderer, scene: Scene, camera: Camera, outputs: readonly WarmupOutput[],
  detached: readonly Object3D[], isDisposed: () => boolean,
) {
  const first = startWarmupCompilation(renderer, scene, camera, outputs, detached, isDisposed);
  const batches = [first];
  const queue: Object3D[] = [];
  let scheduled: ReturnType<typeof setTimeout> | undefined;
  let finished = false;
  function watch(batch: WarmupCompilation) {
    // The final warmup handles failures. The map can be disposed before then.
    void batch.ready.catch(() => {});
  }
  watch(first);
  return {
    include(model: Object3D) {
      if (finished || isDisposed()) return;
      queue.push(model);
      if (scheduled !== undefined) return;
      scheduled = setTimeout(() => {
        scheduled = undefined;
        if (isDisposed()) return;
        // Model instances share their templates' materials and geometry.
        // Batch templates that finish together and link while other builds run.
        const batch = startWarmupCompilation(renderer, scene, camera, outputs, queue.splice(0), isDisposed, new Group());
        batches.push(batch);
        watch(batch);
      }, 32);
    },
    finish(): WarmupCompilation {
      finished = true;
      clearTimeout(scheduled);
      queue.length = 0;
      return {
        ...first,
        submitMs: batches.reduce((ms, batch) => ms + batch.submitMs, 0),
        ready: Promise.all(batches.map(batch => batch.ready)).then(times => Math.max(...times)),
      };
    },
  };
}
