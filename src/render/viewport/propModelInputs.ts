import { fenceFormOf, fenceIndex, fenceModelSpec } from "../../game/fences";
import type { PropType } from "../../game/props";
import type { GameMap, PropSpec } from "../../game/types";
import { propBlendsAlpha } from "../../game/surfaceAlpha";
import { fenceModelShape } from "./fenceModelShape";
import { retextured } from "./propRetexture";

// a prop type's texture sets: a box's side and top, its views, or a
// cutout's one
export const propSets = (type: PropType, primarySet: string): string[] =>
  type.kind === "box"
    ? [type.side, type.top]
    : type.kind === "views"
      ? ["front", "side", "top"].map((v) => `${type.views}_${v}`)
      : type.kind === "cabin"
        ? [type.door, type.inside, `${type.views}_side`, `${type.views}_top`]
        : type.kind === "pillar"
          ? [type.texture ?? primarySet]
          : type.kind === "chamfer" || type.kind === "roof" || type.kind === "fence" || type.kind === "operable" || type.kind === "puddle" || type.kind === "blocker"
            ? []
            : [type.texture];

// what a prop's model depends on: its type and texture, and for a pillar or
// a chamfer its height and the wall texture around it
type PropModelMap = Pick<GameMap, "props" | "wallTextureAt" | "floorHeights" | "ceilingHeights">;

type PropModelDeps = {
  wallHeight: number;
  primarySet: string;
  isTextureSetId: (id: string | undefined) => boolean;
  propTypes: Record<string, PropType>;
  propHeight: (map: PropModelMap, spec: PropSpec) => number;
};

export function propBuildKey(m: PropModelMap, spec: PropSpec, index: number, deps: PropModelDeps) {
  return propBuildInput(m, spec, index, deps).key;
}

export function propBuildInput(m: PropModelMap, spec: PropSpec, index: number, deps: PropModelDeps): {
  key: string;
  fencePose?: ReturnType<typeof fenceModelShape>["pose"];
} {
  const { wallHeight, primarySet, isTextureSetId, propTypes, propHeight } = deps;
  // a fence or block piece: its settings and what its neighbours make of it (see fenceModelSpec) - a
  // neighbour changing changes this piece's key
  if (fenceFormOf(spec.prop)) {
    const fences = fenceIndex(m.props);
    const piece = fences.byIndex.get(index);
    if (!piece) return { key: `${spec.prop}|` };
    const definition = propTypes[spec.prop];
    const model = fenceModelSpec(fences, piece);
    if (!model.texture && definition?.kind === "fence") model.texture = definition.texture;
    const { shape, pose } = fenceModelShape(model, primarySet, isTextureSetId);
    return { key: `fence|${JSON.stringify(shape)}`, fencePose: pose };
  }
  const texture = spec.texture ?? "";
  const type = retextured(propTypes[spec.prop], texture || undefined, isTextureSetId);
  if (type.kind !== "pillar" && type.kind !== "chamfer") {
    return { key: `${spec.prop}|${texture}${propBlendsAlpha(spec, type.kind) ? "|alpha" : ""}` };
  }
  const h = propHeight(m, spec) * wallHeight;
  // its own texture, else the wall texture painted in its cell or beside it, else the deck's
  const near = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => m.wallTextureAt?.(spec.cell.x + dx, spec.cell.y + dy))
    .find((id) => isTextureSetId(id));
  const own = texture || type.texture || near;
  const setId = isTextureSetId(own) ? own : primarySet;
  return { key: `${spec.prop}|${texture}|${h}|${setId}` };
}
