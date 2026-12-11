import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { ResolvedFloorOperableAppearance, FloorOperableModel } from "../game/floorOperableAppearance";
import type { WorldId } from "../game/worlds";
import { t } from "../i18n";
import { buildOperableModel, setOperablePose } from "../render/operableModel";
import { useSharedImages } from "../render/sharedImages";
import { isTextureSetId, TEXTURE_SETS } from "../render/textureSets";
import { cutFloorGeometry, cutOperableTile } from "../render/viewport/floorOperableGeometry";
import { DEFAULT_SETTINGS } from "../render/viewport/settings";

export function FloorOperablePreview({ model, size, appearance, world }: {
  model: FloorOperableModel;
  size: [number, number, number];
  appearance: ResolvedFloorOperableAppearance;
  world: WorldId;
}) {
  const host = useRef<HTMLDivElement>(null);
  const previewRenderer = useRef<THREE.WebGLRenderer | null>(null);
  const images = useSharedImages();
  const [unavailable, setUnavailable] = useState(false);
  const floorSet = TEXTURE_SETS[world === "fantasy" ? "fantasyfloor1" : "floor1"];
  const texture = appearance.texture;
  const custom = isTextureSetId(texture) ? TEXTURE_SETS[texture].diffuse : images.find(image => image.id === texture)?.url;
  const { look, gap, sink, sinkMs, plateStyle, plateShape, plateHeight } = appearance;
  const [width, height, depth] = size;
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); }
    catch { setUnavailable(true); return; }
    previewRenderer.current = renderer;
    element.appendChild(renderer.domElement);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    return () => {
      previewRenderer.current = null;
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, []);
  useEffect(() => {
    const element = host.current;
    const renderer = previewRenderer.current;
    if (!element || !renderer) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x171719);
    const camera = new THREE.OrthographicCamera(-1.35, 1.35, 0.6, -0.6, 0.01, 10);
    camera.position.set(0, 2, 1.65);
    camera.lookAt(0, 0, 0);
    const sun = new THREE.DirectionalLight(0xfff0de, 2);
    sun.position.set(-2, 4, 3);
    scene.add(sun, new THREE.HemisphereLight(0xffffff, 0x7d7770, 1.6));
    let disposed = false;
    const draw = () => {
      if (!disposed) renderer.render(scene, camera);
    };
    const loader = new THREE.TextureLoader();
    const load = (url: string) => {
      const map = loader.load(url, draw);
      map.colorSpace = THREE.SRGBColorSpace;
      return map;
    };
    const floorMap = load(floorSet.diffuse);
    const tileMap = look === "floor" && custom ? load(custom) : floorMap;
    const floorMat = new THREE.MeshStandardMaterial({ map: floorMap, roughness: 1 });
    const tileMat = tileMap === floorMap ? floorMat : new THREE.MeshStandardMaterial({ map: tileMap, roughness: 1 });
    const full = new THREE.PlaneGeometry(1, 1);
    const diameter = Math.min(width, depth);
    const opening = plateShape === "round" ? [diameter, diameter, "round"] as const : [width, depth] as const;
    const surround = look === "floor" ? cutFloorGeometry(full, opening, false) : full;
    const top = look === "floor" ? cutOperableTile(full, opening, gap) : undefined;
    for (const on of [false, true]) {
      const modelAppearance = { look, gap, sink, sinkMs, texture, plateStyle, plateShape, plateHeight };
      const built = buildOperableModel(model, [width, height, depth], 0, DEFAULT_SETTINGS.wallHeight, () => {},
        top ? { appearance: modelAppearance, opening, geometry: top, source: full, material: tileMat, sideMaterial: tileMat } : undefined);
      built.group.getObjectByName("fenceMarker")!.visible = false;
      built.group.position.x = on ? 0.61 : -0.61;
      setOperablePose(built.group, on, false);
      const floor = new THREE.Mesh(surround, floorMat);
      floor.rotation.x = -Math.PI / 2;
      built.group.add(floor);
      scene.add(built.group);
    }
    const resize = () => {
      const w = Math.max(1, element.clientWidth);
      const h = Math.round(w * 0.48);
      camera.top = 1.35 * h / w;
      camera.bottom = -camera.top;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      draw();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    return () => {
      disposed = true;
      observer.disconnect();
      const geometries = new Set([full]);
      const materials = new Set<THREE.Material>([floorMat, tileMat]);
      scene.traverse(object => {
        if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
          geometries.add(object.geometry);
          materials.add(object.material);
        }
      });
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      if (tileMap !== floorMap) tileMap.dispose();
      floorMap.dispose();
    };
  }, [model, width, height, depth, floorSet, texture, custom, look, gap, sink, sinkMs, plateStyle, plateShape, plateHeight]);

  return <figure className="min-w-0 overflow-hidden rounded border border-neutral-800">
    <div ref={host} aria-hidden="true"/>
    {unavailable && <p className="p-2 text-sm">{t("operable.appearance.previewUnavailable")}</p>}
    <figcaption className="grid grid-cols-2 py-2 text-center text-sm">
      <span>{t("operable.appearance.released")}</span>
      <span>{t("operable.appearance.pressed")}</span>
    </figcaption>
  </figure>;
}
