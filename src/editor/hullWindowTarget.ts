import { airWindowsAt } from "../game/airWindows";
import type { GameMap } from "../game/types";
import type { WindowFace } from "../game/windowGlass";
import { textureTuning } from "../render/textureTuning";

export function hasHullWindow(map: GameMap, face: WindowFace): boolean {
  return map.world === "scifi" && airWindowsAt(map, face, textureTuning).length > 0;
}
