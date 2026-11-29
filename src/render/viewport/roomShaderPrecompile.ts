import { Camera, Frustum, Group, Matrix4, type CubeCamera, type Object3D, type Scene, type WebGLRenderer } from "three";

export function precompileReflectionMaterials(renderer: WebGLRenderer, scene: Scene, camera: Camera, visible: Object3D[]) {
  if (!visible.length) return;
  const drawables = new Group();
  drawables.traverse = callback => { visible.forEach(callback); };
  return trackShaderCompilation(renderer, () => renderer.compile(drawables, camera, scene));
}

export function trackShaderCompilation(renderer: WebGLRenderer, submit: () => void) {
  const gl = renderer.getContext();
  const extension = gl.getExtension("KHR_parallel_shader_compile");
  if (!extension) return;
  const previous = new Set(renderer.info.programs);
  submit();
  const programs = (renderer.info.programs ?? [])
    .filter(program => !previous.has(program))
    .map(program => program.program as WebGLProgram);
  return {
    programs: programs.length,
    ready: () => gl.isContextLost() || programs.every(program =>
      !gl.isProgram(program) || gl.getProgramParameter(program, extension.COMPLETION_STATUS_KHR)),
  };
}

export function startRoomShaderPrecompile(renderer: WebGLRenderer, scene: Scene, camera: CubeCamera) {
  const side = camera.children[0];
  if (!renderer.getContext().getExtension("KHR_parallel_shader_compile") || !(side instanceof Camera)) return;

  const projection = new Matrix4();
  const frustums = camera.children.flatMap(view => view instanceof Camera
    ? [new Frustum().setFromProjectionMatrix(projection.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse))]
    : []);
  scene.updateMatrixWorld();
  const visible: Object3D[] = [];
  scene.traverseVisible(object => {
    if (object.layers.test(side.layers) && "geometry" in object &&
      (!object.frustumCulled || frustums.some(frustum => frustum.intersectsObject(object)))) visible.push(object);
  });

  // Use the capture's materials without reparenting objects or changing the scene lights.
  return precompileReflectionMaterials(renderer, scene, side, visible);
}
