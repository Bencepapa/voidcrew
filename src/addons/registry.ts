import type { GameMode } from "./gameMode";
import type { WorldId } from "../game/worlds";
import type { Key } from "../i18n";

interface Addon {
  id: string;
  modeLabel: Key;
  world: WorldId;
  trialMap: {
    id: string;
    load: () => Promise<{ default: string }>;
  };
  loadMode: () => Promise<{ gameMode: GameMode }>;
}

// Keep the build-time test around the imports so disabled add-ons emit no chunks.
export const addons: readonly Addon[] =
  import.meta.env.DEV || import.meta.env.VITE_ADDONS === "adventure"
    ? [{
        id: "adventure",
        modeLabel: "inspector.playMode.adventure",
        world: "fantasy",
        trialMap: {
          id: "adventure-hall",
          load: () => import("../modes/adventure/maps/fantasy/adventure-hall.json?raw"),
        },
        loadMode: () => import("../modes/adventure/AdventureMode"),
      }]
    : [];

// Load once before opening the app so map transitions can select a mode synchronously.
export async function loadGameModes(): Promise<ReadonlyMap<string, GameMode>> {
  return new Map(await Promise.all(addons.map(async ({ id, loadMode }) => [id, (await loadMode()).gameMode] as const)));
}
