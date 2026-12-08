import { CubeCamera, HalfFloatType, LinearFilter, LinearSRGBColorSpace, PMREMGenerator, UnsignedByteType, WebGLCubeRenderTarget, type Vector3, type Object3D, type PointLight, type Scene, type WebGLRenderer } from "three";
import type { LightGridUniforms } from "../lightGrid";
import { timeRoomCapture } from "./roomCaptureTiming";
import { preparePropShadowReflection } from "./propShadowBatch";

export function createReflectionCube(renderer: WebGLRenderer, faceSize: number) {
  return new WebGLCubeRenderTarget(faceSize, {
    type: renderer.extensions.has("EXT_color_buffer_float") ? HalfFloatType : UnsignedByteType,
    colorSpace: LinearSRGBColorSpace,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: false,
  });
}

export function withReflectionTarget<T>(renderer: WebGLRenderer, render: () => T): T {
  const target = renderer.getRenderTarget();
  const face = renderer.getActiveCubeFace();
  const mip = renderer.getActiveMipmapLevel();
  const autoClear = renderer.autoClear;
  const xr = renderer.xr.enabled;
  try {
    renderer.autoClear = true;
    renderer.xr.enabled = false;
    return render();
  } finally {
    renderer.autoClear = autoClear;
    renderer.xr.enabled = xr;
    renderer.setRenderTarget(target, face, mip);
  }
}

export function captureEnvironment(
  renderer: WebGLRenderer,
  scene: Scene,
  origin: Vector3,
  faceSize = 32,
  keepCube = false,
  roomFilter?: PMREMGenerator,
) {
  const cube = createReflectionCube(renderer, faceSize);
  const camera = new CubeCamera(0.04, 24, cube);
  camera.position.copy(origin);
  let pmrem: PMREMGenerator | undefined;
  let keep = false;
  try {
    return withReflectionTarget(renderer, () => {
      const finishFaces = timeRoomCapture("faces", faceSize);
      camera.update(renderer, scene);
      finishFaces?.();
      const finishFilter = timeRoomCapture("filter", faceSize);
      const filter = roomFilter ?? (pmrem = new PMREMGenerator(renderer));
      const filtered = filter.fromCubemap(cube.texture);
      finishFilter?.();
      keep = keepCube;
      return { target: filtered, cube: keep ? cube : undefined };
    });
  } finally {
    pmrem?.dispose();
    if (!keep) cube.dispose();
  }
}

export function withReflectionScene<T>(
  scene: Scene,
  surfaces: Iterable<Object3D>,
  headlamp: PointLight,
  lightGrid: LightGridUniforms,
  render: () => T,
  doorStates?: WeakMap<Object3D, boolean>,
): T {
  const intensity = headlamp.intensity;
  const reflection = lightGrid.reflectionStrength.value;
  const visibility = new Map<Object3D, boolean>();
  const doorPoses: { leaf: Object3D; position: Vector3; yaw: number }[] = [];
  let restorePropShadows: (() => void) | undefined;
  try {
    for (const surface of surfaces) {
      if (surface.visible || surface.userData.editHidden) continue;
      visibility.set(surface, false);
      surface.visible = true;
    }
    scene.traverse(object => {
      const { excludeFromReflectionCapture, prop, doorCell, editHidden } = object.userData;
      if (excludeFromReflectionCapture) {
        if (!visibility.has(object)) visibility.set(object, object.visible);
        object.visible = false;
      } else if (!object.visible && !editHidden && (prop || doorCell)) {
        // The main camera's sight mask is unrelated to what the probe can see.
        if (!visibility.has(object)) visibility.set(object, false);
        object.visible = true;
      }
      // Photograph the intended door pose even when its animation is slowed
      // or paused. One door must not block captures anywhere on the map.
      if (object.parent?.userData.doorCell && object.userData.openPos && object.userData.closedPos) {
        const { openPos, closedPos, openYaw } = object.userData;
        const open = doorStates?.get(object) ?? Boolean(object.userData.open);
        doorStates?.set(object, open);
        const position = open ? openPos : closedPos;
        const yaw = open ? openYaw : 0;
        if (!object.position.equals(position) || object.rotation.y !== yaw) {
          doorPoses.push({ leaf: object, position: object.position.clone(), yaw: object.rotation.y });
          object.position.copy(position);
          object.rotation.y = yaw;
        }
      }
    });
    headlamp.intensity = 0;
    lightGrid.reflectionStrength.value = 0;
    restorePropShadows = preparePropShadowReflection(scene);
    return render();
  } finally {
    for (const [object, visible] of visibility) object.visible = visible;
    for (const { leaf, position, yaw } of doorPoses) {
      leaf.position.copy(position);
      leaf.rotation.y = yaw;
      leaf.updateMatrixWorld();
    }
    lightGrid.reflectionStrength.value = reflection;
    headlamp.intensity = intensity;
    restorePropShadows?.();
  }
}

export function captureReflection(
  renderer: WebGLRenderer,
  scene: Scene,
  origin: Vector3,
  surfaces: Iterable<Object3D>,
  headlamp: PointLight,
  lightGrid: LightGridUniforms,
  faceSize = 32,
) {
  const finishCapture = timeRoomCapture("total", faceSize);
  try {
    return withReflectionScene(scene, surfaces, headlamp, lightGrid,
      () => captureEnvironment(renderer, scene, origin, faceSize));
  } finally {
    finishCapture?.();
  }
}
