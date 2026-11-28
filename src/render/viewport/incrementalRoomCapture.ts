import { Camera, CubeCamera, type Object3D, type PMREMGenerator, type PointLight, type Scene, type Vector3, type WebGLRenderer } from "three";
import type { LightGridUniforms } from "../lightGrid";
import { createReflectionCube, withReflectionScene, withReflectionTarget } from "./reflectionCapture";
import { timeRoomCapture } from "./roomCaptureTiming";

export function createIncrementalRoomCapture(renderer: WebGLRenderer, origin: Vector3, size: number) {
  const finishCapture = timeRoomCapture("total", size);
  const cube = createReflectionCube(renderer, size);
  const camera = new CubeCamera(0.04, 24, cube);
  camera.position.copy(origin);
  camera.coordinateSystem = renderer.coordinateSystem;
  camera.updateCoordinateSystem();
  camera.updateMatrixWorld(true);
  const doorStates = new WeakMap<Object3D, boolean>();
  let face = 0;

  function step(scene: Scene, surfaces: Iterable<Object3D>, headlamp: PointLight, grid: LightGridUniforms, filter: PMREMGenerator) {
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

    const finishFilter = timeRoomCapture("filter", size);
    cube.texture.needsPMREMUpdate = true;
    const target = withReflectionTarget(renderer, () => filter.fromCubemap(cube.texture));
    finishFilter?.();
    finishCapture?.();
    return { target, cube };
  }

  return { step, dispose() { cube.dispose(); } };
}
