// Plays a footstep when the party actually steps into another cell (not on turning, a blocked move, a lift ride, a
// map load or a teleport, and not in the editor). The sound comes from audio/footsteps.ts; the surface and the floor
// texture are the entered cell's.
import { useEffect, useRef } from "react";
import type { GameMap, Vec2 } from "../game/types";
import { useSharedSounds } from "../editor/sharedSounds";
import { textureTuning } from "../render/textureTuning";
import { footstepForCell } from "./footsteps";
import { playFootstep } from "./footstepPlayback";

export function useFootsteps(map: GameMap, pos: Vec2, enabled: boolean, revision = 0) {
  const sounds = useSharedSounds();
  const last = useRef<{ map: string; revision: number; x: number; y: number } | null>(null);
  useEffect(() => {
    const previous = last.current;
    last.current = { map: map.id, revision, x: pos.x, y: pos.y };
    if (!enabled || !previous || previous.map !== map.id || previous.revision !== revision) return;
    if (previous.x === pos.x && previous.y === pos.y) return;
    // a jump of more than one cell is a teleport, not a step
    if (Math.abs(previous.x - pos.x) + Math.abs(previous.y - pos.y) > 1) return;
    const step = footstepForCell({ sounds, world: map.world, map, cell: pos, tuningFor: textureTuning });
    if (step.id) playFootstep(step.id, map, pos.x, pos.y);
  }, [sounds, map, pos.x, pos.y, enabled, revision]);
}
