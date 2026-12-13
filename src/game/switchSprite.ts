import { record } from "./builtinMediaIndex";
import type { PropType } from "./props";

export type SwitchSprite = { mode: "model" } | { mode: "sprite"; off?: string; on?: string };
export interface SwitchSpriteImages { off: string; on: string }

type WallSwitch = Extract<PropType, { kind: "operable" }> & { model: "lever" | "button" };
export const supportsSwitchSprite = (type: PropType | undefined): type is WallSwitch =>
  type?.kind === "operable" && (type.model === "lever" || type.model === "button");

export function readSwitchSprite(raw: unknown): SwitchSprite | undefined {
  const row = record(raw);
  if (row?.mode === "model") return { mode: "model" };
  if (row?.mode !== "sprite") return;
  const image = (value: unknown) => typeof value === "string" && /^[\w-]+$/.test(value) ? value : undefined;
  const off = image(row.off);
  const on = image(row.on);
  return { mode: "sprite", ...(off && { off }), ...(on && { on }) };
}

export function resolveSwitchSprite(defaults?: SwitchSprite, override?: SwitchSprite): SwitchSpriteImages | undefined {
  if ((override ?? defaults)?.mode !== "sprite") return;
  const local = override?.mode === "sprite" ? override : undefined;
  const base = defaults?.mode === "sprite" ? defaults : undefined;
  const off = local?.off ?? base?.off;
  const on = local?.on ?? base?.on;
  const first = off ?? on;
  if (first) return { off: first, on: on ?? first };
}

export const switchSpriteIds = (images: SwitchSpriteImages | undefined): string[] =>
  images ? [...new Set([images.off, images.on])] : [];

export function propSwitchSprite(type: PropType | undefined, override?: SwitchSprite) {
  return supportsSwitchSprite(type) ? resolveSwitchSprite(type.switchSprite, override) : undefined;
}
