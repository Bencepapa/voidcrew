import type { GlassFinish } from "./glassFinish";
import type { Direction, Vec2 } from "./types";

export const WINDOW_ACTIONS = ["crack", "break", "seal"] as const;
export type WindowAction = typeof WINDOW_ACTIONS[number];
export type AirAction = "crack-glass" | "break-glass" | "seal-breach";
export type WindowFace = { cell: Vec2; side: Direction };

export const WINDOW_AIR_ACTION: Record<WindowAction, AirAction> = {
  crack: "crack-glass",
  break: "break-glass",
  seal: "seal-breach",
};

export function isWindowAction(value: unknown): value is WindowAction {
  return WINDOW_ACTIONS.some(action => action === value);
}

export function changeWindowFinish(action: AirAction, current: GlassFinish, original: GlassFinish): GlassFinish {
  if (current === "none") return current;
  if (action === "crack-glass") return current === "broken" ? current : "cracked";
  if (action === "break-glass") return "broken";
  if (current !== "broken" && current !== "cracked") return current;
  return original === "wired" ? "wired" : "clear";
}
