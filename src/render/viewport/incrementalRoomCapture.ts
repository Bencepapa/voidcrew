import { Camera, CubeCamera, type Object3D, type PMREMGenerator, type PointLight, type Scene, type Vector3, type WebGLRenderer, type WebGLRenderTarget } from "three";
import type { LightGridUniforms } from "../lightGrid";
import { createReflectionCube, withReflectionScene, withReflectionTarget } from "./reflectionCapture";
import { timeRoomCapture } from "./roomCaptureTiming";
import { startRoomShaderPrecompile } from "./roomShaderPrecompile";
import { precompileRoomFilter } from "./roomFilterPrecompile";
import { profWork } from "./frameProfiler";

const MAX_PRECOMPILE_WAIT_MS = 5000;
type PreparePresentation = (texture: WebGLRenderTarget["texture"]) => ReturnType<typeof startRoomShaderPrecompile>;

export function createIncrementalRoomCapture(renderer: WebGLRenderer, origin: Vector3, size: number, precompile = false, deferPublication = true, prepareFilter = true) {
  const finishCapture = timeRoomCapture("total", size);
  const cube = createReflectionCube(renderer, size);
  const camera = new CubeCamera(0.04, 24, cube);
  camera.position.copy(origin);
  camera.coordinateSystem = renderer.coordinateSystem;
  camera.updateCoordinateSystem();
  camera.updateMatrixWorld(true);
  const doorStates = new WeakMap<Object3D, boolean>();
  let face = 0;
  let precompilePending: ReturnType<typeof startRoomShaderPrecompile>;
  let finishPrecompileWait: ReturnType<typeof timeRoomCapture>;
  let precompileDeadline = 0;
  let filtered: WebGLRenderTarget | undefined;
  let presentationPending: ReturnType<PreparePresentation>;
  let presentationDeadline = 0;
  let filterPending: ReturnType<typeof precompileRoomFilter>;

  function publish(target: WebGLRenderTarget) {
    filtered = undefined;
    finishCapture?.();
    return { target, cube };
  }

  const step = profWork("roomCapture", (scene: Scene, surfaces: Iterable<Object3D>, headlamp: PointLight, grid: LightGridUniforms, filter: PMREMGenerator, preparePresentation?: PreparePresentation) => {
    if (filtered) {
      if (preparePresentation && !presentationDeadline) {
        const finish = timeRoomCapture("presentation-compile", size);
        presentationPending = preparePresentation(filtered.texture);
        finish?.({ programsAdded: presentationPending?.programs ?? 0 });
        presentationDeadline = performance.now() + MAX_PRECOMPILE_WAIT_MS;
      }
      if (presentationPending && performance.now() < presentationDeadline && !presentationPending.ready()) return;
      return publish(filtered);
    }
    if (precompile) {
      precompile = false;
      const finish = timeRoomCapture("precompile-submit", size);
      try {
        precompilePending = withReflectionScene(scene, surfaces, headlamp, grid, () => withReflectionTarget(renderer, () => {
          renderer.setRenderTarget(cube, 0);
          return startRoomShaderPrecompile(renderer, scene, camera);
        }), doorStates);
      } catch (error) {
        console.warn("Room shader preparation failed:", error);
      }
      finish?.({ programsAdded: precompilePending?.programs ?? 0 });
      if (precompilePending) {
        finishPrecompileWait = timeRoomCapture("precompile-wait", size);
        precompileDeadline = performance.now() + MAX_PRECOMPILE_WAIT_MS;
        return;
      }
    }
    if (precompilePending) {
      if (performance.now() < precompileDeadline && !precompilePending.ready()) return;
      finishPrecompileWait?.();
      precompilePending = undefined;
    }
    if (prepareFilter) {
      prepareFilter = false;
      const finish = timeRoomCapture("filter-compile", size);
      try {
        filterPending = precompileRoomFilter(renderer, filter, size);
      } catch (error) {
        console.warn("Room filter preparation failed:", error);
      }
      finish?.({ programsAdded: filterPending?.programs ?? 0 });
      if (filterPending?.programs) return;
    }
    const side = camera.children[face];
    if (side instanceof Camera) {
      const finish = timeRoomCapture("face", size);
      const programsBefore = finish ? renderer.info.programs?.length ?? 0 : 0;
      withReflectionScene(scene, surfaces, headlamp, grid, () => withReflectionTarget(renderer, () => {
        renderer.setRenderTarget(cube, face);
        renderer.render(scene, side);
      }), doorStates);
      finish?.({ face, programsAdded: (renderer.info.programs?.length ?? 0) - programsBefore });
      face++;
      return;
    }

    if (filterPending && !filterPending.ready()) return;
    const finishFilter = timeRoomCapture("filter", size);
    cube.texture.needsPMREMUpdate = true;
    const target = withReflectionTarget(renderer, () => filter.fromCubemap(cube.texture));
    finishFilter?.();
    if (!deferPublication) return publish(target);
    // Keep using the previous texture on the frame that runs PMREM.
    filtered = target;
  });

  return { step, dispose() { filtered?.dispose(); cube.dispose(); } };
}
