import * as THREE from "three";
import type { GameMap } from "../../game/types";
import { onSharedImagesChanged, sharedImage } from "../sharedImages";

export const horizonBandGLSL = `
  uniform sampler2D bandMap[1];
  uniform vec4 bandProjection, bandAtmosphere;

  vec3 compositeHorizonBand(vec3 sky, vec3 dir, vec3 tint, float flash) {
    float horizontal = length(dir.xz);
    if (bandProjection.z == 0.0 || horizontal < 1e-4) return sky;
    float v = (dir.y / horizontal - bandProjection.x) * bandProjection.y;
    // North is -Z. Positive angles turn clockwise through east (+X).
    vec2 heading = vec2(-dir.z, dir.x);
    float u = (atan(heading.y, heading.x) / 6.28318530718 - bandProjection.w) * bandProjection.z;
    // Differentiate the direction, not atan across its branch cut. RepeatWrapping
    // handles filtering across both the panorama wrap and every tile boundary.
    vec2 tangent = vec2(-heading.y, heading.x) * bandProjection.z
      / (6.28318530718 * dot(heading, heading));
    vec2 dx = vec2(dot(tangent, dFdx(heading)), dFdx(v));
    vec2 dy = vec2(dot(tangent, dFdy(heading)), dFdy(v));
    if (v > 1.0) return sky;
    // Seen from high up, the ground ends below the horizon: the image's bottom row
    // reaches down from the band (transparent texels there still show the sky).
    if (v < 0.0) {
      dx.x = max(abs(dx.x), 0.05 * smoothstep(0.0, 0.05, -v));
      v = 0.0;
      dx.y = 0.0;
      dy.y = 0.0;
    }
    vec4 band = textureGrad(bandMap[0], vec2(u, v), dx, dy);
    vec3 rgb = band.rgb / max(band.a, 1e-5);
    vec3 color = sRGBTransferEOTF(vec4(rgb, 1.0)).rgb;
    color = mix(color, bandAtmosphere.rgb, 0.15) * tint * bandAtmosphere.w;
    color = mix(color, vec3(0.78, 0.85, 1.0), flash * (0.55 + 0.35 * max(dir.y, 0.0)));
    return mix(sky, color, band.a);
  }
`;

export function createHorizonBand(loader: THREE.TextureLoader, fogColor: THREE.Color) {
  const projection = new THREE.Vector4();
  const atmosphere = new THREE.Vector4();
  let texture: THREE.Texture | undefined;
  const uniforms = {
    bandMap: { value: { length: 1, get 0() { return texture; } } },
    bandProjection: { value: projection },
    bandAtmosphere: { value: atmosphere },
  };
  let image: string | undefined;
  let url: string | undefined;
  let request = 0;
  let unsubscribe: (() => void) | undefined;

  function refresh() {
    const next = image ? sharedImage(image)?.url : undefined;
    if (url === next) return;
    url = next;
    const token = ++request;
    texture?.dispose();
    texture = undefined;
    if (!url) return;
    const loading = loader.load(url, (loaded) => {
      if (token !== request) {
        loaded.dispose();
        return;
      }
      texture = loaded;
    }, undefined, (error) => {
      loading.dispose();
      if (token === request) console.warn("Horizon image could not be loaded", error);
    });
    loading.wrapS = THREE.RepeatWrapping;
    // Keep transparent texels from darkening silhouettes under mip filtering.
    // The shader unassociates the filtered sRGB sample before decoding it.
    loading.premultiplyAlpha = true;
  }

  return {
    uniforms,
    set(band: GameMap["horizonBand"], time: GameMap["timeOfDay"], visible: boolean) {
      if (band?.image !== image) {
        image = band?.image;
        if (image && !unsubscribe) unsubscribe = onSharedImagesChanged(refresh);
        if (!image && unsubscribe) {
          unsubscribe();
          unsubscribe = undefined;
        }
        refresh();
      }
      if (!band || !texture || !visible) {
        projection.z = 0;
        return;
      }
      const bottom = Math.tan(THREE.MathUtils.degToRad(band.offset));
      const top = Math.tan(THREE.MathUtils.degToRad(band.offset + band.height));
      const tiled = band.mode === "tiled";
      projection.set(bottom, 1 / (top - bottom), tiled ? band.repeats : 1, tiled ? 0 : band.rotation / 360);
      atmosphere.set(fogColor.r, fogColor.g, fogColor.b, time === "night" ? 0.08 : time === "dusk" ? 0.48 : 1);
    },
    dispose() {
      unsubscribe?.();
      image = undefined;
      refresh();
      projection.z = 0;
    },
  };
}
