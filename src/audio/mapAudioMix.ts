import { DEFAULT_REAR_STRENGTH } from "./rear";
import { DEFAULT_REVERB_AMOUNT } from "./roomMix";

export const MAX_REVERB_AMOUNT = 2 * DEFAULT_REVERB_AMOUNT;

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
