import * as THREE from "three";
import { ITEM_TYPES } from "../../game/items";
import { useLightGrid, type LightGridUniforms } from "../lightGrid";
import { pickupTexture, sharedImage } from "../sharedImages";
import { isTextureSetId, TEXTURE_SETS, textureFolder } from "../textureSets";
import { textureTuning } from "../textureTuning";
import { ITEM_GLOW, ITEM_HEIGHT } from "./loot";
import type { ViewportSettings } from "./settings";

export type AttachmentMaterialDeps = {
  wallHeight: number;
  settingsRef: { readonly current: ViewportSettings };
  lightGrid: LightGridUniforms;
  kitTexture: (url: string) => THREE.Texture;
  busted: (url: string) => string;
  markSprite: (mat: THREE.MeshStandardMaterial, normal: number, normalMap: THREE.Texture) => void;
};

/** What an attachment shows: a texture-set sprite, or an item's pickup picture. */
export interface AttachmentArtRef {
  id: string;
  sprite?: string;
  item?: string;
  pickup?: string | null;
}

export interface AttachmentArt {
  material: THREE.MeshStandardMaterial;
  // Unscaled size in world units (the picture's own aspect).
  w: number;
  h: number;
}

// The material recipe shared by billboard (prop) and actor attachments:
// the sprite's texture set or the item's pickup picture, its normal map,
// the item glow, alpha-tested, lit by the light grid. Each call makes a new
// material (a billboard's attachment gets its parent's shader uniforms);
// the pictures are loaded once.
export function createAttachmentMaterials(deps: AttachmentMaterialDeps) {
  const { wallHeight, settingsRef, lightGrid, kitTexture, busted, markSprite } = deps;
  const loader = new THREE.TextureLoader();
  const diffuseMaps = new Map<string, Promise<THREE.Texture | undefined>>();
  const materials: THREE.MeshStandardMaterial[] = [];
  let disposed = false;

  function loadDiffuse(url: string) {
    let pending = diffuseMaps.get(url);
    if (!pending) {
      pending = loader.loadAsync(url).then(texture => {
        if (disposed) {
          texture.dispose();
          return;
        }
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.magFilter = THREE.NearestFilter;
        return texture;
      }, () => {
        console.warn("Missing attachment image:", url);
        return undefined;
      });
      diffuseMaps.set(url, pending);
    }
    return pending;
  }

  async function build(sprite: string | undefined, item: string | undefined): Promise<AttachmentArt | undefined> {
    const pickup = !sprite && item ? sharedImage(item) : undefined;
    const paths = sprite
      ? isTextureSetId(sprite) && Object.hasOwn(TEXTURE_SETS, sprite) ? TEXTURE_SETS[sprite] : textureFolder(sprite)
      : pickupTexture(item!);
    const diffuse = await loadDiffuse(busted(paths.diffuse));
    if (!diffuse || disposed) return;

    const height = sprite ? 0.2 * wallHeight : pickup?.pickup?.height ?? ITEM_HEIGHT;
    const { width, height: imageHeight } = diffuse.image as HTMLImageElement;
    const tune = sprite ? textureTuning(sprite) : undefined;
    const normalMap = kitTexture(busted(paths.normal));
    normalMap.magFilter = THREE.NearestFilter;
    const glow = sprite ? 0 : pickup?.pickup?.glow ?? ITEM_GLOW;
    const material = new THREE.MeshStandardMaterial({
      map: diffuse,
      normalMap,
      alphaTest: 0.5,
      roughness: Math.min(1, 0.85 * (tune?.rough ?? 1)),
      metalness: Math.min(1, 0.02 * (tune?.metal ?? 1)),
      side: THREE.DoubleSide,
      ...(glow ? { emissive: 0xffffff, emissiveMap: diffuse, emissiveIntensity: glow } : {}),
    });
    const normal = settingsRef.current.normalStrength * (tune?.normal ?? 1);
    material.normalScale.set(normal, normal);
    markSprite(material, normal, normalMap);
    useLightGrid(material, lightGrid);
    materials.push(material);
    return { material, w: height * width / imageHeight, h: height };
  }

  /** The attachment's material and size, or undefined when its picture is missing. */
  function artFor(att: AttachmentArtRef): Promise<AttachmentArt | undefined> {
    const item = att.item ?? att.pickup ?? undefined;
    const sprite = att.sprite;
    if (!sprite && (!item || !Object.hasOwn(ITEM_TYPES, item))) {
      console.warn("Missing attachment item:", item, att.id);
      return Promise.resolve(undefined);
    }
    return build(sprite, item);
  }

  function dispose() {
    disposed = true;
    for (const texture of diffuseMaps.values()) void texture.then(map => map?.dispose());
    for (const material of materials) material.dispose();
    diffuseMaps.clear();
    materials.length = 0;
  }

  return { artFor, dispose };
}
