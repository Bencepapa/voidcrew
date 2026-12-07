import {
  Box3, DoubleSide, Matrix4, Mesh, MeshDepthMaterial, MeshDistanceMaterial, Quaternion, Sphere, Vector3,
  type BufferGeometry, type Camera, type Intersection, type Material, type MeshStandardMaterial, type Raycaster,
} from "three";
import { propBillboardVertexShader } from "./propBillboardShader";

export const createPropBillboardView = () => ({ value: new Vector3(0, 1, 0) });
type BillboardView = ReturnType<typeof createPropBillboardView>;
type BillboardUniforms = { view: BillboardView; icon: { value: Vector3 }; width: number; height: number };
const billboardUniforms = new WeakMap<Material, BillboardUniforms>();

export function copyPropBillboardShader(source: Material, target: Material) {
  const uniforms = billboardUniforms.get(source);
  if (!uniforms) return false;
  usePropBillboardShader(target, uniforms);
  return true;
}

function usePropBillboardShader(target: Material, uniforms: BillboardUniforms) {
  const compile = target.onBeforeCompile;
  const key = target.customProgramCacheKey();
  target.customProgramCacheKey = () => key + "|prop-billboard";
  target.onBeforeCompile = (shader, renderer) => {
    compile.call(target, shader, renderer);
    shader.uniforms.uPropBillboardView = uniforms.view;
    shader.uniforms.uPropBillboardIcon = uniforms.icon;
    shader.vertexShader = propBillboardVertexShader(shader.vertexShader);
  };
  billboardUniforms.set(target, uniforms);
}

const eye = new Vector3();
const pivot = new Vector3();
const scale = new Vector3();
const rotation = new Quaternion();
const localBox = new Box3();
const world = new Matrix4();
const yAxis = new Vector3(0, 1, 0);
const flatten = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

export class PropBillboard extends Mesh<BufferGeometry, MeshStandardMaterial> {
  private uniforms?: BillboardUniforms;
  private followsParent = false;

  configure(view: BillboardView, lift: number) {
    this.geometry.computeBoundingBox();
    const { x: width, y: height } = this.geometry.boundingBox!.getSize(scale);
    const iconScale = Math.min(1, 0.95 / Math.max(width, height));
    const iconLift = 0.02 * iconScale;
    this.uniforms = { view, icon: { value: new Vector3(iconScale, iconLift, lift) }, width, height };
    usePropBillboardShader(this.material, this.uniforms);
    const cutout = { map: this.material.map, alphaTest: this.material.alphaTest, side: DoubleSide };
    this.customDepthMaterial = new MeshDepthMaterial(cutout);
    this.customDistanceMaterial = new MeshDistanceMaterial(cutout);
    copyPropBillboardShader(this.material, this.customDepthMaterial);
    copyPropBillboardShader(this.material, this.customDistanceMaterial);
    const radius = Math.hypot(width, height) / 2;
    this.geometry.boundingSphere = new Sphere(new Vector3(), Math.max(radius, Math.hypot(radius * iconScale, lift - iconLift)));
  }

  configureLike(parent: PropBillboard) {
    this.uniforms = parent.uniforms!;
    this.followsParent = true;
    usePropBillboardShader(this.material, this.uniforms);

    if (!this.geometry.boundingBox) this.geometry.computeBoundingBox();
    const { min, max } = this.geometry.boundingBox!;
    const { x: iconScale, y: iconLift, z: lift } = this.uniforms.icon.value;
    const x = Math.max(Math.abs(min.x), Math.abs(max.x));
    const y = Math.max(Math.abs(min.y), Math.abs(max.y));
    const z = Math.max(Math.abs(min.z), Math.abs(max.z));
    const flatY = Math.max(Math.abs(min.z * iconScale + iconLift - lift), Math.abs(max.z * iconScale + iconLift - lift));
    this.geometry.boundingSphere = new Sphere(new Vector3(), Math.max(
      parent.geometry.boundingSphere!.radius, Math.hypot(x, y, z), Math.hypot(x * iconScale, flatY, y * iconScale),
    ));
  }

  override copy(source: this, recursive?: boolean): this {
    super.copy(source, recursive);
    this.uniforms = source.uniforms;
    this.followsParent = source.followsParent;
    this.customDepthMaterial = source.customDepthMaterial;
    this.customDistanceMaterial = source.customDistanceMaterial;
    return this;
  }

  cloneLevel(geometry: BufferGeometry) {
    const level = this.clone();
    level.geometry = geometry;
    geometry.boundingSphere = this.geometry.boundingSphere?.clone() ?? null;
    return level;
  }

  private facingMatrix(camera?: Camera | null, origin?: Vector3) {
    const { view, icon } = this.uniforms!;
    const flat = view.value.z > 0.5 && camera;
    pivot.setFromMatrixPosition(this.matrixWorld);
    scale.setFromMatrixScale(this.matrixWorld);
    if (flat) {
      rotation.setFromAxisAngle(yAxis, Math.atan2(view.value.x, view.value.y)).multiply(flatten);
      pivot.y += (icon.value.y - icon.value.z) * scale.y;
      scale.multiplyScalar(icon.value.x);
    } else {
      if (camera) eye.setFromMatrixPosition(camera.matrixWorld);
      else if (origin) eye.copy(origin);
      else eye.copy(pivot);
      const dx = eye.x - pivot.x, dz = eye.z - pivot.z;
      rotation.setFromAxisAngle(yAxis, Math.hypot(dx, dz) > 1e-6 ? Math.atan2(dx, dz) : 0);
    }
    return world.compose(pivot, rotation, scale);
  }

  override raycast(raycaster: Raycaster, hits: Intersection[]) {
    const saved = this.matrixWorld;
    this.matrixWorld = this.facingMatrix(raycaster.camera, raycaster.ray.origin);
    try {
      super.raycast(raycaster, hits);
    } finally {
      this.matrixWorld = saved;
    }
  }

  expandBounds(bounds: Box3, camera?: Camera) {
    if (this.followsParent) {
      if (camera) bounds.union(localBox.copy(this.geometry.boundingBox!).applyMatrix4(this.facingMatrix(camera)));
      else {
        const sphere = this.geometry.boundingSphere!;
        scale.setFromMatrixScale(this.matrixWorld);
        pivot.setFromMatrixPosition(this.matrixWorld);
        localBox.setFromCenterAndSize(pivot, scale.setScalar(2 * sphere.radius * Math.max(scale.x, scale.y, scale.z)));
        bounds.union(localBox);
      }
      return;
    }
    const { width, height, icon } = this.uniforms!;
    const radius = camera ? width / 2 : Math.max(width, height * icon.value.x) / 2;
    localBox.min.set(-radius, -height / 2, camera ? 0 : -radius);
    localBox.max.set(radius, height / 2, camera ? 0 : radius);
    if (camera) {
      bounds.union(localBox.applyMatrix4(this.facingMatrix(camera)));
    } else {
      scale.setFromMatrixScale(this.matrixWorld);
      bounds.union(localBox.applyMatrix4(world.makeScale(scale.x, scale.y, scale.z).copyPosition(this.matrixWorld)));
    }
  }
}
