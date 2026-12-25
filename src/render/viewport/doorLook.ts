// What a placed door is made of: its own textures first, then its type's, then the deck's, else the default. Pure.
import type { DoorType } from "../../game/doorTypes";
import type { DoorSpec, GameMap } from "../../game/types";
import type { TextureSetId } from "../textureSets";

export const DOOR_FRAME_SET: TextureSetId = "doorframe1";
export const DOOR_PANEL_SETS: Record<DoorSpec["kind"], TextureSetId> = {
  standard: "door1",
  lift: "liftdoor1",
};

export interface DoorLook {
  frame: TextureSetId;
  leaf: TextureSetId;
  // a GLB frame instead of the relief one, with the opening it leaves
  model?: Pick<DoorType, "model" | "modelYaw" | "openingWidth" | "openingHeight">;
  motion: Pick<DoorType, "motion" | "hinge" | "swingTo" | "angle" | "tuck">;
}

/** `known`: whether a texture is there. An unknown one (not loaded yet, or gone) falls through to the next. */
export function doorLook(spec: DoorSpec, type: DoorType | undefined, deck: GameMap["textures"], known: (id: string | undefined) => id is TextureSetId): DoorLook {
  const first = (ids: (string | undefined)[], fallback: TextureSetId) => ids.find(known) as TextureSetId | undefined ?? fallback;
  return {
    frame: first([spec.frameTexture, type ? type.frame : deck?.doorFrame], DOOR_FRAME_SET),
    leaf: first([spec.leafTexture, type?.leaf, spec.kind === "lift" ? deck?.liftDoor : deck?.door], DOOR_PANEL_SETS[spec.kind]),
    motion: type ?? { motion: spec.kind === "lift" ? "slide" : "rise", hinge: "left", swingTo: "front", angle: 90 },
    // (a placed door's own frame texture wins over its type's model)
    model: type?.model && !known(spec.frameTexture) ? type : undefined,
  };
}
