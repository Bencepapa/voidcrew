import { record } from "./builtinMediaIndex";

export interface LeverSkin {
  off?: string;
  on?: string;
}

export function readLeverSkin(value: unknown): LeverSkin | undefined {
  const row = record(value);
  const off = typeof row?.off === "string" ? row.off.trim() : "";
  const on = typeof row?.on === "string" ? row.on.trim() : "";
  if (off || on) return { ...(off && { off }), ...(on && { on }) };
}

export function leverSkinTextures(skin?: LeverSkin): string[] {
  return [...new Set([skin?.off, skin?.on].filter((id): id is string => !!id))];
}
