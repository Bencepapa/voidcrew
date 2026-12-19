// What an uploaded GLB (a model prop's, a door frame's) has to pass.
import { inspectGlb, MODEL_MAX_TEXTURE, type ModelInfo, type ModelProblem } from "../game/propModel";
import type * as THREE from "three";
import { materialTextures, parseModel } from "../render/viewport/propModelAsset";

type Checked = { problem: ModelProblem } | { problem?: never; info: ModelInfo; scene: THREE.Group };

export async function checkModelFile(data: ArrayBuffer): Promise<Checked> {
  const checked = inspectGlb(data);
  if ("problem" in checked) return { problem: checked.problem as ModelProblem };
  const scene = await parseModel(data);
  const three = await import("three");
  let tooLarge = false;
  scene.traverse((object) => {
    const material = (object as InstanceType<typeof three.Mesh>).material;
    for (const entry of Array.isArray(material) ? material : material ? [material] : []) {
      for (const texture of materialTextures(entry)) {
        const image = texture.image as { width?: number; height?: number } | undefined;
        if (Math.max(image?.width ?? 0, image?.height ?? 0) > MODEL_MAX_TEXTURE) tooLarge = true;
      }
    }
  });
  return tooLarge ? { problem: "textureSize" as ModelProblem } : { info: checked.info, scene };
}
