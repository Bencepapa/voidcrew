import { InstancedMesh, LOD, Mesh, Vector3, type Object3D, type PerspectiveCamera, type Scene } from "three";
import type { GameMap } from "../../game/types";

type Member = { root: Object3D; model: Mesh | LOD; levels: Mesh[] };
type Bucket = { members: Member[]; draws: InstancedMesh[] };

export function createGrassInstances(scene: Scene, props: ReadonlyMap<number, Object3D>) {
  let snapshot: GameMap | undefined;
  const buckets: Bucket[] = [];
  const active: { model: Object3D; draw: InstancedMesh }[] = [];
  const eye = new Vector3();
  const origin = new Vector3();

  function rebuild(map: GameMap) {
    for (const bucket of buckets) for (const draw of bucket.draws) {
      draw.removeFromParent();
      draw.dispose();
    }
    buckets.length = 0;
    snapshot = map;
    const groups = new Map<string, Member[]>();
    for (const [index, root] of props) {
      const texture = map.props?.[index]?.texture;
      if (texture !== "fantasygrass_mid" && texture !== "fantasygrass_tall") continue;
      const model = root.children.find(child => child.userData.foliageMesh);
      if (!(model instanceof Mesh || model instanceof LOD)) continue;
      const levels = (model instanceof LOD ? model.levels.map(level => level.object) : [model]);
      if (!levels.every((mesh): mesh is Mesh => mesh instanceof Mesh &&
        (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).every(material => !material.transparent && material.depthWrite))) continue;
      root.updateWorldMatrix(true, true);
      const key = [Math.floor(root.position.x / 4), Math.floor(root.position.z / 4), ...levels.map(level => level.geometry.id)].join(":");
      const member = { root, model, levels };
      const group = groups.get(key);
      if (group) group.push(member);
      else groups.set(key, [member]);
    }
    for (const members of groups.values()) {
      if (members.length < 2) continue;
      const draws = members[0].levels.map((mesh, level) => {
        const draw = new InstancedMesh(mesh.geometry, mesh.material, members.length);
        members.forEach((member, index) => draw.setMatrixAt(index, member.levels[level].matrixWorld));
        draw.computeBoundingSphere();
        draw.visible = false;
        scene.add(draw);
        return draw;
      });
      buckets.push({ members, draws });
    }
  }

  function prepare(camera: PerspectiveCamera, map: GameMap) {
    if (snapshot?.props !== map.props || !snapshot) rebuild(map);
    eye.setFromMatrixPosition(camera.matrixWorld);
    for (const { members, draws } of buckets) {
      let level = -1;
      for (const { root, model, levels } of members) {
        if (!root.visible || !model.visible || !model.layers.test(camera.layers)) { level = -1; break; }
        const mesh = model instanceof LOD
          ? model.getObjectForDistance(eye.distanceTo(origin.setFromMatrixPosition(model.matrixWorld)) / camera.zoom)
          : model;
        const index = levels.indexOf(mesh as Mesh);
        if (level !== -1 && index !== level) { level = -1; break; }
        level = index;
      }
      if (level < 0) continue;
      const draw = draws[level];
      draw.visible = true;
      for (const { model } of members) {
        model.visible = false;
        active.push({ model, draw });
      }
    }
  }

  function restore() {
    for (const { model, draw } of active) {
      model.visible = true;
      draw.visible = false;
    }
    active.length = 0;
  }
  return { prepare, restore, invalidate() { snapshot = undefined; }, dispose() {
    restore();
    for (const bucket of buckets) for (const draw of bucket.draws) {
      draw.removeFromParent();
      draw.dispose();
    }
    buckets.length = 0;
    snapshot = undefined;
  } };
}
