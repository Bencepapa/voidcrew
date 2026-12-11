export const GLASS_FINISHES = ["none", "clear", "wired", "cracked", "broken"] as const;
export type GlassFinish = typeof GLASS_FINISHES[number];

export function readGlassFinish(value: unknown): GlassFinish | undefined {
  return GLASS_FINISHES.find(finish => finish === value);
}
