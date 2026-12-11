import type { Object3D } from "three";
import type { PropSpec } from "../../game/types";
import type { FloorOpening } from "./floorOperableGeometry";
import { refreshStaticPropPlacement, setStaticPropMoving } from "./staticSceneMatrices";

type Plate = { root: Object3D; top: Object3D; footprint: FloorOpening };

// Camera, loose items and floor props sample the same cap transform that the
// renderer uses. The game still evaluates plate triggers by cell.
export function createPlateSupport() {
  const plates = new Map<string, Plate>();
  let supports = new Map<Object3D, { base: number; top: Object3D }>();
  let lastRevision = -1;

  function add(key: string, root: Object3D) {
    const footprint = root.userData.plateFootprint as FloorOpening | undefined;
    const top = footprint && root.getObjectByName("plate_top");
    if (footprint && top) plates.set(key, { root, top, footprint });
  }

  function topAt(x: number, z: number, floor: number) {
    if (!plates.size) return;
    const plate = plates.get(`${Math.round(x)},${Math.round(z)}`);
    if (!plate || Math.abs(plate.root.position.y - floor) > 0.001) return;
    const [width, depth, shape] = plate.footprint;
    const dx = (2 * (x - plate.root.position.x)) / width;
    const dz = (2 * (z - plate.root.position.z)) / depth;
    const inside = shape === "round" ? dx * dx + dz * dz <= 1 : Math.abs(dx) <= 1 && Math.abs(dz) <= 1;
    if (inside) return plate.top;
  }

  function offsetAt(x: number, z: number, floor: number) {
    return topAt(x, z, floor)?.position.y ?? 0;
  }

  function updateProps(
    revision: number, objects: ReadonlyMap<number, Object3D>, specs: PropSpec[],
    floorY: (x: number, z: number) => number,
  ) {
    if (revision !== lastRevision) {
      const next = new Map<Object3D, { base: number; top: Object3D }>();
      if (plates.size) {
        for (const [index, object] of objects) {
          const spec = specs[index];
          if (!spec || spec.at !== "center" || spec.elevation || object.userData.floorOpening) continue;
          const base = floorY(spec.cell.x, spec.cell.y);
          const top = topAt(object.position.x, object.position.z, base);
          if (!top) continue;
          next.set(object, { base, top });
          if (!supports.has(object)) setStaticPropMoving(object, true);
        }
      }
      for (const [object, { base }] of supports) {
        if (next.has(object)) continue;
        if (object.position.y === base + object.userData.plateOffset) object.position.y = base;
        delete object.userData.plateOffset;
        setStaticPropMoving(object, false);
      }
      supports = next;
      lastRevision = revision;
    }
    for (const [object, { base, top }] of supports) {
      object.userData.plateOffset = top.position.y;
      const y = base + top.position.y;
      if (object.position.y === y) continue;
      object.position.y = y;
      refreshStaticPropPlacement(object);
    }
  }

  return { add, clear: () => plates.clear(), offsetAt, updateProps };
}
