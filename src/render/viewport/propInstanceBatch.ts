import { InstancedMesh, Matrix4, Sphere, type Material, type Mesh, type Scene } from "three";
import { registerStaticMatrices } from "./staticSceneMatrices";

export type PropInstanceStats = { draws: number; instances: number };

const mirrorX = new Matrix4().makeScale(-1, 1, 1);
function sameMaterial(a: Mesh["material"], b: Mesh["material"]) {
  if (a === b) return true;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let index = 0; index < a.length; index++) if (a[index] !== b[index]) return false;
  return true;
}

export class PropInstanceBatch {
  private material?: Material | Material[];
  private readonly members: Mesh[] = [];
  private draw?: InstancedMesh;
  private nextCount = 0;
  private changed = false;
  private counted = false;
  lastUsed = 0;

  constructor(
    private readonly scene: Scene, private readonly sample: Mesh, private readonly mirrored: boolean,
    private readonly capacity: number, material: Mesh["material"],
  ) {
    this.material = Array.isArray(material) ? material.slice() : material;
  }

  matches(material: Mesh["material"]) {
    return this.material !== undefined && sameMaterial(this.material, material);
  }

  add(mesh: Mesh, frame: number) {
    this.lastUsed = frame;
    // The ordered member list is an exact signature, with no hash collisions
    // or allocations when the camera keeps seeing the same instances.
    if (this.members[this.nextCount] !== mesh) {
      this.members[this.nextCount] = mesh;
      this.changed = true;
    }
    this.nextCount++;
  }

  submit(world: Matrix4, stats: PropInstanceStats, uploadEveryFrame: boolean) {
    const count = this.nextCount;
    this.nextCount = 0;
    this.changed ||= this.members.length !== count;
    this.members.length = count;
    if (count === 0 || !this.material) {
      if (this.draw) this.draw.count = 0;
      this.changed = false;
      return;
    }
    if (!this.draw || this.draw.instanceMatrix.count < count) {
      const capacity = Math.min(this.capacity, Math.max(count, (this.draw?.instanceMatrix.count ?? 0) * 2));
      this.removeDraw();
      const mesh = this.sample;
      const draw = new InstancedMesh(mesh.geometry, this.material, capacity);
      draw.customDepthMaterial = mesh.customDepthMaterial;
      draw.customDistanceMaterial = mesh.customDistanceMaterial;
      // three.js reverses winding at the draw level, so instance matrices stay positive.
      if (this.mirrored) draw.scale.x = -1;
      draw.layers.mask = mesh.layers.mask;
      draw.renderOrder = mesh.renderOrder;
      // The members have already passed culling for the presentation camera.
      // Give three.js a sort origin without an aggregate sphere to recompute.
      draw.frustumCulled = false;
      draw.boundingSphere = new Sphere();
      let callsBefore = 0;
      draw.onBeforeRender = renderer => { callsBefore = renderer.info.render.calls; };
      draw.onAfterRender = renderer => {
        const calls = renderer.info.render.calls - callsBefore;
        if (calls === 0) return;
        stats.draws += calls;
        if (!this.counted) {
          stats.instances += draw.count;
          this.counted = true;
        }
      };
      this.scene.add(draw);
      registerStaticMatrices(draw);
      this.draw = draw;
      this.changed = true;
    }
    const draw = this.draw;
    draw.count = count;
    if (this.changed || uploadEveryFrame) {
      for (let index = 0; index < count; index++) {
        const transform = this.members[index].matrixWorld;
        draw.setMatrixAt(index, this.mirrored ? world.multiplyMatrices(mirrorX, transform) : transform);
      }
      draw.instanceMatrix.needsUpdate = true;
    }
    this.changed = false;
    this.counted = false;
    draw.visible = true;
  }

  restore() {
    if (this.draw) this.draw.visible = false;
  }

  dispose() {
    this.material = undefined;
    this.members.length = 0;
    this.removeDraw();
  }

  private removeDraw() {
    this.draw?.removeFromParent();
    this.draw?.dispose();
    this.draw = undefined;
  }
}
