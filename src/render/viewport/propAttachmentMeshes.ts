import * as THREE from "three";
import { ITEM_TYPES } from "../../game/items";
import { attachmentLocal, type PropAttachment } from "../../game/propAttachments";
import type { PropType } from "../../game/props";
import { useLightGrid, type LightGridUniforms } from "../lightGrid";
import { pickupTexture, sharedImage } from "../sharedImages";
import { isTextureSetId, TEXTURE_SETS, textureFolder } from "../textureSets";
import { textureTuning } from "../textureTuning";
import { ITEM_GLOW, ITEM_HEIGHT } from "./loot";
import { PropBillboard } from "./propBillboard";
import type { ViewportSettings } from "./settings";

type AttachmentMeshDeps = {
  wallHeight: number;
  settingsRef: { current: ViewportSettings };
  lightGrid: LightGridUniforms;
  kitTexture: (url: string) => THREE.Texture;
  busted: (url: string) => string;
  markSprite: (mat: THREE.MeshStandardMaterial, normal: number, normalMap: THREE.Texture) => void;
};

export function createPropAttachmentMeshes(deps: AttachmentMeshDeps) {
  const { wallHeight, settingsRef, lightGrid, kitTexture, busted, markSprite } = deps;
  const loader = new THREE.TextureLoader();
  const diffuseMaps = new Map<string, Promise<THREE.Texture | undefined>>();
  const geometries = new Map<string, THREE.PlaneGeometry>();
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
        console.warn("Missing prop attachment image:", url);
        return undefined;
      });
      diffuseMaps.set(url, pending);
    }
    return pending;
  }

  async function buildMesh(att: PropAttachment, type: Extract<PropType, { kind: "billboard" }>, parent: PropBillboard) {
    const item = att.item ?? att.pickup;
    const sprite = att.sprite;
    const pickup = !sprite && item ? sharedImage(item) : undefined;
    if (!sprite && (!item || !Object.hasOwn(ITEM_TYPES, item))) {
      console.warn("Missing prop attachment item:", item, att.id);
      return;
    }
    const paths = sprite
      ? isTextureSetId(sprite) && Object.hasOwn(TEXTURE_SETS, sprite) ? TEXTURE_SETS[sprite] : textureFolder(sprite)
      : pickupTexture(item!);
    const diffuse = await loadDiffuse(busted(paths.diffuse));
    if (!diffuse || disposed) return;

    const height = sprite ? 0.2 * wallHeight : pickup?.pickup?.height ?? ITEM_HEIGHT;
    const { width, height: imageHeight } = diffuse.image as HTMLImageElement;
    const parentW = type.size[0], parentH = type.size[1] * wallHeight;
    const { x, y, z, w, h } = attachmentLocal(att, parentW, parentH, { w: height * width / imageHeight, h: height });
    // Preserve a small separation even when the asset specifies a zero offset.
    const depth = Math.max(0.002, z);
    const key = JSON.stringify([x, y, depth, w, h, att.flipX === true, parentW, parentH, parent.position.y]);
    let geometry = geometries.get(key);
    if (!geometry) {
      geometry = new THREE.PlaneGeometry(w, h).translate(x, y, depth);
      if (att.flipX) {
        const uv = geometry.getAttribute("uv");
        for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
      }
      geometries.set(key, geometry);
    }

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

    const mesh = new PropBillboard(geometry, material);
    mesh.name = "propAttachment";
    mesh.userData.attachmentId = att.id;
    mesh.position.copy(parent.position);
    mesh.renderOrder = parent.renderOrder;
    mesh.configureLike(parent);
    return mesh;
  }

  async function add(template: THREE.Group, type: Extract<PropType, { kind: "billboard" }>, parent: PropBillboard) {
    if (!type.attachments?.length) return;
    const meshes = await Promise.all(type.attachments.map(att => buildMesh(att, type, parent)));
    if (!disposed) for (const mesh of meshes) if (mesh) template.add(mesh);
  }

  function dispose() {
    disposed = true;
    for (const texture of diffuseMaps.values()) void texture.then(map => map?.dispose());
    for (const geometry of geometries.values()) geometry.dispose();
    for (const material of materials) material.dispose();
    diffuseMaps.clear();
    geometries.clear();
    materials.length = 0;
  }

  return { add, dispose };
}
