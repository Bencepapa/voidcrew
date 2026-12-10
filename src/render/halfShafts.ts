// The shafts' slices drawn at half the size: many faint see-through layers over each other are what they cost, so a
// quarter of the pixels is most of it saved. It all happens inside the scene's own drawing, at the one mesh standing
// for them there: the depth of what is drawn so far is copied off, the slices are drawn into a small picture held
// against it, and that is added onto the scene. The slices add up as the screen's encoded colours do; a post-process's target holds linear
// ones, so there the scene is copied off too and put back with the shafts added in the same way: they look alike.
import * as THREE from "three";

const VERTEX = `
void main() {
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// each pixel takes the four small ones about it, those of a like depth: a shaft does not bleed over a nearer edge
const FRAGMENT = `
uniform sampler2D tShafts, tScene;
uniform float uOnto;
uniform highp sampler2D tDepth;
uniform vec2 uSize, uOrigin;
uniform float uNear, uFar;
float away(vec2 pixel) {
  float z = texture2D(tDepth, pixel / uSize).r;
  return uNear * uFar / (uFar - z * (uFar - uNear));
}
void main() {
  vec2 pixel = gl_FragCoord.xy - uOrigin;
  vec2 smallSize = floor(uSize * 0.5);
  vec2 at = pixel / uSize * smallSize - 0.5;
  vec2 base = floor(at), f = at - base;
  float here = away(pixel);
  vec3 sum = vec3(0.0);
  float weights = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 step = vec2(float(i - i / 2 * 2), float(i / 2));
    vec2 spot = clamp(base + step, vec2(0.0), smallSize - 1.0) + 0.5;
    vec2 near = mix(1.0 - f, f, step);
    float weight = (near.x * near.y + 0.001) / (0.001 + abs(away(spot / smallSize * uSize) - here) / here);
    sum += texture2D(tShafts, spot / smallSize).rgb * weight;
    weights += weight;
  }
  sum /= weights;
  if (uOnto < 0.5) {
    gl_FragColor = vec4(sum, 1.0);
    return;
  }
  if (max(sum.r, max(sum.g, sum.b)) <= 0.0) discard;
  vec4 scene = texture2D(tScene, pixel / uSize);
  vec3 encoded = sRGBTransferOETF(vec4(max(scene.rgb, 0.0), 1.0)).rgb;
  // (no brighter than the screen would show it, unless the scene was already; the alpha is the heat haze's)
  gl_FragColor = vec4(sRGBTransferEOTF(vec4(min(encoded + sum, max(encoded, vec3(1.0))), 1.0)).rgb, scene.a);
}`;

// what each slice material needs on top of its own: see the end of its fragment shader
export interface HalfUniforms {
  uSceneDepth: THREE.IUniform<THREE.Texture | null>;
  uHalfSize: THREE.IUniform<THREE.Vector2>;
}

export function createHalfShafts() {
  // the slices' own scene: drawn only from here
  const scene = new THREE.Scene();
  const small = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  // the copies of the depth, by what they were taken from
  const depths = new Map<string, THREE.WebGLRenderTarget>();
  const release = (target: THREE.WebGLRenderTarget) => {
    target.depthTexture?.dispose();
    target.dispose();
  };
  const uniforms: HalfUniforms = { uSceneDepth: { value: null }, uHalfSize: { value: new THREE.Vector2(1, 1) } };
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, depthTest: false, depthWrite: false,
    transparent: true, blending: THREE.AdditiveBlending,
    uniforms: { tShafts: { value: small.texture }, tDepth: { value: null }, tScene: { value: null }, uOnto: { value: 0 }, uSize: { value: new THREE.Vector2() },
      uOrigin: { value: new THREE.Vector2() }, uNear: { value: 0.1 }, uFar: { value: 100 } },
  });
  const geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  // (before the other see-through things)
  mesh.renderOrder = -1;
  const viewport = new THREE.Vector4(), clear = new THREE.Color();

  mesh.onBeforeRender = (renderer, main, camera) => {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const target = renderer.getRenderTarget();
    renderer.getCurrentViewport(viewport);
    const width = Math.max(2, viewport.z), height = Math.max(2, viewport.w);
    const from = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    const face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
    const autoClear = renderer.autoClear, alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    const copy = (into: THREE.WebGLRenderTarget) => {
      renderer.setRenderTarget(into);
      const to = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) as WebGLFramebuffer;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
      const blit = (bit: number) => gl.blitFramebuffer(viewport.x, viewport.y, viewport.x + width, viewport.y + height, 0, 0, width, height, bit, gl.NEAREST);
      // (apart: a depth that does not match fails the whole blit, and a colour left black paints the shafts black)
      if (from) blit(gl.COLOR_BUFFER_BIT);
      blit(gl.DEPTH_BUFFER_BIT);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, to);
    };
    // The copy must be of the very same kind of depth as what it is taken from, which the screen does not tell
    // truly: tried, once for each size and sort of target.
    const type = target?.texture.type ?? THREE.UnsignedByteType;
    // (targets alike in size and colour may still differ in their depth)
    const kind = `${width}x${height} ${from ? `${type} ${target?.stencilBuffer} ${target?.depthTexture?.type} ${target?.samples}` : "screen"}`;
    let held = depths.get(kind);
    if (held) copy(held);
    else {
      // (the likelier one first: the screen has had a stencil along with its depth, a target has none)
      const kinds = from ? [false, true] : [true, false];
      for (const stencil of kinds) {
        const texture = new THREE.DepthTexture(width, height, stencil ? THREE.UnsignedInt248Type : THREE.UnsignedIntType);
        if (stencil) texture.format = THREE.DepthStencilFormat;
        held = new THREE.WebGLRenderTarget(width, height, { depthTexture: texture, stencilBuffer: stencil, type });
        renderer.initRenderTarget(held);
        gl.getError();
        copy(held);
        if (stencil === kinds[1] || gl.getError() === gl.NO_ERROR) break;
        release(held);
      }
      depths.set(kind, held!);
    }
    const depth = held!;
    if (small.width !== width >> 1 || small.height !== height >> 1) small.setSize(width >> 1, height >> 1);
    uniforms.uSceneDepth.value = depth.depthTexture;
    uniforms.uHalfSize.value.set(small.width, small.height);
    scene.fog = (main as THREE.Scene).fog;
    renderer.autoClear = false;
    renderer.setRenderTarget(small);
    renderer.setClearColor(0, 0);
    renderer.clear(true, false, false);
    renderer.render(scene, camera);
    renderer.setRenderTarget(target, face, level);
    renderer.setClearColor(clear, alpha);
    renderer.autoClear = autoClear;
    const u = material.uniforms;
    u.tDepth.value = depth.depthTexture;
    u.tScene.value = depth.texture;
    u.uOnto.value = target ? 1 : 0;
    material.blending = target ? THREE.NoBlending : THREE.AdditiveBlending;
    u.uSize.value.set(width, height);
    u.uOrigin.value.set(viewport.x, viewport.y);
    u.uNear.value = (camera as THREE.PerspectiveCamera).near;
    u.uFar.value = (camera as THREE.PerspectiveCamera).far;
  };

  return {
    scene, mesh, uniforms,
    dispose() {
      depths.forEach(release);
      depths.clear();
      small.dispose();
      material.dispose();
      geometry.dispose();
    },
  };
}
