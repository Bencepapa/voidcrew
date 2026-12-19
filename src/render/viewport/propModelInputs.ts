import { fenceFormOf, fenceIndex, fenceModelSpec } from "../../game/fences";
import { floorOperableAppearance } from "../../game/floorOperableAppearance";
import { leverSkinTextures } from "../../game/leverSkin";
import { propSwitchSprite, type SwitchSpriteImages } from "../../game/switchSprite";
import type { PropType } from "../../game/props";
import type { GameMap, PropSpec } from "../../game/types";
import { propBlendsAlpha } from "../../game/surfaceAlpha";
import { fenceModelShape } from "./fenceModelShape";
import { retextured } from "./propRetexture";
import type { FloorOperableInput } from "./operableFloorSurface";

// a prop type's texture sets: a box's side and top, its views, or a
// cutout's one
export const propSets = (type: PropType, primarySet: string): string[] =>
  type.kind === "operable" ? leverSkinTextures(type.model === "lever" ? type.leverSkin : undefined)
    : type.kind === "box"
    ? [type.side, type.top]
    : type.kind === "views"
      ? ["front", "side", "top"].map((v) => `${type.views}_${v}`)
      : type.kind === "cabin"
        ? [type.door, type.inside, `${type.views}_side`, `${type.views}_top`]
        : type.kind === "pillar"
          ? [type.texture ?? primarySet]
          : type.kind === "chamfer" || type.kind === "roof" || type.kind === "fence" || type.kind === "puddle" || type.kind === "blocker" || type.kind === "model"
            ? []
            : [type.texture];

// what a prop's model depends on: its type and texture, and for a pillar or
// a chamfer its height and the wall texture around it
type PropModelMap = Pick<GameMap, "props" | "wallTextureAt" | "floorHeights" | "ceilingHeights" | "floorAt" | "textures">;

type PropModelDeps = {
  wallHeight: number;
  primarySet: string;
  isTextureSetId: (id: string | undefined) => boolean;
  propTypes: Record<string, PropType>;
  propHeight: (map: PropModelMap, spec: PropSpec) => number;
  floorSetAt?: (map: PropModelMap, x: number, y: number) => string | undefined;
};

export function propBuildKey(m: PropModelMap, spec: PropSpec, index: number, deps: PropModelDeps) {
  return propBuildInput(m, spec, index, deps).key;
}

export function propBuildInput(m: PropModelMap, spec: PropSpec, index: number, deps: PropModelDeps): {
  key: string;
  fencePose?: ReturnType<typeof fenceModelShape>["pose"];
  floor?: FloorOperableInput;
  sprite?: SwitchSpriteImages;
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
  const sprite = propSwitchSprite(type, spec.operable?.switchSprite);
  if (sprite) return { key: `${spec.prop}|${texture}|sprite|${JSON.stringify(sprite)}`, sprite };
  const appearance = floorOperableAppearance(type, spec.operable);
  if (appearance?.look === "floor") {
    const scale = spec.scale ?? 1;
    const width = Math.max(0.01, Math.min(1, type.size[0] * scale));
    const depth = Math.max(0.01, Math.min(1, type.size[2] * scale));
    const diameter = Math.min(width, depth);
    const opening = appearance.plateShape === "round" ? [diameter, diameter, "round"] as const : [width, depth] as const;
    const floor = { appearance, opening, floorSet: deps.floorSetAt?.(m, spec.cell.x, spec.cell.y) };
    return { key: `${spec.prop}|floor|${JSON.stringify(floor)}`, floor };
  }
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
