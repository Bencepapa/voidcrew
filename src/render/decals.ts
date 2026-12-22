import { panoramaGLSL } from "./viewport/sky";
import * as THREE from "three";
import { projectDecal } from "./decalGeometry";
import { sceneImage } from "./sharedImages";
import type { DecalSpec, Vec2 } from "../game/types";
import { surfaceAlphaMaterial, type SurfaceAlpha } from "../game/surfaceAlpha";
import { coplanarSurfaces, surfaceFrame, surfaceKey } from "./surfaces";
import type { CellLevels } from "./surfaces";
import { registerStaticMatrices } from "./viewport/staticSceneMatrices";

// Projected decals: each decal's texture is projected along the surface
// normal onto the actual (relief) geometry with three.js DecalGeometry, so
// paint and damage follow the voxel steps instead of floating in front of
// them. A decal overhanging its panel also lands on the coplanar
// neighboring panels, so e.g. a long stencil runs across several wall
// cells as one piece.

// pixels per cell across a surface texture - decals share the walls' pixel
// density, so a 32px decal covers an eighth of a panel
const SURFACE_PIXELS = 256;
// the projection box's depth: comfortably more than the relief's depth,
// either side of the panel plane
const DECAL_DEPTH = 0.2;
// Decals overlapping on one surface would fight over the same depth: each
// is pulled forward a little more than the one before it in the map's list
// (so the later one shows on top), up to this many steps.
const DECAL_LAYERS = 64;
const LAYER_UNITS = 3;

// A decal with no normal map of its own (a path, ruts) lay perfectly flat on a relief ground, so it caught no
// glints where the ground around it did. Its normal is made from the picture's brightness (lighter: higher).
export function normalCanvas(image: CanvasImageSource & { width: number; height: number }): HTMLCanvasElement | null {
  const { width, height } = image;
  if (!width || !height || typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0);
  const src = ctx.getImageData(0, 0, width, height);
  const out = ctx.createImageData(width, height);
  const lum = (x: number, y: number) => {
    const i = (Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))) * 4;
    return (0.299 * src.data[i] + 0.587 * src.data[i + 1] + 0.114 * src.data[i + 2]) / 255;
  };
  const STRENGTH = 3;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = (lum(x + 1, y) - lum(x - 1, y)) * STRENGTH;
      const dy = (lum(x, y + 1) - lum(x, y - 1)) * STRENGTH;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * width + x) * 4;
      out.data[i] = Math.round((-dx / len * 0.5 + 0.5) * 255);
      out.data[i + 1] = Math.round((dy / len * 0.5 + 0.5) * 255);
      out.data[i + 2] = Math.round((1 / len * 0.5 + 0.5) * 255);
      out.data[i + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
}
function normalFromDiffuse(map: THREE.Texture): THREE.Texture | null {
  const canvas = normalCanvas(map.image as CanvasImageSource & { width: number; height: number });
  if (!canvas) return null;
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.wrapS = map.wrapS;
  texture.wrapT = map.wrapT;
  return texture;
}
// Pulling decals over the surfaces' distant versions (see pullUniforms): how
// much nearer than a panel's middle one of its decal's vertices can be (half
// a panel's diagonal, about), and a little extra pull on top of the measured
// rise, for the depth buffer's own rounding
const DECAL_PULL_LEAD = 0.75;
const DECAL_PULL_MARGIN = 1.1;

interface DecalManifestEntry {
  normal: boolean;
  // wet and glossy: lights glint on it like on standing water (a puddle)
  water?: boolean;
}

// how many lights standing water glints with
const WATER_LIGHTS = 8;

interface DecalAsset {
  material: THREE.Material;
  lit: THREE.MeshStandardMaterial;
  // image size in surface pixels
  width: number;
  height: number;
  // standing water: a flat sheet above the floor, not painted onto its bumps
  water: boolean;
}

interface Projection {
  decal: string;
  // its spec's place in the list given to add() (the map's decals)
  index: number;
  // DecalSpec.action
  action?: string;
  water: boolean;
  key: string;
  position: THREE.Vector3;
  orientation: THREE.Euler;
  size: THREE.Vector3;
  material: THREE.Material;
}

export function fetchDecalManifest(baseUrl: string, bust: string): Promise<Record<string, DecalManifestEntry>> {
  return fetch(`${baseUrl}decals/index.json${bust}`).then((r) =>
    r.ok ? r.json() : Promise.reject(new Error(`decal manifest: ${r.status}`)),
  );
}

export class DecalLibrary {
  private manifest: Promise<Record<string, DecalManifestEntry>>;
  private assets = new Map<string, Promise<DecalAsset>>();
  // each decal's material at its layer (see DECAL_LAYERS), by "name|layer"
  private layered = new Map<string, THREE.Material>();
  // a surface can be several meshes (a tall wall's stacked panels), and they
  // may arrive at different times (each relief variant builds on its own)
  private surfaces = new Map<string, THREE.Mesh[]>();
  private projections = new Map<string, Projection[]>();
  // surface keys each decal landed on (for debugging)
  readonly built: { decal: string; key: string; triangles: number }[] = [];
  private disposables: { dispose(): void }[] = [];
  private alphaMaterials = new Set<THREE.MeshStandardMaterial>();
  // the lit materials of the decals loaded so far, the layered copies too: the viewer's surface sliders
  // (roughness, metalness, normal strength) drive them like the floors and walls
  forEachLitMaterial(fn: (material: THREE.MeshStandardMaterial) => void) {
    for (const d of this.disposables) if (d instanceof THREE.MeshStandardMaterial) fn(d);
    for (const material of this.alphaMaterials) fn(material);
  }
  private disposed = false;
  private placementVersion = 0;

  constructor(
    private opts: {
      baseUrl: string;
      // cache-busting query appended to file URLs ("" for none)
      bust: string;
      loader: THREE.TextureLoader;
      // textures shared with other libraries, loaded once (whoever owns the
      // map disposes them); without it each library loads and disposes its
      // own
      textureCache?: Map<string, Promise<THREE.Texture>>;
      // projected decal geometry shared with other libraries (by surface
      // geometry, its placement and the decal's), built once - whoever owns
      // the map disposes it; null: the decal missed that panel
      geometryCache?: Map<string, THREE.BufferGeometry | null>;
      // the manifest (public/decals/index.json), if already fetched
      manifest?: Promise<Record<string, DecalManifestEntry>>;
      wallHeight: number;
      lightMaterial?: (material: THREE.MeshStandardMaterial) => void;
      // world heights of a cell's floor and ceiling
      levels: (cell: Vec2) => CellLevels;
      // how far above a floor standing water lies (above its relief's bumps)
      waterLift?: number;
      parent: THREE.Object3D;
    },
  ) {
    this.manifest = opts.manifest ?? fetchDecalManifest(opts.baseUrl, opts.bust);
  }

  // queue decals; each lands on its surfaces as soon as its asset has loaded
  // and they exist
  // (resolves once every decal's asset is in and it's on the surfaces there
  // are so far)
  add(specs: DecalSpec[]): Promise<void> {
    const placementVersion = this.placementVersion;
    const loads = specs.map((spec, index) =>
      this.asset(spec.decal)
        .then((asset) => {
          if (this.disposed || placementVersion !== this.placementVersion) return;
          for (const p of this.project(spec, asset, index)) {
            const list = this.projections.get(p.key) ?? [];
            list.push(p);
            this.projections.set(p.key, list);
            for (const mesh of this.surfaces.get(p.key) ?? []) this.build(p, mesh);
          }
        })
        .catch((err) => console.warn(`Decal "${spec.decal}" skipped:`, err)),
    );
    return Promise.all(loads).then(() => undefined);
  }

  // a surface panel has been placed in the scene
  registerSurface(key: string, mesh: THREE.Mesh) {
    if (this.disposed) return;
    mesh.userData.eventSurface = key;
    if (mesh.parent instanceof THREE.LOD) mesh.parent.userData.eventSurface = key;
    const list = this.surfaces.get(key) ?? [];
    list.push(mesh);
    this.surfaces.set(key, list);
    for (const p of this.projections.get(key) ?? []) this.build(p, mesh);
  }

  get pieceCount(): number {
    return this.pieces.length;
  }

  center(index: number): THREE.Vector3 | undefined {
    return this.pieces.find(piece => piece.projection.index === index)?.projection.position;
  }

  dispose() {
    this.disposed = true;
    for (const d of this.disposables) d.dispose();
    this.clearAlphaMaterials();
  }

  private loadTexture(url: string): Promise<THREE.Texture> {
    const cache = this.opts.textureCache;
    if (!cache) {
      return this.opts.loader.loadAsync(url).then((tex) => {
        this.disposables.push(tex);
        return tex;
      });
    }
    let tex = cache.get(url);
    if (!tex) {
      tex = this.opts.loader.loadAsync(url);
      cache.set(url, tex);
      tex.catch(() => cache.delete(url));
    }
    return tex;
  }

  private asset(name: string): Promise<DecalAsset> {
    const image = sceneImage(name);
    const shared = image?.type === "decal" ? image : undefined;
    const cacheKey = shared ? JSON.stringify([shared.url, shared.normalUrl, shared.depthUrl, shared.surfaceUrl, shared.emissiveUrl, shared.normalStrength]) : name;
    let asset = this.assets.get(cacheKey);
    if (!asset) {
      const entryPromise = this.manifest.then(manifest => manifest[name] ?? (shared ? {} : undefined));
      asset = entryPromise.then(async (entry) => {
        if (!entry) throw new Error("Unknown decal");
        const { baseUrl, bust } = this.opts;
        const dir = `${baseUrl}decals/${name}/`;
        const map = await this.loadTexture(shared?.url ?? `${dir}diffuse.png${bust}`);
        map.colorSpace = THREE.SRGBColorSpace;
        map.magFilter = THREE.NearestFilter;
        const normalUrl = shared ? shared.normalUrl : entry.normal ? `${dir}normal.png${bust}` : undefined;
        const optional = async (url?: string) => url ? this.loadTexture(url) : null;
        const [normal, depth, surface, emissive] = await Promise.all([
          optional(normalUrl), optional(shared?.depthUrl), optional(shared?.surfaceUrl), optional(shared?.emissiveUrl),
        ]);
        let normalMap = normal;
        if (emissive) emissive.colorSpace = THREE.SRGBColorSpace;
        if (normalMap) normalMap.magFilter = THREE.NearestFilter;
        else if (!entry.water && !depth) {
          normalMap = normalFromDiffuse(map);
          if (normalMap) this.disposables.push(normalMap);
        }
        const lit = new THREE.MeshStandardMaterial({
          map,
          normalMap,
          bumpMap: depth,
          bumpScale: 0.015,
          roughnessMap: surface, metalnessMap: surface,
          emissiveMap: emissive, emissive: emissive ? 0xffffff : 0,
          ...surfaceAlphaMaterial({}),
          // Pull the decal in front of the surface it was cut from.
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4,
          roughness: surface ? 1 : 0.75,
          metalness: surface ? 1 : 0.15,
        });
        // the decal's own strength; the viewer's sliders multiply it (see forEachLitMaterial's caller)
        lit.userData.normalStrength = shared?.normalStrength ?? 1;
        lit.normalScale.setScalar(lit.userData.normalStrength);
        const material = entry.water ? this.waterMaterial(map) : lit;
        this.disposables.push(lit);
        if (material !== lit) this.disposables.push(material);
        const image = map.image as { width: number; height: number };
        return { material, lit, width: image.width, height: image.height, water: !!entry.water };
      });
      this.assets.set(cacheKey, asset);
    }
    return asset;
  }

  // the projector for a decal, and every surface it may land on
  private project(spec: DecalSpec, asset: DecalAsset, index: number): Projection[] {
    const frame = surfaceFrame(spec.cell, spec.surface, this.opts.wallHeight, this.opts.levels(spec.cell));
    const texelW = frame.width / SURFACE_PIXELS;
    const texelH = frame.height / SURFACE_PIXELS;
    // (its scale grows it about its middle)
    const scale = spec.scale ?? 1;
    const w = asset.width * texelW * scale;
    const h = asset.height * texelH * scale;

    // decal center in panel coordinates: centered on the origin, +Y up,
    // pixel row 0 at the top
    const center = new THREE.Vector3(
      -frame.width / 2 + (spec.x + asset.width / 2) * texelW,
      frame.height / 2 - (spec.y + asset.height / 2) * texelH,
      0,
    );
    const position = center.applyQuaternion(frame.quaternion).add(frame.position);
    // spec rotation is clockwise as seen looking at the surface
    const spin = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 0, 1),
      (-(spec.rotation ?? 0) * Math.PI) / 180,
    );
    const orientation = new THREE.Euler().setFromQuaternion(frame.quaternion.clone().multiply(spin));
    const size = new THREE.Vector3(w, h, DECAL_DEPTH);

    const reach = Math.ceil(Math.hypot(w, h));
    const material = spec.alphaBlend ? this.layer(asset.lit, index, spec) : this.layer(asset.material, index);
    return coplanarSurfaces(spec.cell, spec.surface, reach).map((cell) => ({
      decal: spec.decal,
      index,
      action: spec.action,
      water: asset.water && spec.surface === "floor",
      key: surfaceKey(cell, spec.surface),
      position,
      orientation,
      size,
      material,
    }));
  }

  // The lights standing water glints with (see setWaterLights), and the clock
  // that ripples it: shared by every puddle's material.
  readonly waterUniforms = {
    uLights: { value: Array.from({ length: WATER_LIGHTS }, () => new THREE.Vector3()) },
    uColors: { value: Array.from({ length: WATER_LIGHTS }, () => new THREE.Vector3()) },
    uCount: { value: 0 },
    uTime: { value: 0 },
    // the sky it mirrors (an equirectangular image), and how much of it
    uSky: { value: new THREE.DataTexture(new Uint8Array([8, 10, 24, 255]), 1, 1) as THREE.Texture },
    uSkyAmount: { value: 0 },
  };

  // the sky the water mirrors (null: none - a dungeon's puddles only catch
  // the lights)
  setWaterSky(sky: THREE.Texture | null) {
    if (sky) this.waterUniforms.uSky.value = sky;
    this.waterUniforms.uSkyAmount.value = sky ? 1 : 0;
  }

  // the lights a puddle reflects: world positions, colors, strengths (the
  // nearest few, as many as the shader takes)
  setWaterLights(lights: { x: number; y: number; z: number; color: number; intensity: number }[]) {
    const u = this.waterUniforms;
    const n = Math.min(WATER_LIGHTS, lights.length);
    for (let i = 0; i < n; i++) {
      const l = lights[i];
      u.uLights.value[i].set(l.x, l.y, l.z);
      const c = new THREE.Color(l.color);
      u.uColors.value[i].set(c.r * l.intensity, c.g * l.intensity, c.b * l.intensity);
    }
    u.uCount.value = n;
  }

  // Standing water: the puddle's picture, lit by the lights around it (with a
  // soft glow), its surface rippling a little, and each light a bright glint
  // where it would mirror toward the eye - the glints slide as you move.
  private waterMaterial(map: THREE.Texture): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, ...this.waterUniforms },
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      vertexShader: `
        varying vec3 vWorld;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: `
        uniform sampler2D map;
        uniform vec3 uLights[${WATER_LIGHTS}];
        uniform vec3 uColors[${WATER_LIGHTS}];
        uniform int uCount;
        uniform float uTime;
        uniform sampler2D uSky;
        uniform float uSkyAmount;
        varying vec3 vWorld;
        varying vec2 vUv;
        ${panoramaGLSL}
        void main() {
          vec4 base = texture2D(map, vUv);
          if (base.a < 0.5) discard;
          vec3 V = normalize(cameraPosition - vWorld);
          // a restless surface: two slow cross ripples tilt the normal a little
          vec2 p = vWorld.xz * 11.0;
          vec3 N = normalize(vec3(
            0.016 * sin(p.x * 1.3 + uTime * 1.2) + 0.011 * sin(p.y * 2.1 - uTime * 0.9),
            1.0,
            0.016 * cos(p.y * 1.1 + uTime * 1.0) + 0.011 * cos(p.x * 1.9 - uTime * 0.7)));
          vec3 diffuse = vec3(0.0);
          vec3 glint = vec3(0.0);
          for (int i = 0; i < ${WATER_LIGHTS}; i++) {
            if (i >= uCount) break;
            vec3 toLight = uLights[i] - vWorld;
            float dist = length(toLight);
            vec3 L = toLight / dist;
            float atten = 1.0 / (1.0 + dist * dist * 0.7);
            diffuse += uColors[i] * max(dot(N, L), 0.0) * atten;
            vec3 H = normalize(L + V);
            // the light mirrored in the water: a tight, bright streak
            glint += uColors[i] * pow(max(dot(N, H), 0.0), 700.0) * atten * 2.0;
          }
          // Mirroring: the more slanted the view, the more the water reflects
          // (Schlick's fresnel, water's 2% head on) - the sky, where there is
          // one, else a faint warm sheen of the room
          float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
          vec3 R = reflect(-V, N);
          vec2 skyUv = vec2(atan(R.z, R.x) / 6.2831853 + 0.5, clamp(asin(clamp(R.y, -1.0, 1.0)) / 1.5707963, 0.0, 1.0));
          vec3 sky = panoramaTexel(uSky, skyUv).rgb * 1.6;
          vec3 mirror = mix(vec3(0.1, 0.085, 0.075), sky, uSkyAmount);
          vec3 lit = base.rgb * (0.32 + diffuse * 1.1);
          // (a mirror of the open sky shows even head on, a little)
          float reflectance = min(1.0, fresnel * 1.6 + 0.18 * uSkyAmount);
          vec3 color = mix(lit, mirror, reflectance) + glint;
          gl_FragColor = vec4(color, 1.0);
        }`,
    });
  }

  // Far away, the surfaces under the decals swap to coarser versions (see
  // reliefMesh's smoothLod) whose flat triangles bridge the relief's
  // hollows - up to a few millimetres above the detailed surface a decal
  // was cut from, and a polygon offset can't make up that much depth at a
  // distance: patches of the decal vanish into the wall. So past each
  // level's distance every decal vertex slides toward the eye along its own
  // sight line by as far as that level rises (more at a slant, where the
  // gap is deeper along the line): it lands on the same pixels, only nearer
  // in depth. x, z: the levels' distances (world units, from the panel's
  // middle as THREE.LOD measures it); y, w: their rise (0: none)
  readonly pullUniforms = { uDecalPull: { value: new THREE.Vector4(0, 0, 0, 0) } };

  // the surfaces' distant versions: from how far each shows, and how far it
  // rises above the detailed surface (see ReliefResult.lodRise) - the worst
  // per distance is kept, as more surfaces arrive
  setFarPull(levels: { distance: number; rise: number }[]) {
    for (const { distance, rise } of levels) {
      if (rise > (this.farRise.get(distance) ?? 0)) this.farRise.set(distance, rise);
    }
    // the shader takes two steps: the nearest distance, then the farthest
    // with the worst rise of all (a farther level never pulls less)
    const sorted = [...this.farRise].sort((a, b) => a[0] - b[0]);
    const v = this.pullUniforms.uDecalPull.value;
    if (!sorted.length) return;
    const worst = Math.max(...sorted.map(([, rise]) => rise));
    const [d0, r0] = sorted[0];
    const [d1] = sorted[sorted.length - 1];
    v.set(d0, r0, d1, worst);
  }
  private farRise = new Map<number, number>();

  // a decal's material pulled forward as far as its place in the list says
  private layer(base: THREE.Material, index: number, alpha?: SurfaceAlpha): THREE.Material {
    // (water is a shader of its own, all of it sharing one set of light uniforms)
    if (base instanceof THREE.ShaderMaterial) return base;
    const std = base as THREE.MeshStandardMaterial;
    const layer = Math.min(index, DECAL_LAYERS - 1);
    const key = `${base.uuid}|${layer}`;
    let material = alpha ? undefined : this.layered.get(key);
    if (!material) {
      const lit = std.clone();
      lit.polygonOffsetUnits = std.polygonOffsetUnits - layer * LAYER_UNITS;
      if (alpha) lit.setValues(surfaceAlphaMaterial(alpha));
      this.opts.lightMaterial?.(lit);
      this.pullOverFarLevels(lit);
      material = lit;
      if (alpha) this.alphaMaterials.add(lit);
      else {
        this.layered.set(key, material);
        this.disposables.push(material);
      }
    }
    return material;
  }

  // (see pullUniforms)
  private pullOverFarLevels(material: THREE.Material) {
    const previous = material.onBeforeCompile;
    const previousKey = material.customProgramCacheKey();
    material.customProgramCacheKey = () => `${previousKey}|decal-pull`;
    material.onBeforeCompile = (shader, renderer) => {
      previous.call(material, shader, renderer);
      Object.assign(shader.uniforms, this.pullUniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform vec4 uDecalPull;")
        .replace(
          "#include <project_vertex>",
          `#include <project_vertex>
if (uDecalPull.y > 0.0) {
  float pullDist = length(mvPosition.xyz);
  // (a vertex is up to DECAL_PULL_LEAD nearer than its panel's middle, by
  // which THREE.LOD switches: the pull starts that much early)
  float pull = uDecalPull.y * smoothstep(uDecalPull.x - ${DECAL_PULL_LEAD.toFixed(2)}, uDecalPull.x, pullDist);
  if (uDecalPull.w > uDecalPull.y) pull += (uDecalPull.w - uDecalPull.y) * smoothstep(uDecalPull.z - ${DECAL_PULL_LEAD.toFixed(2)}, uDecalPull.z, pullDist);
  // the gap along the sight line: deeper the more slanted the view
  float pullCos = abs(dot(normalize(transformedNormal), mvPosition.xyz / pullDist));
  pull = pull * ${DECAL_PULL_MARGIN.toFixed(2)} / max(pullCos, 0.35);
  mvPosition.xyz *= max(0.5, 1.0 - pull / pullDist);
  gl_Position = projectionMatrix * mvPosition;
}`,
        );
    };
    material.needsUpdate = true;
  }

  // the water sheets made so far (one per decal, whatever floors it reaches)
  private sheets = new Map<number, { hosts: THREE.Object3D[] }>();
  // every mesh put in the scene, to take out again (see reset)
  private meshes: THREE.Object3D[] = [];

  // show or hide every decal (the editor's layer toggle)
  // (shown again, which of them are drawn is up to cull, next frame)
  setVisible(visible: boolean) {
    this.visibleNow = visible;
    if (!visible) for (const mesh of this.meshes) mesh.visible = false;
  }
  private visibleNow = true;

  // Each decal piece is drawn only while the surface it lies on is: a decal
  // on a wall panel culled (its cell out of sight, or the eye behind its
  // plane - the far side of the wall) costs nothing either, instead of
  // its hundreds of relief-following triangles going down the pipeline to
  // be hidden by the depth test. And a piece on a surface showing one of its
  // distant versions (a THREE.LOD) is swapped for one cut from that version
  // - a few dozen triangles instead of hundreds, and lying exactly on what's
  // drawn there. Called every frame, after the surfaces' own culling.
  cull(camera: THREE.Camera) {
    for (const piece of this.pieces) {
      const shown = this.visibleNow && piece.hosts.some((h) => h.visible);
      piece.mesh.visible = shown;
      if (!shown || !piece.lod) continue;
      // (the renderer updates the LOD again while drawing: the same level,
      // the camera hasn't moved since)
      piece.lod.update(camera);
      const level = piece.lod.getCurrentLevel();
      let geometry = piece.levels[level];
      if (geometry === undefined) {
        geometry = this.cut(piece.projection, piece.lod.levels[level].object as THREE.Mesh);
        piece.levels[level] = geometry;
      }
      if (geometry) piece.mesh.geometry = geometry;
      else piece.mesh.visible = false;
    }
  }
  // the decal pieces in the scene, each with the surface objects (the
  // scene's own, under `parent`) whose culling it follows, and - on a
  // surface with distant versions - its geometry per level of detail (null:
  // the decal misses that level; undefined: not cut yet)
  private pieces: {
    mesh: THREE.Mesh;
    hosts: THREE.Object3D[];
    lod: THREE.LOD | null;
    levels: (THREE.BufferGeometry | null | undefined)[];
    projection: Projection;
  }[] = [];

  // the object a surface mesh is culled as: its ancestor right under the
  // decals' parent (a LOD, a window's frame...), or the mesh itself
  private hostOf(mesh: THREE.Object3D): THREE.Object3D {
    let o = mesh;
    while (o.parent && o.parent !== this.opts.parent) o = o.parent;
    return o;
  }

  // The map's decals changed (one put in, moved, taken out): all of them redone
  // on the surfaces already in the scene. Unchanged ones come out of the
  // geometry cache, so only what's new costs anything.
  reset(specs: DecalSpec[]) {
    this.placementVersion++;
    for (const mesh of this.meshes) this.opts.parent.remove(mesh);
    this.meshes = [];
    this.pieces = [];
    this.projections.clear();
    this.built.length = 0;
    this.sheets.clear();
    this.clearAlphaMaterials();
    return this.add(specs);
  }

  private clearAlphaMaterials() {
    for (const material of this.alphaMaterials) material.dispose();
    this.alphaMaterials.clear();
  }

  private build(p: Projection, mesh: THREE.Mesh) {
    if (p.water) {
      // Standing water is level: one flat sheet over the whole puddle, just
      // above the floor's highest bumps, instead of a skin that follows them
      // (the sheet shows while any of the floors under it does)
      const existing = this.sheets.get(p.index);
      if (existing) {
        existing.hosts.push(this.hostOf(mesh));
        return;
      }
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(p.size.x, p.size.y), p.material);
      this.disposables.push(sheet.geometry);
      sheet.rotation.copy(p.orientation);
      const up = new THREE.Vector3(0, 0, 1).applyEuler(p.orientation);
      sheet.position.copy(p.position).addScaledVector(up, this.opts.waterLift ?? 0.02);
      sheet.userData.decalIndex = p.index;
      sheet.userData.decalHost = true;
      sheet.visible = this.visibleNow;
      this.opts.parent.add(sheet);
      registerStaticMatrices(sheet);
      this.meshes.push(sheet);
      const piece = { mesh: sheet, hosts: [this.hostOf(mesh)], lod: null, levels: [], projection: p };
      this.pieces.push(piece);
      this.sheets.set(p.index, piece);
      this.built.push({ decal: p.decal, key: p.key, triangles: 2 });
      return;
    }
    const geometry = this.cut(p, mesh);
    if (!geometry) return;
    const triangles = geometry.getAttribute("position").count / 3;
    const decal = new THREE.Mesh(geometry, p.material);
    // an interactive decal: the viewport finds it by this when touched
    if (p.action) decal.userData.action = p.action;
    // the map editor picks it by this
    decal.userData.decalIndex = p.index;
    // (culled with its surface - see cull - not on its own by the viewport)
    decal.userData.decalHost = true;
    decal.visible = this.visibleNow;
    this.opts.parent.add(decal);
    registerStaticMatrices(decal);
    this.meshes.push(decal);
    // (the detailed surface is a LOD's level 0: its distant levels get
    // their own cut of the decal as they're first shown)
    const lod = mesh.parent instanceof THREE.LOD && mesh.parent.levels[0]?.object === mesh ? mesh.parent : null;
    this.pieces.push({ mesh: decal, hosts: [this.hostOf(mesh)], lod, levels: [geometry], projection: p });
    this.built.push({ decal: p.decal, key: p.key, triangles });
  }

  // the decal's geometry projected onto a surface mesh (shared through the
  // geometry cache); null where it misses it
  private cut(p: Projection, mesh: THREE.Mesh): THREE.BufferGeometry | null {
    mesh.updateWorldMatrix(true, false);
    const cache = this.opts.geometryCache;
    const key = cache
      ? [
          mesh.geometry.uuid,
          mesh.matrixWorld.elements.map((v) => v.toFixed(4)).join(","),
          p.position.toArray().map((v) => v.toFixed(4)).join(","),
          p.orientation.toArray().slice(0, 3).map((v) => (v as number).toFixed(4)).join(","),
          p.size.toArray().map((v) => v.toFixed(4)).join(","),
        ].join("|")
      : "";
    let geometry = cache?.get(key);
    if (geometry === undefined) {
      geometry = projectDecal(mesh, p.position, p.orientation, p.size);
      if (geometry.getAttribute("position").count === 0) {
        // this panel is out of the decal's reach after all
        geometry.dispose();
        geometry = null;
      }
      if (cache) cache.set(key, geometry);
      else if (geometry) this.disposables.push(geometry);
    }
    return geometry;
  }
}
