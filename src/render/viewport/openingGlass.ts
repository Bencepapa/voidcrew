import * as THREE from "three";
import { seededRandom } from "../pixelFont";
import { createWiredGlass, WIRE_TILE } from "../space";
import type { GlassFinish } from "../../game/glassFinish";
import { GLASS_SHEEN, GLASS_TINT, TRIM_TEXELS } from "./constants";
import { drawCracks, drawShardRim, GLASS_TILE_SIZE } from "./openingGlassPatterns";

export function createOpeningGlass() {
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  let tint: THREE.MeshBasicMaterial | undefined;
  let sheen: THREE.MeshStandardMaterial | undefined;
  const wires = new Map<string, THREE.MeshBasicMaterial>();
  let wireTexture: THREE.Texture | undefined;
  let disposed = false;

  function overlay(map: THREE.Texture | null, color: number, opacity = 1) {
    const material = new THREE.MeshBasicMaterial({ map, color, opacity, transparent: true, depthWrite: false, fog: false });
    materials.push(material);
    return material;
  }

  function makeWireTexture() {
    const texture = createWiredGlass();
    const canvas = texture.image as HTMLCanvasElement;
    const context = canvas.getContext("2d")!;
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < image.data.length; i += 4) {
      // The original lattice multiplies the view. Use its darkness as opacity over the sky.
      image.data[i + 3] = 255 - image.data[i];
      image.data[i] = 32;
      image.data[i + 1] = 41;
      image.data[i + 2] = 54;
    }
    context.putImageData(image, 0, 0);
    textures.push(texture);
    return texture;
  }

  function add(pane: THREE.Mesh<THREE.PlaneGeometry>, finish: GlassFinish, width: number, height: number,
    seed: string, diffuse: string | undefined, rows: readonly [number, number]) {
    if (finish === "none") return;
    function layer(material: THREE.Material, order: number) {
      const object = new THREE.Mesh(pane.geometry, material);
      object.position.z = 0.006 + order * 0.001;
      object.renderOrder = order;
      object.raycast = () => {};
      pane.add(object);
      return object;
    }
    if (finish !== "broken") {
      tint ??= overlay(null, GLASS_TINT, 0.045);
      if (!sheen) {
        sheen = new THREE.MeshStandardMaterial({
          color: 0x000000, roughness: 0.15, opacity: GLASS_SHEEN,
          transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
        });
        sheen.userData.roomWindowReflection = true;
        materials.push(sheen);
      }
      layer(tint, 1);
      layer(sheen, 3);
    }
    if (finish === "wired") {
      const key = `${width},${height}`;
      let material = wires.get(key);
      if (!material) {
        wireTexture ??= makeWireTexture();
        const texture = wireTexture.clone();
        texture.repeat.set(width * TRIM_TEXELS / WIRE_TILE, height * TRIM_TEXELS / WIRE_TILE);
        textures.push(texture);
        material = overlay(texture, 0xffffff);
        wires.set(key, material);
      }
      layer(material, 2);
      return;
    }
    if (finish !== "cracked" && finish !== "broken") return;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = GLASS_TILE_SIZE;
    const context = canvas.getContext("2d")!;
    const random = seededRandom(seed);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    if (finish === "cracked") {
      drawCracks(context, random);
    } else if (diffuse) {
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.onload = () => {
        if (disposed) return;
        drawShardRim(context, image, rows, random);
        texture.needsUpdate = true;
      };
      image.src = diffuse;
    }
    textures.push(texture);
    layer(overlay(texture, 0xffffff), 2);
  }

  function switchable(pane: THREE.Mesh<THREE.PlaneGeometry>, original: GlassFinish, width: number, height: number,
    seed: string, url: string | undefined, rows: readonly [number, number]) {
    const layers = new Map<GlassFinish, THREE.Object3D[]>();
    let current: GlassFinish | undefined;
    function setFinish(finish: GlassFinish) {
      if (current === finish) return;
      if (current) for (const mesh of layers.get(current) ?? []) mesh.visible = false;
      if (!layers.has(finish)) {
        const before = pane.children.length;
        add(pane, finish, width, height, seed, url, rows);
        layers.set(finish, pane.children.slice(before));
      }
      for (const mesh of layers.get(finish) ?? []) mesh.visible = true;
      current = finish;
    }
    setFinish(original);
    return setFinish;
  }

  return {
    add, switchable,
    dispose() {
      disposed = true;
      for (const texture of textures) texture.dispose();
      for (const material of materials) material.dispose();
    },
  };
}
