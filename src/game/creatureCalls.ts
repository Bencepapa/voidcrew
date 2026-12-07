import type { CreatureRest } from "./perchedCreatures";

export const REST_CALL_MS = 480;
const MIN_PAUSE_MS = 12_000;
const MAX_PAUSE_MS = 29_000;

export interface RestCall {
  nextAt: number;
  until?: number;
}

export const activeRestCall = (rest: CreatureRest | undefined, now: number): number | undefined =>
  rest?.mode === "perched" && rest.call?.until !== undefined && now < rest.call.until ? rest.call.until : undefined;

// Schedule the first call after settling, then choose a fresh pause after each call.
export function tickRestCall(call: RestCall | undefined, now: number, random: () => number): RestCall {
  if (call && now < call.nextAt) return call;
  const until = call ? now + REST_CALL_MS : undefined;
  const nextAt = (until ?? now) + MIN_PAUSE_MS + random() * (MAX_PAUSE_MS - MIN_PAUSE_MS);
  return { nextAt, until };
}
