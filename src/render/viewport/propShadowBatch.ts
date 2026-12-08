import * as THREE from "three";
import { compactPropShadows, writePropShadowInstance } from "./propShadowInstances";
import { getPlacedPropShadow, useOldPropShadows, type createPropShadows } from "./propShadows";
import { profWork } from "./frameProfiler";

type ShadowMesh = THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
const reflectionBatches = new WeakMap<THREE.Scene, () => () => void>();

export function preparePropShadowReflection(scene: THREE.Scene) {
  return reflectionBatches.get(scene)?.();
}

export function createPropShadowBatch(
  scene: THREE.Scene, group: THREE.Group, props: ReadonlyMap<number, THREE.Object3D>,
  shadows: ReturnType<typeof createPropShadows>,
) {
  const matrix = new THREE.Matrix4();
  let material: THREE.MeshBasicMaterial | undefined;
  let draw: ShadowMesh | undefined;
  let opacity: THREE.InstancedBufferAttribute;
  let dirty = true;
  let old = useOldPropShadows();

  function removeDraw() {
    draw?.removeFromParent();
    draw?.dispose();
    draw?.geometry.dispose();
    draw = undefined;
  }

  function resize(capacity: number) {
    removeDraw();
    if (!material) {
      // The basic material still handles depth, tone mapping and fog. Apply
      // the original uniform opacity per instance before sampling the map.
      material = shadows.material.clone();
      material.customProgramCacheKey = () => "prop-shadow-instance-opacity";
      material.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nattribute float instanceOpacity;\nvarying float vInstanceOpacity;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvInstanceOpacity = instanceOpacity;");
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", "#include <common>\nvarying float vInstanceOpacity;")
          .replace("#include <map_fragment>", "diffuseColor.a *= vInstanceOpacity;\n#include <map_fragment>");
      };
    }
    const geometry = shadows.geometry.clone();
    opacity = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("instanceOpacity", opacity);
    draw = new THREE.InstancedMesh(geometry, material, capacity);
    draw.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    draw.name = "propContactShadowBatch";
    draw.userData.noSightCull = true;
    draw.raycast = () => {};
    draw.matrixAutoUpdate = false;
    group.add(draw);
    return draw;
  }

  const rebuild = profWork("propShadowBatchRebuild", () => {
    // Both the sight pass and reflection capture set visibility on the prop
    // root. Detached vegetation has no parent and never enters either list.
    let mesh = draw;
    const count = compactPropShadows(props.values(), root =>
      root.parent === group && root.visible && !!getPlacedPropShadow(root)?.opacity,
    (index, root) => {
      if (index === 0 && (!mesh || props.size > mesh.instanceMatrix.count)) {
        mesh = resize(Math.max(props.size, (mesh?.instanceMatrix.count ?? 0) * 2));
      }
      const shadow = getPlacedPropShadow(root)!;
      if (root.matrixAutoUpdate) root.updateMatrix();
      matrix.multiplyMatrices(root.matrix, shadow.matrix);
      writePropShadowInstance(mesh!.instanceMatrix.array, opacity.array, index, matrix.elements, shadow.opacity);
    });
    if (!mesh) return;
    mesh.count = count;
    mesh.visible = count > 0;
    if (count === 0) return;
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0, count * 16);
    mesh.instanceMatrix.needsUpdate = true;
    opacity.clearUpdateRanges();
    opacity.addUpdateRange(0, count);
    opacity.needsUpdate = true;
    // At a shared floor pixel, overlapping shadows blend the same fogged
    // black regardless of their order. Three.js sorts the batch as one item
    // against other transparent geometry, using this sphere's center.
    mesh.computeBoundingSphere();
  });

  function invalidate() {
    dirty = true;
  }

  const sync = profWork("propShadowSync", () => {
    const useOld = useOldPropShadows();
    if (useOld !== old) {
      old = useOld;
      for (const root of props.values()) {
        const shadow = getPlacedPropShadow(root);
        if (shadow?.legacy) shadow.legacy.visible = old && shadow.opacity > 0;
      }
      invalidate();
    }
    if (old) {
      if (draw) draw.visible = false;
    } else if (dirty) {
      rebuild();
      dirty = false;
    }
  });

  reflectionBatches.set(scene, () => {
    if (old) return () => {};
    invalidate();
    rebuild();
    return sync;
  });

  return {
    sync, invalidate,
    prepareWarmup() {
      if (!draw && [...props.values()].some(root => getPlacedPropShadow(root)?.opacity)) {
        const mesh = resize(props.size);
        mesh.count = 0;
        mesh.visible = false;
      }
    },
    dispose() {
      reflectionBatches.delete(scene);
      removeDraw();
      material?.dispose();
    },
  };
}
