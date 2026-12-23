// The map's background music follows the open map (see audio/mapMusic.ts): a new map, a lift or an exit crossfades,
// while an edit to the same map's music keeps the track running. A shared sound that finishes loading is retried too.
import { useEffect } from "react";
import type { GameMap } from "../game/types";
import { useSharedSounds } from "../editor/sharedSounds";
import { setMapMusic } from "./mapMusic";

export function useMapMusic(map: Pick<GameMap, "music" | "audio">, silent = false) {
  const sharedSounds = useSharedSounds();
  useEffect(() => {
    setMapMusic(silent ? undefined : map.music, map.audio?.musicVolume);
  }, [silent, map.music, map.audio?.musicVolume, sharedSounds]);
}
