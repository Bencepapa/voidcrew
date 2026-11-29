import {
  DepthTexture, Frustum, HalfFloatType, Matrix4, Mesh, UnsignedByteType, Vector2, WebGLRenderTarget,
  type PerspectiveCamera, type Scene, type Texture, type WebGLRenderer,
} from "three";

export type PuddleSsrMode = "only" | "hybrid";

export const PUDDLE_SSR = `
uniform bool uPuddleSsrReady, uPuddleSsrOnly;
uniform sampler2D uPuddleSceneColor, uPuddleSceneDepth;
uniform mat4 uPuddleProjection;
uniform vec2 uPuddleClip;

bool puddleRayDepth(vec3 point, out vec2 uv, out float gap) {
  if (point.z >= -uPuddleClip.x) return false;
  vec4 clip = uPuddleProjection * vec4(point, 1.0);
  uv = clip.xy / clip.w * 0.5 + 0.5;
  if (any(lessThanEqual(uv, vec2(0.0))) || any(greaterThanEqual(uv, vec2(1.0)))) return false;
  float depth = texture2D(uPuddleSceneDepth, uv).r;
  float viewZ = uPuddleClip.x * uPuddleClip.y / ((uPuddleClip.y - uPuddleClip.x) * depth - uPuddleClip.y);
  gap = viewZ - point.z;
  return true;
}

vec4 screenReflection(vec3 origin, vec3 direction, float rayStart) {
  if (!uPuddleSsrReady) return vec4(0.0);
  float previousDistance = rayStart;
  float previousGap = -1.0;
  for (int i = 1; i <= 32; i++) {
    float f = float(i) / 32.0;
    float distance = rayStart + 9.0 * f * f;
    vec2 uv;
    float gap;
    if (!puddleRayDepth(origin + direction * distance, uv, gap)) break;
    if (gap > 0.0 && previousGap <= 0.0) {
      float lo = previousDistance, hi = distance;
      for (int j = 0; j < 4; j++) {
        float mid = (lo + hi) * 0.5;
        vec2 midUV;
        float midGap;
        if (!puddleRayDepth(origin + direction * mid, midUV, midGap)) return vec4(0.0);
        if (midGap > 0.0) { hi = mid; gap = midGap; uv = midUV; }
        else lo = mid;
      }
      // A depth discontinuity is an unreliable match, especially at screen edges.
      float edge = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
      float confidence = smoothstep(0.0, 0.085, edge) * (1.0 - smoothstep(6.0, 9.0, hi));
      confidence *= 1.0 - smoothstep(0.045, 0.17, gap);
      if (confidence > 0.0) return vec4(texture2D(uPuddleSceneColor, uv).rgb, confidence);
    }
    previousDistance = distance;
    previousGap = gap;
  }
  return vec4(0.0);
}

vec4 puddleScreenReflection(vec3 origin, vec3 direction) {
  return screenReflection(origin, direction, 0.025);
}`;

export function createPuddleSsr(mode: PuddleSsrMode) {
  let target: WebGLRenderTarget | undefined;
  const size = new Vector2();
  const viewProjection = new Matrix4();
  const frustum = new Frustum();
  const uniforms = {
    uPuddleSsrReady: { value: false },
    uPuddleSsrOnly: { value: mode === "only" },
    uPuddleSceneColor: { value: null as Texture | null },
    uPuddleSceneDepth: { value: null as Texture | null },
    uPuddleProjection: { value: new Matrix4() },
    uPuddleClip: { value: new Vector2() },
  };

  function prepare(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, puddles: Iterable<Mesh>, surfaces: Iterable<Mesh> = []) {
    uniforms.uPuddleSsrReady.value = false;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const isVisible = (mesh: Mesh) => {
      if (!mesh.visible || !mesh.parent?.visible || !mesh.layers.test(camera.layers)) return false;
      mesh.updateWorldMatrix(true, false);
      return !mesh.frustumCulled || frustum.intersectsObject(mesh);
    };
    const visible = [...puddles].filter(isVisible);
    if (!visible.length && !Array.from(surfaces).some(isVisible)) return;
    renderer.getDrawingBufferSize(size);
    const width = Math.max(1, Math.floor(size.x / 2));
    const height = Math.max(1, Math.floor(size.y / 2));
    if (!target) {
      const type = renderer.extensions.has("EXT_color_buffer_float") ? HalfFloatType : UnsignedByteType;
      target = new WebGLRenderTarget(width, height, { type, depthTexture: new DepthTexture(width, height) });
      uniforms.uPuddleSceneColor.value = target.texture;
      uniforms.uPuddleSceneDepth.value = target.depthTexture;
    } else if (width !== target.width || height !== target.height) target.setSize(width, height);

    const previous = renderer.getRenderTarget();
    const previousFace = renderer.getActiveCubeFace();
    const previousMip = renderer.getActiveMipmapLevel();
    const autoClear = renderer.autoClear;
    try {
      for (const mesh of visible) mesh.visible = false;
      renderer.autoClear = true;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      uniforms.uPuddleProjection.value.copy(camera.projectionMatrix);
      uniforms.uPuddleClip.value.set(camera.near, camera.far);
      uniforms.uPuddleSsrReady.value = true;
    } finally {
      for (const mesh of visible) mesh.visible = true;
      renderer.autoClear = autoClear;
      renderer.setRenderTarget(previous, previousFace, previousMip);
    }
  }

  return { uniforms, prepare, dispose() { target?.dispose(); } };
}
