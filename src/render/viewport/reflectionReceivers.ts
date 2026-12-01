import { Box3, Frustum, LOD, Matrix4, Vector3, type Mesh, type Object3D, type PerspectiveCamera } from "three";
import { PUDDLE_PROP } from "../../game/puddle";
import type { GameMap } from "../../game/types";
import { textureTuningSnapshot } from "../textureTuning";
import { roomMetalMeshes, supportsSurfaceSsr } from "./roomMetal";
import { receiverBoundsInFrustum, receiverCellInSight } from "./receiverVisibility";
import { surfaceSsrKind } from "./surfaceSsr";

export const PUDDLE_MESH = "reflectivePuddle";

export function createReflectionReceivers() {
  const frustum = new Frustum();
  const projection = new Matrix4();
  const bounds = new Box3();
  const lodPosition = new Vector3();
  let surfaceKey: string | undefined;
  let structureKey: GameMap["structureKey"];
  let tuning: ReturnType<typeof textureTuningSnapshot> | undefined;
  let propSpecs: GameMap["props"];
  let propRevision = -1;
  let previousScanRoom = false;
  let previousMaterialKey: string | undefined;
  let roomProps = new Map<number, Mesh[]>();
  let puddles: { index: number; mesh: Mesh; cell: string }[] = [];
  let surfaces: {
    root: Object3D;
    cell: string;
    kind: ReturnType<typeof surfaceSsrKind>;
    metal: Mesh[];
    screen: Mesh[];
  }[] = [];
  let hasPuddle = false;
  let hasRoomSurface = false;

  function update(map: GameMap, roots: readonly Object3D[], objects: ReadonlyMap<number, Object3D>,
    placementRevision: number, materialKey: string, scanRoom: boolean, scanScreen: boolean, polish: boolean) {
    const key = `${roots.length}|${materialKey}|${scanRoom}|${scanScreen}`;
    const nextTuning = textureTuningSnapshot();
    const tuningChanged = tuning !== nextTuning;
    if (key !== surfaceKey || tuningChanged || structureKey !== map.structureKey) {
      surfaces = [];
      hasRoomSurface = false;
      if (scanRoom || scanScreen) for (const root of roots) {
        const facing = root.userData.facing as { n: { y: number } } | undefined;
        if (!facing || root.userData.editHidden) continue;
        const metal = scanRoom ? roomMetalMeshes(root) : [];
        const screen = scanScreen ? roomMetalMeshes(root, material => supportsSurfaceSsr(material, polish)) : [];
        if (metal.length) hasRoomSurface = true;
        if (metal.length || screen.length) {
          surfaces.push({ root, cell: root.userData.cullCell as string, kind: surfaceSsrKind(facing.n.y), metal, screen });
        }
      }
    }
    if (propSpecs !== map.props || propRevision !== placementRevision || scanRoom !== previousScanRoom ||
        materialKey !== previousMaterialKey || tuningChanged) {
      roomProps = new Map();
      puddles = [];
      hasPuddle = false;
      map.props?.forEach((spec, index) => {
        const object = objects.get(index);
        if (spec.prop === PUDDLE_PROP) {
          hasPuddle = true;
          const mesh = object?.getObjectByName(PUDDLE_MESH) as Mesh | undefined;
          if (mesh) puddles.push({ index, mesh, cell: `${spec.cell.x},${spec.cell.y}` });
        } else if (scanRoom && object) {
          const meshes = roomMetalMeshes(object);
          if (meshes.length) roomProps.set(index, meshes);
        }
      });
    }
    structureKey = map.structureKey;
    surfaceKey = key;
    tuning = nextTuning;
    propSpecs = map.props;
    propRevision = placementRevision;
    previousScanRoom = scanRoom;
    previousMaterialKey = materialKey;
    return { surfaces, roomProps, puddles, hasRoomReceiver: hasPuddle || roomProps.size > 0 || hasRoomSurface };
  }

  function visibility(camera: PerspectiveCamera, sightCells: ReadonlySet<string>) {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    return (mesh: Mesh, cell: string) => {
      if (!receiverCellInSight(cell, sightCells) || !mesh.layers.test(camera.layers)) return false;
      for (let object: Object3D | null = mesh; object; object = object.parent) {
        const parent: Object3D | null = object.parent;
        if (parent instanceof LOD && parent.autoUpdate) {
          const distance = camera.position.distanceTo(parent.getWorldPosition(lodPosition)) / camera.zoom;
          if (parent.getObjectForDistance(distance) !== object) return false;
        } else if (!object.visible) return false;
      }
      mesh.updateWorldMatrix(true, false);
      // A sphere around a floor tile can reach into view even when the entire
      // tile is below the camera. Use the geometry's tighter bounds.
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      bounds.copy(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrixWorld);
      return receiverBoundsInFrustum(bounds, frustum.planes);
    };
  }
  return { update, visibility };
}
