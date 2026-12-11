import { readGlassFinish } from "./glassFinish";
import type { TextureTuning } from "../render/textureTuning";
import { isSharedSampleId } from "../audio/sharedSamples";
import { readReliefZero } from "../render/reliefCalibration";
import { readReliefSeamSettings } from "./reliefSeamSettings";
import { readAttachmentGrip } from "./actorAttachments";

export function readTextureTuning(raw: unknown): TextureTuning | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const value = raw as Record<string, unknown>;
  const out: TextureTuning = readReliefSeamSettings(value);
  const grip = readAttachmentGrip(value.grip);
  if (grip) out.grip = grip;
  const zero = readReliefZero(value.reliefZero);
  if (zero !== undefined) out.reliefZero = zero;
  if (typeof value.roomReflection === "boolean") out.roomReflection = value.roomReflection;
  if (value.skyBehind === true) out.skyBehind = true;
  const glass = readGlassFinish(value.glass);
  if (glass && glass !== "none") out.glass = glass;
  if (isSharedSampleId(value.footstepSound)) out.footstepSound = value.footstepSound;
  for (const key of ["normal", "relief", "rough", "metal"] as const) {
    const n = value[key];
    if (typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 10) out[key] = n;
  }
  return Object.keys(out).length ? out : undefined;
}
