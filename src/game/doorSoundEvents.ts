// What the game does to a locked door (useGameState.ts): the party tries it while it is locked, or its lock gives. The
// viewport hears it and plays the door's sound from its cell (audio/doorSound.ts) - the game's state knows nothing of
// the listener or the walls. A tiny store, like emitterStore.ts.
import type { DoorSoundKind } from "./doorSounds";
import type { Vec2 } from "./types";

export interface DoorSoundEvent {
  cell: Vec2;
  kind: Extract<DoorSoundKind, "locked" | "unlock">;
}

type Listener = (event: DoorSoundEvent) => void;
const listeners = new Set<Listener>();

export function emitDoorSound(cell: Vec2, kind: DoorSoundEvent["kind"]): void {
  for (const listener of [...listeners]) listener({ cell, kind });
}

export function subscribeDoorSounds(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
