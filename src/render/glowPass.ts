// Glow and god rays, on the scene's HDR picture. What is brighter than the threshold is taken at half the size and
// halved on and on (each smaller one added back over the larger: a wide soft glow for little work). The rays are that
// bright picture at a quarter size smeared towards where the sun stands on the screen, so the frames of the openings
// and whatever else is in the way cut dark stripes into them - and only while the sun's side is looked at.
import * as THREE from "three";
import { FullScreenQuad, Pass } from "three/addons/postprocessing/Pass.js";

const LEVELS = 5;

const VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const BRIGHT = `
uniform sampler2D tSource;
uniform vec2 uTexel;
uniform float uThreshold;
varying vec2 vUv;
void main() {
  vec3 c = 0.25 * (texture2D(tSource, vUv + uTexel * vec2(-0.5, -0.5)).rgb + texture2D(tSource, vUv + uTexel * vec2(0.5, -0.5)).rgb
    + texture2D(tSource, vUv + uTexel * vec2(-0.5, 0.5)).rgb + texture2D(tSource, vUv + uTexel * vec2(0.5, 0.5)).rgb);
  float most = max(c.r, max(c.g, c.b));
  // (what passes keeps its colour; one blazing spot is held back, or it would flicker as it moves)
  gl_FragColor = vec4(c * (max(0.0, most - uThreshold) / max(most, 1e-4)) * min(1.0, 6.0 / max(most, 1e-4)), 1.0);
}`;

const HALVE = `
uniform sampler2D tSource;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec3 c = 4.0 * texture2D(tSource, vUv).rgb;
  c += texture2D(tSource, vUv + uTexel).rgb + texture2D(tSource, vUv - uTexel).rgb;
  c += texture2D(tSource, vUv + vec2(uTexel.x, -uTexel.y)).rgb + texture2D(tSource, vUv + vec2(-uTexel.x, uTexel.y)).rgb;
  gl_FragColor = vec4(c / 8.0, 1.0);
}`;

const RAYS = `
uniform sampler2D tSource;
uniform vec2 uSun;
varying vec2 vUv;
void main() {
  const int STEPS = 32;
  vec2 way = (uSun - vUv) * (0.9 / float(STEPS));
  // (each pixel starts a little elsewhere along the way: fine grain instead of rings)
  vec2 at = vUv + way * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 sum = vec3(0.0);
  float weight = 1.0;
  for (int i = 0; i < STEPS; i++) {
    if (at.x > 0.0 && at.x < 1.0 && at.y > 0.0 && at.y < 1.0) sum += texture2D(tSource, at).rgb * weight;
    weight *= 0.95;
    at += way;
  }
  gl_FragColor = vec4(sum / 12.0, 1.0);
}`;

const JOIN = `
uniform sampler2D tSource, tGlow, tRays;
uniform float uGlow, uRays, uBlur, uAspect;
varying vec2 vUv;
// a story scene's blurred sight: a disk of samples, a second picture a little aside, the edges dim
vec4 seen() {
  vec4 here = texture2D(tSource, vUv);
  if (uBlur <= 0.0) return here;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 24; i++) {
    float r = sqrt((float(i) + 0.5) / 24.0) * 0.035 * uBlur;
    float a = float(i) * 2.39996;
    vec2 off = vec2(cos(a) / uAspect, sin(a)) * r;
    sum += texture2D(tSource, vUv + off + vec2(i < 12 ? 0.02 : -0.02, 0.0) * uBlur).rgb;
  }
  float edge = 1.0 - uBlur * smoothstep(0.2, 0.75, distance(vUv, vec2(0.5)));
  return vec4(sum / 24.0 * edge, here.a);
}
void main() {
  vec4 here = seen();
  gl_FragColor = vec4(here.rgb + texture2D(tGlow, vUv).rgb * uGlow / ${LEVELS.toFixed(1)} + texture2D(tRays, vUv).rgb * uRays, here.a);
}`;

const shader = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, add = false) => new THREE.ShaderMaterial({
  vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false,
  ...(add ? { transparent: true, blending: THREE.AdditiveBlending, premultipliedAlpha: true } : { blending: THREE.NoBlending }),
});

export class GlowPass extends Pass {
  glow = 0;
  threshold = 1;
  rays = 0;
  blur = 0;
  // where the sun stands on the screen (0..1 across and up; may be outside it)
  readonly sun = new THREE.Vector2(0.5, 0.5);
  private readonly levels = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  private readonly streaks = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private readonly bright = shader(BRIGHT, { tSource: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 1 } });
  private readonly halve = shader(HALVE, { tSource: { value: null }, uTexel: { value: new THREE.Vector2() } });
  private readonly grow = shader(HALVE, { tSource: { value: null }, uTexel: { value: new THREE.Vector2() } }, true);
  private readonly smear = shader(RAYS, { tSource: { value: null }, uSun: { value: this.sun } });
  private readonly join = shader(JOIN, { tSource: { value: null }, tGlow: { value: null }, tRays: { value: null }, uGlow: { value: 0 }, uRays: { value: 0 }, uBlur: { value: 0 }, uAspect: { value: 1 } });
  private readonly quad = new FullScreenQuad();

  override setSize(width: number, height: number) {
    this.levels.forEach((target, i) => target.setSize(Math.max(1, width >> (i + 1)), Math.max(1, height >> (i + 1))));
    this.streaks.setSize(Math.max(1, width >> 2), Math.max(1, height >> 2));
  }

  override render(renderer: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    const draw = (material: THREE.ShaderMaterial, into: THREE.WebGLRenderTarget | null) => {
      this.quad.material = material;
      renderer.setRenderTarget(into);
      this.quad.render(renderer);
    };
    const from = (material: THREE.ShaderMaterial, source: THREE.WebGLRenderTarget) => {
      material.uniforms.tSource.value = source.texture;
      material.uniforms.uTexel.value.set(1 / source.width, 1 / source.height);
    };
    const autoClear = renderer.autoClear;
    from(this.bright, read);
    this.bright.uniforms.uThreshold.value = this.threshold;
    draw(this.bright, this.levels[0]);
    for (let i = 1; i < LEVELS; i++) {
      from(this.halve, this.levels[i - 1]);
      draw(this.halve, this.levels[i]);
    }
    // (the rays before the smaller levels are added back: of the sharp bright picture)
    if (this.rays > 0) {
      this.smear.uniforms.tSource.value = this.levels[1].texture;
      draw(this.smear, this.streaks);
    }
    if (this.glow > 0) {
      renderer.autoClear = false;
      for (let i = LEVELS - 1; i > 0; i--) {
        from(this.grow, this.levels[i]);
        draw(this.grow, this.levels[i - 1]);
      }
      renderer.autoClear = autoClear;
    }
    const u = this.join.uniforms;
    u.tSource.value = read.texture;
    u.tGlow.value = this.levels[0].texture;
    u.tRays.value = this.streaks.texture;
    u.uGlow.value = this.glow;
    u.uRays.value = this.rays;
    u.uBlur.value = this.blur;
    u.uAspect.value = read.width / read.height;
    draw(this.join, this.renderToScreen ? null : write);
  }

  override dispose() {
    for (const target of [...this.levels, this.streaks]) target.dispose();
    for (const material of [this.bright, this.halve, this.grow, this.smear, this.join]) material.dispose();
    this.quad.dispose();
  }
}
