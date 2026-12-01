import { FENCE_JITTER, FENCE_SPACING, isFoliageSpec, type FenceModelSpec } from "../../game/fences";

// Keep local turns that affect UVs or jitter. Move equivalent straight
// stretches into a shared model's local frame.
export function fenceModelShape(spec: FenceModelSpec, primarySet: string, isTextureSetId: (id: string | undefined) => boolean) {
  const resolved = (id: string | undefined) => id && isTextureSetId(id) ? id : primarySet;
  const foliage = isFoliageSpec(spec);
  const shape: FenceModelSpec = { form: spec.form, height: spec.height, thickness: foliage ? 0 : spec.thickness, texture: resolved(spec.texture) };
  const pose = { x: 0, z: 0, yaw: 0 };
  if (!foliage && spec.top && (spec.form === "block" || spec.thickness > 0)) shape.top = resolved(spec.top);
  if (spec.post && !foliage && spec.form !== "block") shape.post = { texture: resolved(spec.post.texture ?? spec.texture) };
  if (foliage) {
    shape.layers = spec.layers ?? 1;
    shape.spacing = shape.layers > 1 ? spec.spacing ?? FENCE_SPACING : FENCE_SPACING;
    shape.jitter = spec.jitter ?? FENCE_JITTER;
    if (shape.jitter > 0) shape.seed = spec.seed ?? 0;
  }
  if (spec.form === "block") {
    shape.thickness = 0;
    if (shape.top === shape.texture) delete shape.top;
    if (spec.hide?.length) shape.hide = [...spec.hide].sort();
  } else if (spec.form === "edge") {
    const side = spec.side ?? "N";
    if (foliage) {
      shape.side = side === "N" || side === "E" ? "N" : "S";
      if (side === "E" || side === "W") pose.yaw = -Math.PI / 2;
    } else {
      const vertical = side === "E" || side === "W";
      // Rotating the caps or a decoration would also turn their textures.
      shape.side = vertical && (shape.top || shape.post) ? "E" : "N";
      if (vertical && shape.side === "N") pose.yaw = -Math.PI / 2;
      if (side === "S") pose.z = 1;
      if (side === "W") pose.x = -1;
    }
  } else if (spec.cross) {
    shape.cross = spec.cross;
  } else {
    const arms = spec.arms ?? [];
    const ns = arms.includes("N") || arms.includes("S");
    const ew = arms.includes("E") || arms.includes("W");
    if (ns && ew) shape.arms = arms;
    else {
      const vertical = ns || (!ew && spec.axis === "z");
      shape.axis = vertical && shape.top ? "z" : "x";
      if (vertical && shape.axis === "x" && !shape.post) pose.yaw = -Math.PI / 2;
      else if (vertical) shape.axis = "z";
    }
  }
  return { shape, pose };
}
