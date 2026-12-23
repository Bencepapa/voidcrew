// The map as it is played: the story's set over whatever copy is open (see storySets.ts). The editor shows the copy itself.
import { mapFile } from "../../editor/mapStore";
import type { MapFile } from "../mapFormat";
import { parseMap } from "../mapFormat";
import type { GameMap } from "../types";
import { storyFile } from "./storySets";

let last: { map: GameMap; file: MapFile; mended: boolean; played: GameMap } | undefined;

export function storyMap(map: GameMap, mended: boolean): GameMap {
  const file = mapFile(map.id);
  if (!file) return map;
  if (last?.map === map && last.file === file && last.mended === mended) return last.played;
  const dressed = storyFile(map.id, file, mended);
  const played = dressed === file ? map : parseMap(map.id, dressed);
  last = { map, file, mended, played };
  return played;
}
