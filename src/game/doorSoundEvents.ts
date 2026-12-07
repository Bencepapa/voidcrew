// What the game does to a locked door (useGameState.ts): the party tries it while it is locked, or its lock gives; and
// a switch going on or off (useOperables.ts). The
// viewport hears it and plays the door's sound from its cell (audio/doorSound.ts) - the game's state knows nothing of
// the listener or the walls. A tiny store, like emitterStore.ts.
import type { DoorSoundKind } from "./doorSounds";
import type { Vec2 } from "./types";

// (a switch - a lever, a button, a plate - names its sample itself: see switchSounds.ts and useOperables.ts)
export type DoorSoundEvent =
  | { cell: Vec2; kind: Extract<DoorSoundKind, "locked" | "unlock"> }
  | { cell: Vec2; sample: string };

type Listener = (event: DoorSoundEvent) => void;
const listeners = new Set<Listener>();

const emit = (event: DoorSoundEvent) => {
  for (const listener of [...listeners]) listener(event);
};

export function emitDoorSound(cell: Vec2, kind: Extract<DoorSoundKind, "locked" | "unlock">): void {
  emit({ cell, kind });
}

// a switch went on or off: its sample, played from its cell
export function emitSwitchSound(cell: Vec2, sample: string): void {
  emit({ cell, sample });
}

export function subscribeDoorSounds(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
