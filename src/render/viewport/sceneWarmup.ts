import type { Camera, Object3D, Scene, Texture, WebGLRenderer } from "three";
import { profWork } from "./frameProfiler";
import { startWarmupCompilation, type WarmupCompilation, type WarmupOutput } from "./warmupCompilation";
import { needsWarmupUpload, warmupTextures } from "./warmupTextures";

type WarmupReport = {
  ms: number;
  compileMs: number;
  compileSubmitMs: number;
  compileLeadMs: number;
  uploadMs: number;
  earlyUploadMs: number;
  slices: number;
  sliceWaitMs: number;
  atlasMs: number;
  drawMs: number;
  programs: number;
  textures: number;
};

declare global {
  interface Window {
    __voidcrewWarmup?: WarmupReport;
  }
}

export function sceneWarmupEnabled() {
  return !import.meta.env.DEV || new URLSearchParams(location.search).get("noWarmup") !== "1";
}

const scheduler = (globalThis as { scheduler?: { yield(): Promise<void> } }).scheduler;
const yieldToBrowser = () => scheduler?.yield() ?? new Promise<void>(resolve => setTimeout(resolve, 0));
const LOADING_SLICE_MS = 48;

type WarmupOptions = {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: Camera;
  detachedProps: Iterable<Object3D>;
  variants?: readonly Object3D[];
  extraTextures: Iterable<Texture>;
  outputs?: readonly WarmupOutput[];
  earlyCompilation?: WarmupCompilation;
  earlyUploads?: { ms: number; uploaded: number };
  isDisposed: () => boolean;
  prepareAtlases?: () => Iterable<() => void>;
  draw: () => void;
};

export async function warmScene({
  renderer, scene, camera, detachedProps, variants = [], extraTextures, outputs = ["screen", "linear"],
  earlyCompilation, earlyUploads, isDisposed, prepareAtlases, draw,
}: WarmupOptions): Promise<WarmupReport> {
  const started = performance.now();
  let slices = 0;
  let sliceWaitMs = 0;
  let uploaded = earlyUploads?.uploaded ?? 0;
  let atlasMs = 0;
  let drawMs = 0;
  async function runWork<T>(items: Iterable<T>, work: (item: T) => void) {
    let sliceStart = performance.now();
    let activeMs = 0;
    for (const item of items) {
      if (isDisposed()) break;
      const now = performance.now();
      if (now - sliceStart >= LOADING_SLICE_MS) {
        activeMs += now - sliceStart;
        slices++;
        await yieldToBrowser();
        sliceStart = performance.now();
        sliceWaitMs += sliceStart - now;
        if (isDisposed()) break;
      }
      work(item);
    }
    return activeMs + performance.now() - sliceStart;
  }
  const detached = [...detachedProps].filter(prop => !prop.parent).concat(variants);
  const compilation = startWarmupCompilation(renderer, scene, camera, outputs, detached, isDisposed);
  const programs = earlyCompilation?.programs ?? compilation.programs;

  const textures = warmupTextures(renderer, [scene, ...detached], extraTextures);
  const [uploadMs, linkedAt, earlyLinkedAt] = await Promise.all([
    runWork(textures, texture => {
      if (!needsWarmupUpload(renderer, texture)) return;
      renderer.initTexture(texture);
      uploaded++;
    }),
    compilation.ready,
    earlyCompilation?.ready,
  ]);
  if (!isDisposed() && prepareAtlases) atlasMs = await runWork(prepareAtlases(), bake => bake());
  // compileAsync waits for linking where the extension is available. The
  // first uniform/attribute query also performs Three's first-use setup and
  // forces completion on drivers without the extension.
  const finalizeMs = await runWork(programs(), profWork("shaderCompile", program => {
    // skip programs released since they were listed (querying a deleted one is a GL error)
    if (program.program && renderer.info.programs?.includes(program)) program.getUniforms();
  }));
  const compileLeadMs = earlyCompilation ? compilation.start - earlyCompilation.start : 0;
  const earlyCompileMs = earlyCompilation && earlyLinkedAt !== undefined
    ? Math.min(earlyLinkedAt, compilation.start) - earlyCompilation.start : 0;
  const compileMs = earlyCompileMs + Math.max(linkedAt, earlyLinkedAt ?? 0) - compilation.start + finalizeMs;
  const compileSubmitMs = compilation.submitMs + (earlyCompilation?.submitMs ?? 0);
  if (!isDisposed()) {
    const drawStart = performance.now();
    draw();
    drawMs = performance.now() - drawStart;
  }
  return {
    ms: Math.round(performance.now() - started), compileMs: Math.round(compileMs),
    compileSubmitMs: Math.round(compileSubmitMs), compileLeadMs: Math.round(compileLeadMs),
    uploadMs: Math.round(uploadMs + (earlyUploads?.ms ?? 0)), earlyUploadMs: Math.round(earlyUploads?.ms ?? 0),
    slices, sliceWaitMs: Math.round(sliceWaitMs), atlasMs: Math.round(atlasMs),
    drawMs: Math.round(drawMs), programs: programs().length, textures: uploaded,
  };
}
