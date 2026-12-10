import type { GameMode } from "./gameMode";
import type { WorldId } from "../game/worlds";

interface Addon {
  id: string;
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
        world: "fantasy",
        trialMap: {
          id: "adventure-hall",
          load: () => import("../modes/adventure/maps/fantasy/adventure-hall.json?raw"),
        },
        loadMode: () => import("../modes/adventure/AdventureMode"),
      }]
    : [];
