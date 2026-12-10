import { DEFAULT_REAR_STRENGTH } from "./rear";
import { DEFAULT_REVERB_AMOUNT } from "./roomMix";

export const MAX_REVERB_AMOUNT = 2 * DEFAULT_REVERB_AMOUNT;
export const MAX_VOLUME_MULTIPLIER = 2;

export function volumeMultiplier(value: unknown, fallback = 1): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.min(MAX_VOLUME_MULTIPLIER, value))
    : fallback;
}

// The old player volume was absolute on maps without a bus level.
export function readVolumeMultiplier(saved: { volume?: number; volumeMultiplier?: number } | null, oldDefault: number): number {
  const legacy = typeof saved?.volume === "number" && Number.isFinite(saved.volume)
    ? Math.max(0, Math.min(1, saved.volume)) / oldDefault
    : 1;
  return volumeMultiplier(saved?.volumeMultiplier, legacy);
}

// The existing player controls are neutral at their original defaults. An omitted map base keeps
// the same output as the player control used to produce on its own.
export function mapRearStrength(player: number, base = DEFAULT_REAR_STRENGTH): number {
  return base * (player / DEFAULT_REAR_STRENGTH);
}

export function mapReverbGain(player: number, on: boolean, base = DEFAULT_REVERB_AMOUNT): number {
  // the player's multiplier of the map's level goes up to 2x
  const factor = Math.max(0, Math.min(MAX_REVERB_AMOUNT, player)) / DEFAULT_REVERB_AMOUNT;
  return on ? factor * (base / DEFAULT_REVERB_AMOUNT) : 0;
}
