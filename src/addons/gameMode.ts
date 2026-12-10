import type { ComponentType, PointerEventHandler, ReactNode } from "react";
import type { FreePose } from "../game/freeMovement";
import type { Direction, GameMap, Vec2 } from "../game/types";
import type { ExternalView } from "../render/viewport/externalView";
import type { ViewportSettings } from "../render/viewport/settings";

export interface GameModeView {
  tick: (dt: number) => FreePose;
  externalView: ExternalView;
  onPointerDown: PointerEventHandler<HTMLDivElement>;
  overlay: ReactNode;
}

// What a mode adds to the editor: its own things drawn in the editor's view
// (`bind`: the element around it, for pointer handling), and a jump into play.
export interface ModeEditor {
  externalView: ExternalView;
  bind: (element: HTMLElement) => () => void;
  playHere: () => void;
}

export interface GameModeProps {
  setEditor: (editor: ModeEditor | null) => void;
  active: boolean;
  blocked: boolean;
  map: GameMap;
  loadRevision: number;
  arrivalPose?: FreePose;
  settings: ViewportSettings;
  openDoors: ReadonlySet<string>;
  openingDoor: Vec2 | null;
  takenItems: ReadonlySet<number>;
  syncPose: (cell: Vec2, dir: Direction, elevation: number) => void;
  pickUpItem: (index: number) => boolean;
  // the main game's Use (on what is faced) and door opening (asks for a lock's key or code)
  use: () => void;
  openDoor: (cell: Vec2) => void;
  storyText: { text: string } | null;
  children: (view?: GameModeView) => ReactNode;
}

export interface GameMode {
  // The mode supplies play inputs and the play HUD. The editor uses its own controls.
  Component: ComponentType<GameModeProps>;
  viewSettings: (settings: ViewportSettings) => ViewportSettings;
  PlayHud?: ComponentType<{
    world: GameMap["world"];
    settings: ViewportSettings;
    onSettings: (settings: ViewportSettings) => void;
    viewBase: ViewportSettings;
  }>;
}
