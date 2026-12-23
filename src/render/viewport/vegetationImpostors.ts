import * as THREE from "three";
import { profWork } from "./frameProfiler";
import { PROP_TYPES } from "../../game/props";
import type { PropSpec } from "../../game/types";
import { cellKey } from "../../game/visibility";
import { findVegetationClusters, type VegetationCluster } from "../../game/vegetationClusters";
import { useLightGrid, type LightGridUniforms } from "../lightGrid";
import { PropBillboard } from "./propBillboard";
import { propShadowMesh } from "./propShadows";
import { registerStaticMatrices } from "./staticSceneMatrices";

// Vegetation impostor LOD (see concept/vegetation-impostor-lod-plan.md, L2-L3).
// The props of each plant cluster (game/vegetationClusters.ts) with at least
// MIN_PROPS cutouts are photographed orthographically from the four directions
// the party can face into a strip of 4 tiles (unlit colour + alpha) on a shared
// atlas page. Far away the cluster's props are taken out of the scene (see
// propScene setPropFar: no per-frame cost) and the cluster is one instance of
// its page's InstancedMesh: one draw call per page, whatever the cluster count.
// Each instance faces the camera and shows the tile for the camera's heading
// (the two neighbouring tiles cross-faded while turning), lit by the light grid
// like the billboards. Switching is dithered over FADE cells so it doesn't pop.
// Editing, the overhead view and the setting off: the real billboards only.
// Nothing here allocates per frame once the clusters are baked.

const MIN_PROPS = 3;
const FADE = 0.5;
// clusters baked per frame at most (a big forest is spread over a few frames)
const BAKES_PER_FRAME = 3;
// quiet time after the props last changed before the clusters are found again
const REBUILD_DELAY_MS = 300;
// an atlas page's side (px): with 256px tiles 2 strips a row, 8 rows = 16 clusters a page (16 MB)
const PAGE_SIZE = 2048;

// on the graphics made for phones (Low, Medium: the far plants start near) the tiles are at most this big: 12 rows of 3
const SMALL_TILE = 160;
const SMALL_FROM = 4;

// (a settings object from before these keys existed - a page kept across a
// hot reload, an old saved one - has them undefined: the defaults then)
const finite = (value: unknown, fallback: number) => typeof value === "number" && Number.isFinite(value) ? value : fallback;

export interface VegetationImpostorSettings {
  vegetationImpostors: boolean;
  vegetationImpostorDistance: number;
  vegetationImpostorTile: number;
}

interface Impostor {
  cluster: VegetationCluster;
  // its cells' sight keys
  cellKeys: string[];
  baked: boolean;
  // its atlas page, and its strip there (uv: x, y, width of all 4 tiles, height)
  page: number;
  rect: THREE.Vector4;
  // the foot of its middle, and its size
  centre: THREE.Vector3;
  width: number;
  height: number;
  far: boolean;
  // (not ready to bake: tried again from then)
  retryAt: number;
}

interface Page {
  target: THREE.WebGLRenderTarget;
  mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  rects: THREE.InstancedBufferAttribute;
  fades: THREE.InstancedBufferAttribute;
}

// a cutout mesh of a prop, as the bake needs it
interface BakePart { mesh: THREE.Mesh; billboard: boolean }

function collectParts(root: THREE.Object3D, parts: BakePart[]) {
  const shadow = propShadowMesh(root);
  const visit = (obj: THREE.Object3D) => {
    if (obj === shadow || obj.name === "propAttachment" || obj.name === "propEditWires") return;
    if (obj instanceof THREE.LOD) {
      // (the nearest level only)
      const first = obj.levels[0]?.object;
      if (first) visit(first);
      return;
    }
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && !Array.isArray(mesh.material) && (mesh.material as THREE.MeshStandardMaterial).map) {
      parts.push({ mesh, billboard: mesh instanceof PropBillboard });
    }
    for (const child of obj.children) visit(child);
  };
  visit(root);
}

function mapReady(mesh: THREE.Mesh) {
  const image = (mesh.material as THREE.MeshStandardMaterial).map?.image as { width?: number } | undefined;
  return !!image && (image.width ?? 0) > 0;
}

type TileUniforms = { uTileA: { value: number }; uTileB: { value: number }; uMix: { value: number } };

function impostorMaterial(map: THREE.Texture, uniforms: TileUniforms, lightGrid: LightGridUniforms) {
  const material = new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  material.customProgramCacheKey = () => "vegetation-impostor";
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
attribute vec4 aRect;
attribute float aFade;
varying vec4 vRect;
varying float vFade;`)
      .replace("#include <uv_vertex>", `#include <uv_vertex>
vRect = aRect;
vFade = aFade;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
uniform float uTileA;
uniform float uTileB;
uniform float uMix;
varying vec4 vRect;
varying float vFade;`)
      .replace("#include <map_fragment>", `#ifdef USE_MAP
  float impostorU = clamp(vMapUv.x, 0.004, 0.996);
  float impostorV = vRect.y + clamp(vMapUv.y, 0.002, 0.998) * vRect.w;
  vec4 impostorA = texture2D(map, vec2(vRect.x + (impostorU + uTileA) * 0.25 * vRect.z, impostorV));
  vec4 impostorB = texture2D(map, vec2(vRect.x + (impostorU + uTileB) * 0.25 * vRect.z, impostorV));
  vec4 impostorColor = mix(impostorA, impostorB, uMix);
  if (impostorColor.a < 0.5) discard;
  // (dithered fade in: no blending, no sorting)
  float impostorNoise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (vFade < 1.0 && impostorNoise >= vFade) discard;
  diffuseColor.rgb *= impostorColor.rgb / max(impostorColor.a, 1e-3);
#endif`);
  };
  useLightGrid(material, lightGrid);
  return material;
}

export function createVegetationImpostors(deps: {
  renderer: THREE.WebGLRenderer;
  group: THREE.Group;
  lightGrid: LightGridUniforms;
  propObjects: ReadonlyMap<number, THREE.Object3D>;
  getPropSpecs: () => readonly PropSpec[];
  getPlacementRevision: () => number;
  setPropFar: (index: number, far: boolean) => void;
  editModeRef: { readonly current: boolean };
  settingsRef: { readonly current: VegetationImpostorSettings };
  // the cells in sight now (sightView's): a far cluster is drawn only while one of its cells is
  getSightCells: () => ReadonlySet<string>;
}) {
  const { renderer, group, lightGrid, propObjects, getPropSpecs, getPlacementRevision, setPropFar, editModeRef, settingsRef } = deps;
  let impostors: Impostor[] = [];
  let pages: Page[] = [];
  let pageTile = 0;
  let revision = -1;
  let tileSize = 0;
  let changedAt = 0;
  let dirty = true;
  const tileUniforms: TileUniforms = { uTileA: { value: 0 }, uTileB: { value: 0 }, uMix: { value: 0 } };
  const bakeScene = new THREE.Scene();
  const bakeMaterials = new Map<THREE.Material, THREE.MeshBasicMaterial>();
  const bakeCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
  const clearColor = new THREE.Color();
  const forward = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const tmpScale = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const box = new THREE.Box3();
  const boxWorld = new THREE.Box3();
  const frustum = new THREE.Frustum();
  const viewProjection = new THREE.Matrix4();
  const sphere = new THREE.Sphere();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const instance = new THREE.Matrix4();
  const stats = { enabled: false, bakeFailures: 0 };

  const pageSide = () => Math.min(PAGE_SIZE, renderer.capabilities.maxTextureSize);
  const stripsPerRow = () => Math.max(1, Math.floor(pageSide() / (pageTile * 4)));
  const perPage = () => stripsPerRow() * Math.max(1, Math.floor(pageSide() / pageTile));

  function disposePages() {
    depth?.dispose();
    depth = undefined;
    for (const page of pages) {
      group.remove(page.mesh);
      page.mesh.geometry.dispose();
      page.mesh.material.dispose();
      page.mesh.dispose();
      page.target.dispose();
    }
    pages = [];
  }

  // (needed only while a tile is drawn, so the pages share one: 16 MB each otherwise)
  let depth: THREE.DepthTexture | undefined;

  function wantedTile() {
    const tile = Math.max(32, Math.round(finite(settingsRef.current.vegetationImpostorTile, 256)));
    return finite(settingsRef.current.vegetationImpostorDistance, 6) <= SMALL_FROM ? Math.min(tile, SMALL_TILE) : tile;
  }

  function makePage(): Page {
    const side = pageSide();
    depth ??= new THREE.DepthTexture(side, side);
    const target = new THREE.WebGLRenderTarget(side, side, {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: true, depthTexture: depth,
    });
    const capacity = perPage();
    const geometry = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const rects = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    const fades = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
    rects.setUsage(THREE.DynamicDrawUsage);
    fades.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("aRect", rects);
    geometry.setAttribute("aFade", fades);
    const mesh = new THREE.InstancedMesh(geometry, impostorMaterial(target.texture, tileUniforms, lightGrid), capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.visible = false;
    mesh.name = "vegetationImpostors";
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    // (never picked, and left alone by the sight pass: the clusters are placed here each frame)
    mesh.raycast = () => {};
    mesh.userData.noSightCull = true;
    group.add(mesh);
    registerStaticMatrices(mesh);
    return { target, mesh, rects, fades };
  }

  function clear() {
    for (const impostor of impostors) if (impostor.far) for (const index of impostor.cluster.props) setPropFar(index, false);
    impostors = [];
    for (const page of pages) {
      page.mesh.count = 0;
      page.mesh.visible = false;
    }
  }

  function findClusters() {
    clear();
    for (const material of bakeMaterials.values()) material.dispose();
    bakeMaterials.clear();
    if (pageTile !== tileSize) {
      disposePages();
      pageTile = tileSize;
    }
    const clusters = findVegetationClusters(getPropSpecs(), (id) => PROP_TYPES[id], { minProps: MIN_PROPS });
    const side = pageSide();
    const perRow = stripsPerRow();
    const capacity = perPage();
    impostors = clusters.map((cluster, slot) => {
      const within = slot % capacity;
      const x = (within % perRow) * pageTile * 4;
      const y = Math.floor(within / perRow) * pageTile;
      return {
        cluster, cellKeys: cluster.cells.map((c) => cellKey(c.x, c.y)), baked: false, far: false, retryAt: 0, width: 1, height: 1,
        page: Math.floor(slot / capacity),
        rect: new THREE.Vector4(x / side, y / side, (pageTile * 4) / side, pageTile / side),
        centre: new THREE.Vector3(cluster.centre.x, 0, cluster.centre.y),
      };
    });
  }

  // The four views of one cluster into its strip; false: not ready yet (a
  // prop still building, a texture still loading)
  const bake = profWork("vegetationImpostorBake", (impostor: Impostor): boolean => {
    const parts: BakePart[] = [];
    for (const index of impostor.cluster.props) {
      const root = propObjects.get(index);
      if (!root) return false;
      if (root.parent) root.updateWorldMatrix(true, true);
      collectParts(root, parts);
    }
    if (!parts.length || !parts.every((p) => mapReady(p.mesh))) return false;
    while (pages.length <= impostor.page) pages.push(makePage());
    const { target } = pages[impostor.page];

    // the cluster's extent: horizontally from its centre, and its height
    const { centre } = impostor;
    // (tight: the planes' own boxes, not bounding spheres - every empty texel
    // of the quad is still shaded and discarded on the GPU)
    let reach = 0.05;
    box.makeEmpty();
    for (const { mesh, billboard } of parts) {
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const local = mesh.geometry.boundingBox!;
      if (billboard) {
        // (turns to face any way: its half width round its pivot, its own height)
        tmp.setFromMatrixPosition(mesh.matrixWorld);
        tmpScale.setFromMatrixScale(mesh.matrixWorld);
        const half = Math.max(Math.abs(local.min.x), Math.abs(local.max.x)) * tmpScale.x;
        reach = Math.max(reach, Math.hypot(tmp.x - centre.x, tmp.z - centre.z) + half);
        box.expandByPoint(pos.set(tmp.x, tmp.y + local.min.y * tmpScale.y, tmp.z));
        box.expandByPoint(pos.set(tmp.x, tmp.y + local.max.y * tmpScale.y, tmp.z));
      } else {
        const world = boxWorld.copy(local).applyMatrix4(mesh.matrixWorld);
        box.union(world);
        for (const x of [world.min.x, world.max.x]) for (const z of [world.min.z, world.max.z]) {
          reach = Math.max(reach, Math.hypot(x - centre.x, z - centre.z));
        }
      }
    }
    const bottom = box.min.y;
    const top = box.max.y;
    centre.y = bottom;
    impostor.width = reach * 2;
    impostor.height = top - bottom;

    // bake copies: plain unlit cutouts (the impostor is lit where it stands)
    const copies: THREE.Mesh[] = [];
    for (const { mesh, billboard } of parts) {
      const source = mesh.material as THREE.MeshStandardMaterial;
      let material = bakeMaterials.get(source);
      if (!material) {
        material = new THREE.MeshBasicMaterial({
          map: source.map, alphaTest: Math.max(0.5, source.alphaTest), side: THREE.DoubleSide,
        });
        bakeMaterials.set(source, material);
      }
      if (material.map !== source.map) {
        material.map = source.map;
        material.needsUpdate = true;
      }
      material.color.copy(source.color);
      const copy = new THREE.Mesh(mesh.geometry, material);
      copy.matrixAutoUpdate = false;
      copy.userData.billboard = billboard;
      copy.userData.source = mesh;
      copies.push(copy);
      bakeScene.add(copy);
    }

    const side = target.width;
    const x0 = Math.round(impostor.rect.x * side);
    const y0 = Math.round(impostor.rect.y * side);
    const size = pageTile;
    const savedTarget = renderer.getRenderTarget();
    const savedAutoClear = renderer.autoClear;
    const savedAlpha = renderer.getClearAlpha();
    renderer.getClearColor(clearColor);
    try {
      renderer.setClearColor(0x000000, 0);
      renderer.autoClear = false;
      target.scissorTest = true;
      target.viewport.set(x0, y0, size * 4, size);
      target.scissor.set(x0, y0, size * 4, size);
      renderer.setRenderTarget(target);
      renderer.clear(true, true, true);
      for (let tile = 0; tile < 4; tile++) {
        // tile k: looking along heading k (0: -z, north; then clockwise seen from above: east, south, west)
        const yaw = tile * Math.PI / 2;
        forward.set(Math.sin(yaw), 0, -Math.cos(yaw));
        for (const copy of copies) {
          const source = copy.userData.source as THREE.Mesh;
          if (copy.userData.billboard) {
            source.matrixWorld.decompose(pos, rotation, scale);
            rotation.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.atan2(-forward.x, -forward.z));
            copy.matrix.compose(pos, rotation, scale);
          } else copy.matrix.copy(source.matrixWorld);
          copy.matrixWorld.copy(copy.matrix);
        }
        bakeCamera.left = -reach;
        bakeCamera.right = reach;
        bakeCamera.top = top - bottom;
        bakeCamera.bottom = 0;
        bakeCamera.near = 0.01;
        bakeCamera.far = reach * 2 + 20;
        bakeCamera.position.set(centre.x - forward.x * (reach + 10), bottom, centre.z - forward.z * (reach + 10));
        bakeCamera.lookAt(centre.x, bottom, centre.z);
        bakeCamera.updateProjectionMatrix();
        bakeCamera.updateMatrixWorld();
        target.viewport.set(x0 + tile * size, y0, size, size);
        target.scissor.set(x0 + tile * size, y0, size, size);
        renderer.setRenderTarget(target);
        renderer.render(bakeScene, bakeCamera);
      }
    } finally {
      target.scissorTest = false;
      target.viewport.set(0, 0, side, side);
      target.scissor.set(0, 0, side, side);
      renderer.setRenderTarget(savedTarget);
      renderer.setClearColor(clearColor, savedAlpha);
      renderer.autoClear = savedAutoClear;
      for (const copy of copies) bakeScene.remove(copy);
    }
    impostor.baked = true;
    return true;
  });

  function setFar(impostor: Impostor, far: boolean) {
    if (impostor.far === far) return;
    impostor.far = far;
    for (const index of impostor.cluster.props) setPropFar(index, far);
  }

  // what it's doing, for the console: window.__vegetationLod() (dev builds)
  const debugInfo = () => ({
    enabled: stats.enabled, dirty, revision, tileSize, pages: pages.length,
    clusters: impostors.length,
    baked: impostors.filter((i) => i.baked).length,
    far: impostors.filter((i) => i.far).length,
    instancesDrawn: pages.reduce((sum, page) => sum + (page.mesh.visible ? page.mesh.count : 0), 0),
    bakeFailures: stats.bakeFailures,
  });
  if (import.meta.env?.DEV && typeof window !== "undefined") (window as unknown as { __vegetationLod?: typeof debugInfo }).__vegetationLod = debugInfo;

  // every frame, before drawing
  function update(camera: THREE.Camera, overhead: boolean, now = performance.now()) {
    const s = settingsRef.current;
    const nextRevision = getPlacementRevision();
    const nextTile = wantedTile();
    if (nextRevision !== revision || nextTile !== tileSize) {
      revision = nextRevision;
      tileSize = nextTile;
      changedAt = now;
      dirty = true;
    }
    const enabled = s.vegetationImpostors !== false && !editModeRef.current && !overhead;
    stats.enabled = enabled;
    if (!enabled) {
      for (const impostor of impostors) setFar(impostor, false);
      for (const page of pages) page.mesh.visible = false;
      return;
    }
    if (dirty && now - changedAt >= REBUILD_DELAY_MS) {
      dirty = false;
      findClusters();
    }
    let baked = 0;
    for (const impostor of impostors) {
      if (impostor.baked || baked >= BAKES_PER_FRAME || now < impostor.retryAt) continue;
      baked++;
      // (not ready: tried again a little later)
      if (!bake(impostor)) {
        impostor.retryAt = now + 500;
        stats.bakeFailures++;
      }
    }

    camera.updateMatrixWorld();
    camera.getWorldDirection(forward);
    const heading = Math.atan2(forward.x, -forward.z) / (Math.PI / 2);
    const base = Math.floor(heading);
    tileUniforms.uTileA.value = ((base % 4) + 4) % 4;
    tileUniforms.uTileB.value = (tileUniforms.uTileA.value + 1) % 4;
    tileUniforms.uMix.value = heading - base;
    eye.setFromMatrixPosition(camera.matrixWorld);
    const distance = finite(s.vegetationImpostorDistance, 5);
    const sight = deps.getSightCells();
    frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const page of pages) page.mesh.count = 0;
    for (const impostor of impostors) {
      if (!impostor.baked) continue;
      const { centre } = impostor;
      const dx = eye.x - centre.x, dz = eye.z - centre.z;
      const fade = Math.min(1, Math.max(0, (Math.sqrt(dx * dx + dz * dz) - (distance - FADE)) / FADE));
      setFar(impostor, fade >= 1);
      if (fade <= 0) continue;
      // (drawn only when in sight and in view: the props it stands for were culled the same way)
      let seen = false;
      for (const key of impostor.cellKeys) if (sight.has(key)) { seen = true; break; }
      if (!seen) continue;
      sphere.center.set(centre.x, centre.y + impostor.height / 2, centre.z);
      sphere.radius = Math.hypot(impostor.width, impostor.height) / 2;
      if (!frustum.intersectsSphere(sphere)) continue;
      const page = pages[impostor.page];
      const n = page.mesh.count++;
      rotation.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.atan2(dx, dz));
      instance.compose(centre, rotation, scale.set(impostor.width, impostor.height, 1));
      page.mesh.setMatrixAt(n, instance);
      const { x, y, z, w } = impostor.rect;
      page.rects.setXYZW(n, x, y, z, w);
      page.fades.setX(n, fade);
    }
    for (const page of pages) {
      page.mesh.visible = page.mesh.count > 0;
      if (!page.mesh.visible) continue;
      page.mesh.instanceMatrix.needsUpdate = true;
      page.rects.needsUpdate = true;
      page.fades.needsUpdate = true;
    }
  }

  function dispose() {
    clear();
    disposePages();
    for (const material of bakeMaterials.values()) material.dispose();
    bakeMaterials.clear();
    const w = typeof window !== "undefined" ? (window as unknown as { __vegetationLod?: typeof debugInfo }) : undefined;
    if (w?.__vegetationLod === debugInfo) delete w.__vegetationLod;
  }

  function prepareWarmup() {
    if (settingsRef.current.vegetationImpostors === false || editModeRef.current) return;
    revision = getPlacementRevision();
    tileSize = wantedTile();
    dirty = false;
    findClusters();
    const pageCount = Math.ceil(impostors.length / perPage());
    while (pages.length < pageCount) pages.push(makePage());
  }

  function* warmAtlases() {
    for (const impostor of impostors) if (!impostor.baked) yield () => { bake(impostor); };
  }

  return { update, dispose, prepareWarmup, warmAtlases };
}
