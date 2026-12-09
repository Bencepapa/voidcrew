import { DEFAULT_REAR_STRENGTH } from "./rear";
import { DEFAULT_REVERB_AMOUNT, masterSend } from "./roomMix";

// The existing player controls are neutral at their original defaults. An omitted map base keeps
// the same output as the player control used to produce on its own.
export function mapRearStrength(player: number, base = DEFAULT_REAR_STRENGTH): number {
  return base * (player / DEFAULT_REAR_STRENGTH);
}

export function mapReverbGain(player: number, on: boolean, base = DEFAULT_REVERB_AMOUNT): number {
  return masterSend(player, on) * (base / DEFAULT_REVERB_AMOUNT);
}
