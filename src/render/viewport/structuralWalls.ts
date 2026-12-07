import type { DoorType } from "../../game/doorTypes";
import type { ViewportSettings } from "./settings";
import * as THREE from "three";
import type { EdgeSegment } from "../reliefMesh";
import { buildCornerJoins, edgeModes, mergeCornerJoins, type JoinedStrips, type JoinPanel } from "../cornerJoins";
import { type PanelVariant, variantRows, variantHeight, createBandPlane, type WallSlot, type WallKit, LOD_FACTOR, SMOOTH_LODS, SMOOTH_LOD_MIN_CELLS, CORNER_JOINS, type FarLevel } from "./walls";
import type { ReliefStats } from "./contracts";
import type { createStructuralSurfaces } from "./structuralSurfaces";
import type { createReliefGeometry } from "./reliefGeometry";
import type { ReliefSeamSettings } from "../../game/reliefSeamSettings";
import type { WallSeam } from "../reliefSeams";
import { planWallSeams } from "./wallSeamPlan";
import { registerStaticMatrices } from "./staticSceneMatrices";

interface StructuralWallsContext {
  settings: ViewportSettings;
  doorPreview: DoorType | undefined;
  disposed: boolean;
  group: THREE.Group;
  track: <T>(work: Promise<T> | (() => Promise<T>)) => Promise<T>;
  wallHeight: number;
  primaryKit: WallKit;
  geometries: THREE.BufferGeometry[];
  wallGeo: THREE.BufferGeometry<THREE.NormalBufferAttributes, THREE.BufferGeometryEventMap> | null;
  reliefStats: ReliefStats | null;
  placeWalls: ReturnType<typeof createStructuralSurfaces>["placeWalls"];
  kits: WallKit[];
  buildRelief: ReturnType<typeof createReliefGeometry>["buildRelief"];
  farReliefLevels: ReturnType<typeof createReliefGeometry>["farReliefLevels"];
  seamOverride?: ReliefSeamSettings;
  boundaries: ReturnType<typeof createStructuralSurfaces>["wallBoundaries"];
  invalidateCulling(): void;
}

export function createStructuralWalls(context: StructuralWallsContext) {
  const {
    settings, doorPreview,
    group, track, wallHeight, primaryKit, geometries, wallGeo, placeWalls, kits, buildRelief,
    farReliefLevels,
  } = context;

  // Wall panels' side edges: joined to their neighbors' (CORNER_JOINS) -
  // a stepped relief's profile a step every this many cells (its distant
  // version's grid is LOD_FACTOR times coarser, so both end on the same
  // line) - or eased flush the old way.
  const joinWalls =
    CORNER_JOINS && !(import.meta.env.DEV && (window as { __voidcrewNoJoins?: boolean }).__voidcrewNoJoins);
  const joinEdgeCells = (() => {
    if (settings.reliefMode !== "smooth") return LOD_FACTOR;
    const most = Math.max(1, Math.floor(settings.wallDetail / SMOOTH_LOD_MIN_CELLS));
    return SMOOTH_LODS.reduce((d, level) => Math.max(d, Math.min(level.divisor, most)), 1);
  })();
  // (`modes`: the corners its edges were picked to land on - see edgeModes)
  const wallShape = (height: number, rows: [number, number] | undefined, modes: [number, number] = [0, 0], seam?: WallSeam) =>
    joinWalls
      ? { height, flushEdges: false, joinEdges: joinEdgeCells, rows, seam, ...(modes[0] || modes[1] ? { edgeModes: modes } : {}) }
      : { height, flushEdges: true, rows };
  const formKey = (variant: PanelVariant, modes: [number, number], seam?: WallSeam) => `${variant}|${modes}|${JSON.stringify(seam)}`;
  // Each geometry variant can end on a different profile.
  const wallEdges = new Map<THREE.BufferGeometry, { edge: EdgeSegment[]; seamEdges?: [EdgeSegment[], EdgeSegment[]] }>();

  // a kit's wall panel geometry per variant (and corner modes), built once
  const wallGeometries = new Map<WallKit, Map<string, Promise<THREE.BufferGeometry | null>>>();
  function wallGeometry(kit: WallKit, variant: PanelVariant, modes: [number, number] = [0, 0], seam?: WallSeam): Promise<THREE.BufferGeometry | null> {
    let byVariant = wallGeometries.get(kit);
    if (!byVariant) {
      byVariant = new Map();
      wallGeometries.set(kit, byVariant);
    }
    const key = formKey(variant, modes, seam);
    let geo = byVariant.get(key);
    if (!geo) {
      const rows = variantRows(variant);
      const height = variantHeight(variant) * wallHeight;
      if (wallGeo) {
        // flat/beveled walls: partial panels are flat bands
        const band = rows ? createBandPlane(height, rows) : wallGeo;
        if (rows) geometries.push(band);
        geo = Promise.resolve(band);
      } else {
        const keepEdge = (relief: Awaited<ReturnType<typeof buildRelief>>) => {
          if (relief?.edge) {
            wallEdges.set(relief.geometry, { edge: relief.edge, seamEdges: relief.seamEdges });
          }
          return relief;
        };
        if (!rows) {
          geo = (seam ? wallGeometry(kit, "full") : Promise.resolve())
            .then(() => buildRelief(kit, wallShape(height, undefined, modes, seam))).then((relief) => {
            if (!keepEdge(relief)) return null;
            if (kit === primaryKit && !seam && !modes[0] && !modes[1]) {
              context.reliefStats = { trianglesPerWall: relief!.triangles, levelCount: relief!.levelCount, baked: relief!.baked };
            }
            return relief!.geometry;
          });
        } else {
          // after the whole panel, whose AO map the band borrows
          geo = wallGeometry(kit, "full")
            .then((full) => (full ? buildRelief(kit, wallShape(height, rows, modes, seam)) : null))
            .then((relief) => keepEdge(relief)?.geometry ?? null);
        }
      }
      byVariant.set(key, geo);
    }
    return geo;
  }
  // ... and its distant, low-detail relief (none for flat walls)
  const farWallGeometries = new Map<WallKit, Map<string, Promise<FarLevel[]>>>();
  function farWallGeometry(kit: WallKit, variant: PanelVariant, modes: [number, number], seam?: WallSeam): Promise<FarLevel[]> {
    if (wallGeo) return Promise.resolve([]);
    let byVariant = farWallGeometries.get(kit);
    if (!byVariant) {
      byVariant = new Map();
      farWallGeometries.set(kit, byVariant);
    }
    const key = formKey(variant, modes, seam);
    let geo = byVariant.get(key);
    if (!geo) {
      const rows = variantRows(variant);
      const height = variantHeight(variant) * wallHeight;
      geo = farReliefLevels(kit, wallShape(height, rows, modes, seam));
      byVariant.set(key, geo);
    }
    return geo;
  }

  const joinPanels: JoinPanel[] = [];
  const joinedStrips: JoinedStrips[] = [];
  // Every wall panel's corner modes, from where the panels stand alone (so
  // each corner's two faces are built to meet on their mitre)
  const panelModes = new Map<WallSlot, [number, number]>();
  if (joinWalls && !wallGeo) {
    const all = kits.flatMap((kit) => kit.slots);
    const modes = edgeModes(all.map((slot) => ({ ...slot, width: 1, height: variantHeight(slot.variant ?? "full") * wallHeight })));
    all.forEach((slot, i) => panelModes.set(slot, modes[i]));
  }
  const placePanels = async () => {
    const wallsPlaced: Promise<unknown>[] = [];
    const seams = joinWalls && !wallGeo && context.seamOverride?.reliefSeamWidth !== 0
      ? await planWallSeams(
        kits.flatMap(kit => kit.slots.map(slot => ({ kit, slot, modes: panelModes.get(slot)! }))),
        wallHeight, context.seamOverride, ({ kit, slot }) => {
          const variant = slot.variant ?? "full";
          return buildRelief(kit, wallShape(variantHeight(variant) * wallHeight, variantRows(variant)));
        }, context.boundaries,
      )
      : new Map<WallSlot, WallSeam>();
    if (context.disposed) return;
    for (const kit of kits) {
      const byForm = new Map<string, { variant: PanelVariant; modes: [number, number]; seam?: WallSeam; slots: WallSlot[] }>();
      for (const slot of kit.slots) {
        const variant = slot.variant ?? "full";
        const modes = panelModes.get(slot) ?? [0, 0];
        const seam = seams.get(slot);
        const key = formKey(variant, modes, seam);
        if (!byForm.has(key)) byForm.set(key, { variant, modes, seam, slots: [] });
        byForm.get(key)!.slots.push(slot);
      }
      for (const { variant, modes, seam, slots } of byForm.values()) {
        const placed = wallGeometry(kit, variant, modes, seam)
          .then(async (geo) => [geo, geo ? await farWallGeometry(kit, variant, modes, seam) : []] as const)
          .then(([geo, far]) => {
            if (!geo || context.disposed) return;
            placeWalls(geo, far, wallGeo ? kit.wallMat : [kit.wallMat, kit.sideMat], slots, seam, modes);
            const edges = wallEdges.get(geo);
            if (!edges) return;
            for (const slot of slots) {
              joinPanels.push({
                x: slot.x,
                z: slot.z,
                y: slot.y,
                rotY: slot.rotY,
                width: 1,
                ...edges,
                modes,
                material: kit.wallMat,
              });
            }
          })
          .catch((err) => console.error("Wall build failed:", err));
        wallsPlaced.push(placed);
      }
    }
    await Promise.all(wallsPlaced);
    // Once every wall panel is up: the strips joining their side edges
    // (cornerJoins.ts), one merged mesh per material. A meeting point's strip
    // is drawn while any of the (up to four) cells round it is in sight (see
    // applySight) - not with its panels' facing: it turns round a corner,
    // seen from either side.
    if (joinWalls && !wallGeo) {
      if (context.disposed) return;
      const joins = buildCornerJoins(joinPanels);
      let triangles = 0;
      for (const strips of mergeCornerJoins(joins)) {
        strips.mesh.userData.joinStrips = strips;
        joinedStrips.push(strips);
        geometries.push(strips.mesh.geometry);
        group.add(strips.mesh);
        registerStaticMatrices(strips.mesh);
        triangles += strips.triangles;
      }
      // (drawn from the next sight pass on)
      context.invalidateCulling();
      if (import.meta.env.DEV && !doorPreview) Object.assign(window, { __voidcrewJoins: { points: joins.length, triangles } });
    }
  };
  track(placePanels()).catch((err) => console.error("Wall seams failed:", err));

  return { joinEdgeCells, wallGeometry, joinedStrips };
}
