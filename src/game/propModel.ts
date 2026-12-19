// GLB models used as props (PropType kind "model"): the limits an upload has to
// keep, a check of the file before three.js sees it, and how it is fitted into
// the prop's box. No three.js here, so it can be tested on its own.

export const MODEL_MAX_BYTES = 2 * 1024 * 1024;
export const MODEL_MAX_TRIANGLES = 10_000;
export const MODEL_MAX_MATERIALS = 4;
export const MODEL_MAX_TEXTURE = 1024;
/** The file's name in a published revision's folder. */
export const MODEL_FILE = "model.glb";
export const MODEL_MIME = "model/gltf-binary";

export type ModelProblem = "notGlb" | "tooBig" | "external" | "compressed" | "skinned" | "empty" | "triangles" | "materials" | "textureSize";

export interface ModelInfo {
  bytes: number;
  triangles: number;
  materials: number;
}

const UNSUPPORTED = ["KHR_draco_mesh_compression", "EXT_meshopt_compression", "KHR_meshopt_compression", "KHR_texture_basisu"];

interface Gltf {
  extensionsUsed?: string[];
  buffers?: { uri?: string }[];
  images?: { uri?: string }[];
  materials?: unknown[];
  skins?: unknown[];
  accessors?: { count: number }[];
  meshes?: { primitives: { mode?: number; indices?: number; attributes: { POSITION?: number } }[] }[];
  nodes?: { mesh?: number }[];
}

function readGltf(data: ArrayBuffer): Gltf | undefined {
  if (data.byteLength < 20) return;
  const view = new DataView(data);
  // "glTF", version 2, then the JSON chunk
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2 || view.getUint32(16, true) !== 0x4e4f534a) return;
  const length = view.getUint32(12, true);
  if (20 + length > data.byteLength) return;
  try {
    return JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, length))) as Gltf;
  } catch {
    return;
  }
}

function triangleCount(gltf: Gltf): number {
  const ofMesh = (gltf.meshes ?? []).map((mesh) => mesh.primitives.reduce((sum, primitive) => {
    const count = gltf.accessors?.[primitive.indices ?? primitive.attributes.POSITION ?? -1]?.count ?? 0;
    const mode = primitive.mode ?? 4;
    return sum + (mode === 4 ? Math.floor(count / 3) : mode === 5 || mode === 6 ? Math.max(0, count - 2) : 0);
  }, 0));
  // (a mesh used by several nodes is drawn as many times)
  return (gltf.nodes ?? []).reduce((sum, node) => sum + (node.mesh === undefined ? 0 : ofMesh[node.mesh] ?? 0), 0);
}

/** What is wrong with an uploaded file (its textures' size is checked after loading), or what it holds. */
export function inspectGlb(data: ArrayBuffer): { problem: ModelProblem } | { info: ModelInfo } {
  if (data.byteLength > MODEL_MAX_BYTES) return { problem: "tooBig" };
  const gltf = readGltf(data);
  if (!gltf) return { problem: "notGlb" };
  const outside = (entry: { uri?: string }) => entry.uri !== undefined && !entry.uri.startsWith("data:");
  if (gltf.buffers?.some(outside) || gltf.images?.some(outside)) return { problem: "external" };
  if (gltf.extensionsUsed?.some((name) => UNSUPPORTED.includes(name))) return { problem: "compressed" };
  if (gltf.skins?.length) return { problem: "skinned" };
  const triangles = triangleCount(gltf);
  if (!triangles) return { problem: "empty" };
  if (triangles > MODEL_MAX_TRIANGLES) return { problem: "triangles" };
  const materials = gltf.materials?.length ?? 0;
  if (materials > MODEL_MAX_MATERIALS) return { problem: "materials" };
  return { info: { bytes: data.byteLength, triangles, materials } };
}

type Vec3 = readonly [number, number, number];

/** The uniform scale and offset that stand a model's bounds, centred, on the floor of a box `size` big. */
export function fitModel(min: Vec3, max: Vec3, size: Vec3): { scale: number; offset: [number, number, number] } {
  const ratios = [0, 1, 2].map((axis) => size[axis] / (max[axis] - min[axis])).filter((r) => Number.isFinite(r) && r > 0);
  const scale = ratios.length ? Math.min(...ratios) : 1;
  return {
    scale,
    offset: [-((min[0] + max[0]) / 2) * scale, -min[1] * scale, -((min[2] + max[2]) / 2) * scale],
  };
}

export const modelYaw = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? ((value % 360) + 360) % 360 : 0;
