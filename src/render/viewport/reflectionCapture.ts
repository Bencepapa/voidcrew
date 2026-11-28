import { CubeCamera, HalfFloatType, LinearFilter, LinearSRGBColorSpace, PMREMGenerator, UnsignedByteType, WebGLCubeRenderTarget, type Vector3, type Object3D, type PointLight, type Scene, type WebGLRenderer } from "three";
import type { LightGridUniforms } from "../lightGrid";
import { timeRoomCapture } from "./roomCaptureTiming";

export function captureEnvironment(
  renderer: WebGLRenderer,
  scene: Scene,
  origin: Vector3,
  faceSize = 32,
  keepCube = false,
  roomFilter?: PMREMGenerator,
) {
  const cube = new WebGLCubeRenderTarget(faceSize, {
    type: renderer.extensions.has("EXT_color_buffer_float") ? HalfFloatType : UnsignedByteType,
    colorSpace: LinearSRGBColorSpace,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: false,
  });
  const camera = new CubeCamera(0.04, 24, cube);
  camera.position.copy(origin);
  const target = renderer.getRenderTarget();
  const face = renderer.getActiveCubeFace();
  const mip = renderer.getActiveMipmapLevel();
  const autoClear = renderer.autoClear;
  const xr = renderer.xr.enabled;
  let pmrem: PMREMGenerator | undefined;
  let keep = false;
  try {
    renderer.autoClear = true;
    const finishFaces = timeRoomCapture("faces", faceSize);
    camera.update(renderer, scene);
    finishFaces?.();
    const finishFilter = timeRoomCapture("filter", faceSize);
    const filter = roomFilter ?? (pmrem = new PMREMGenerator(renderer));
    const filtered = filter.fromCubemap(cube.texture);
    finishFilter?.();
    keep = keepCube;
    return { target: filtered, cube: keep ? cube : undefined };
  } finally {
    renderer.autoClear = autoClear;
    renderer.xr.enabled = xr;
    renderer.setRenderTarget(target, face, mip);
    pmrem?.dispose();
    if (!keep) cube.dispose();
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
  keepCube = false,
  roomFilter?: PMREMGenerator,
) {
  const finishCapture = timeRoomCapture("total", faceSize);
  const intensity = headlamp.intensity;
  const reflection = lightGrid.reflectionStrength.value;
  const visibility = new Map<Object3D, boolean>();
  const doorPoses: { leaf: Object3D; position: Vector3; yaw: number }[] = [];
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
        const { open, openPos, closedPos, openYaw } = object.userData;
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
    return captureEnvironment(renderer, scene, origin, faceSize, keepCube, roomFilter);
  } finally {
    for (const [object, visible] of visibility) object.visible = visible;
    for (const { leaf, position, yaw } of doorPoses) {
      leaf.position.copy(position);
      leaf.rotation.y = yaw;
      leaf.updateMatrixWorld();
    }
    lightGrid.reflectionStrength.value = reflection;
    headlamp.intensity = intensity;
    finishCapture?.();
  }
}
