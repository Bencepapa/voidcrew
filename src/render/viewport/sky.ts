import { skyGradientStops, type SkyGradient } from "../../game/skyGradient";
import * as THREE from "three";
import { horizonBandGLSL, type createHorizonBand } from "./horizonBand";

// The sun in the sky, for the god rays to come from (see glowPass.ts): which way it stands and how brightly it is
// drawn (black: not at all). One for all sky panes; the post pipeline sets it every frame.
export const skySun = { direction: { value: new THREE.Vector3(0, 1, 0) }, color: { value: new THREE.Color(0) } };
// The sky panes' colours scaled (1: as painted): an outside view dims them towards dusk.
export const skyTint = { value: new THREE.Color(1, 1, 1) };
// A lightning flash lights the whole sky up white-blue for a moment (see lightning.ts): 0 none, 1 full.
export const skyFlash = { value: 0 };
// the lightning bolt (see lightning.ts / lightningBolt.ts): segment ends as unit directions toward the sky, `a.w` the
// segment's brightness; `count` segments in use; `intensity` 0 hides it. Drawn by the sky panes, so only where sky shows.
export const SKY_BOLT_SEGMENTS = 64;
export const skyBolt = {
  a: { value: Array.from({ length: SKY_BOLT_SEGMENTS }, () => new THREE.Vector4()) },
  b: { value: Array.from({ length: SKY_BOLT_SEGMENTS }, () => new THREE.Vector3()) },
  count: { value: 0 },
  intensity: { value: 0 },
};

// The starry sky behind open walls and ceilings (a map's "sky" texture set): a
// night gradient with a few hundred stars, drawn once as the scene's
// background (an equirectangular image, so it turns with the view and
// stays out of the fog and the far plane). Seeded, so it's the same sky
// every time.
function makeSkyTexture(): THREE.Texture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createLinearGradient(0, 0, 0, h);
  gradient.addColorStop(0, "#02030a");
  gradient.addColorStop(0.55, "#0a1230");
  gradient.addColorStop(1, "#16203f");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  let seed = 20240611;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 700; i++) {
    const x = Math.floor(random() * w);
    const y = Math.floor(random() * h * 0.85);
    const bright = 0.35 + random() * 0.65;
    const size = random() < 0.08 ? 2 : 1;
    ctx.fillStyle = `rgba(${Math.round(200 + 55 * random())}, ${Math.round(210 + 45 * random())}, 255, ${bright})`;
    ctx.fillRect(x, y, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  // (the shader below writes these values as they are: no color conversion)
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}

// A gradient sky needs no file: a narrow canvas, zenith at its top, horizon
// halfway down and the ground colour (when there is one) at its bottom.
export function makeSkyGradientTexture(spec: SkyGradient): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  for (const stop of skyGradientStops(spec)) gradient.addColorStop(stop.offset, stop.color);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// A panorama that goes all round: where its two edges meet, u jumps from 1 to 0, and the GPU, taking that for a whole
// picture in one step, would show its smallest mip there: a thin line of the picture's mean colour. The step is given
// without the jump.
export const panoramaGLSL = `
      vec4 panoramaTexel(sampler2D map, vec2 uv) {
        vec2 dx = dFdx(uv), dy = dFdy(uv);
        dx.x -= floor(dx.x + 0.5);
        dy.x -= floor(dy.x + 0.5);
        return textureGrad(map, uv, dx, dy);
      }
`;

// Shared by the panes, the horizon background, and the directional fog.
export const skyColorGLSL = `${panoramaGLSL}
      vec3 paintedSky(sampler2D map, float gradientMode, vec3 sunDirection, vec3 sunColor, vec3 tint, float flash, vec3 dir) {
        float elevation = asin(clamp(dir.y, -1.0, 1.0));
        // the image covers the upper hemisphere (horizon at its bottom edge);
        // a gradient's canvas also has room below the horizon for its ground colour
        float v = gradientMode > 0.5 ? elevation / 3.14159265 + 0.5 : clamp(elevation / 1.5707963, 0.0, 1.0);
        vec2 uv = vec2(atan(dir.z, dir.x) / 6.2831853 + 0.5, v);
        vec3 color = panoramaTexel(map, uv).rgb;
        if (gradientMode <= 0.5 && dir.y < 0.0) {
          color = textureLod(map, uv, 7.0 * smoothstep(0.0, 0.03, -dir.y)).rgb;
        }
        if (gradientMode > 0.5) {
          // the canvas colour is sRGB: undo the GPU's decode so the ramp shows its colours
          color = mix(color * 12.92, 1.055 * pow(color, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), color));
        }
        // (the colours so far are as the screen shows them: a post-process's target takes them linear)
        color = sRGBTransferEOTF(vec4(color, 1.0)).rgb * tint;
        // a disc with a narrow halo about it
        float near = max(dot(dir, sunDirection), 0.0);
        color += sunColor * (smoothstep(0.99935, 0.99965, near) + 0.08 * pow(near, 500.0));
        if (flash > 0.0) color = mix(color, vec3(0.78, 0.85, 1.0), flash * (0.55 + 0.35 * max(dir.y, 0.0)));
        return color;
      }
`;

// A pane of sky: it shows the sky image in the direction the camera looks
// through it, so panes next to each other join up and the sky stays far away
// whatever the pane's distance. Not lit, not fogged.
export function makeSkyMaterial(band: ReturnType<typeof createHorizonBand>["uniforms"], starfield?: THREE.CubeTexture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    defines: starfield ? { STARFIELD_SKY: 1 } : {},
    uniforms: { ...band, stars: { value: starfield }, map: { value: makeSkyTexture() }, gradientMode: { value: 0 }, sunDirection: skySun.direction, sunColor: skySun.color, tint: skyTint, flash: skyFlash, boltA: skyBolt.a, boltB: skyBolt.b, boltCount: skyBolt.count, boltIntensity: skyBolt.intensity },
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform sampler2D map;
      #ifdef STARFIELD_SKY
        uniform samplerCube stars;
      #endif
      uniform float gradientMode;
      uniform vec3 sunDirection, sunColor, tint;
      uniform float flash;
      uniform vec4 boltA[${SKY_BOLT_SEGMENTS}];
      uniform vec3 boltB[${SKY_BOLT_SEGMENTS}];
      uniform int boltCount;
      uniform float boltIntensity;
      varying vec3 vWorld;
      ${skyColorGLSL}
      ${horizonBandGLSL}
      void main() {
        vec3 dir = normalize(vWorld - cameraPosition);
        #ifdef STARFIELD_SKY
          vec3 color = textureCube(stars, vec3(-dir.x, dir.yz)).rgb;
        #else
          vec3 color = paintedSky(map, gradientMode, sunDirection, sunColor, tint, flash, dir);
        #endif
        if (boltIntensity > 0.0) {
          // the bolt: distance (in screen pixels) to the nearest segment - a core ~2 px wide and a faint glow
          float px = max(length(fwidth(dir)), 1e-5);
          float glow = 0.0;
          for (int i = 0; i < ${SKY_BOLT_SEGMENTS}; i++) {
            if (i >= boltCount) break;
            vec3 a = boltA[i].xyz, ab = boltB[i] - a;
            float h = clamp(dot(dir - a, ab) / max(dot(ab, ab), 1e-8), 0.0, 1.0);
            float d = length(dir - a - ab * h) / px;
            glow = max(glow, boltA[i].w * (step(d, 1.0) + 0.3 * exp(-d / 3.0)));
          }
          color += vec3(0.85, 0.92, 1.0) * glow * boltIntensity * 3.0;
        }
        gl_FragColor = vec4(compositeHorizonBand(color, dir, tint, flash), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
