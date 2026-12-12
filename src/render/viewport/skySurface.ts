import * as THREE from "three";
import { cleanSkyGradient } from "../../game/skyGradient";
import { isSharedSkyId, skySource, STARFIELD_SKY } from "../../game/skyImage";
import type { GameMap } from "../../game/types";
import { onSharedImagesChanged, sharedImage } from "../sharedImages";
import { makeSkyGradientTexture, makeSkyMaterial } from "./sky";
import { getStarfield } from "../space";
import { createSkyHorizon } from "./skyHorizon";
import { createHorizonBand } from "./horizonBand";

interface SkySurfaceContext {
  map: GameMap;
  scene: THREE.Scene;
  loader: THREE.TextureLoader;
  bust: string;
  setWaterSky(texture: THREE.Texture): void;
  isDisposed(): boolean;
}

export function createSkySurface({ map, scene, loader, bust, setWaterSky, isDisposed }: SkySurfaceContext) {
  const band = createHorizonBand(loader, scene.fog?.color ?? new THREE.Color(0));
  // the open sky: walls and ceilings of the "sky" set are panes that show the
  // sky as seen from the camera. The horizon can use their same material inputs.
  let skyMat: THREE.ShaderMaterial | null = null;
  // (a shared sky's picture that is not registered yet: this stops waiting for it)
  let stopSkyWait: (() => void) | null = null;
  const skySurface = () => {
    if (!skyMat) {
      const gradient = cleanSkyGradient(map.textures?.skyGradient);
      const stars = !gradient && map.textures?.sky === STARFIELD_SKY;
      const material = makeSkyMaterial(band.uniforms, stars ? getStarfield() : undefined);
      skyMat = material;
      // A gradient wins over the image name.
      if (gradient) {
        const tex = makeSkyGradientTexture(gradient);
        (material.uniforms.map.value as THREE.Texture).dispose();
        material.uniforms.map.value = tex;
        material.uniforms.gradientMode.value = 1;
        setWaterSky(tex);
      }
      const name = gradient ? undefined : map.textures?.sky;
      if (name && !stars) {
        let requested: string | undefined;
        const loadSky = (url: string) => loader.load(
          url,
          (tex) => {
            if (isDisposed() || requested !== url) {
              tex.dispose();
              return;
            }
            tex.colorSpace = THREE.NoColorSpace;
            tex.wrapS = THREE.RepeatWrapping;
            (material.uniforms.map.value as THREE.Texture).dispose();
            material.uniforms.map.value = tex;
            setWaterSky(tex);
          },
          undefined,
          () => console.warn(`Sky "${name}" could not be loaded (${isSharedSkyId(name) ? "shared sky" : "public/skies/"})`),
        );
        // a built-in name is a file in public/skies/; a shared sky is its registered (or bundled) picture, which may
        // still be on its way: the starry sky shows till it is in (see game/skyImage.ts)
        const refresh = () => {
          const image = sharedImage(name);
          const source = skySource(name, import.meta.env.BASE_URL, bust, id => sharedImage(id)?.url);
          const url = image?.type === "sky" ? image.url : source.kind === "url" ? source.url : undefined;
          if (!isDisposed() && url && requested !== url) {
            requested = url;
            loadSky(url);
          }
        };
        stopSkyWait = onSharedImagesChanged(refresh);
        refresh();
      }
    }
    return skyMat;
  };

  const horizon = createSkyHorizon(scene, skySurface);

  // Unsubscribe before decals are disposed. The sky texture is released later.
  function stopWaiting() {
    stopSkyWait?.();
  }

  function dispose() {
    horizon.dispose();
    band.dispose();
    skyMat?.uniforms.map.value.dispose();
    skyMat?.dispose();
  }

  return {
    skySurface,
    setHorizon(enabled: boolean, current: GameMap, showBand: boolean) {
      band.set(current.horizonBand, current.timeOfDay, showBand);
      horizon.set(enabled);
    },
    isSkySurface: (material: THREE.Material | THREE.Material[]) => material === skyMat,
    getTexture: (): THREE.Texture | null => skyMat?.uniforms.map.value ?? null,
    stopWaiting, dispose,
  };
}
