import type { ReactElement } from "react";
import { doorAt, floorHeight, ceilingHeight } from "../game/map";
import { MIN_HEADROOM } from "../game/heights";
import type { GameMap } from "../game/types";
import { TEXTURE_SETS, isTextureSetId } from "../render/textureSets";
import { markEditorPerformance } from "../editor/editPerformance";

interface TerrainOptions {
  uid: string;
  editing: boolean;
  surface?: "floor" | "ceiling";
  textured: boolean;
  doorVisible: boolean;
  lockedDoorKey: string;
}

export function buildMinimapTerrain(map: GameMap, { uid, editing, surface, textured, doorVisible, lockedDoorKey }: TerrainOptions) {
  markEditorPerformance("minimap-terrain");
  const paper = map.world === "fantasy";
  const hatchId = uid + "-hatch";
  const INK = "#c9a24a";
  const DOOR_COLOR = "#5a2626";
  const LOCKED_COLOR = "#a8741a";
  const locked = new Set(lockedDoorKey.split("|"));
  const hatchedWalls: ReactElement[] = [];
  const doorBars: ReactElement[] = [];
  const patterns = new Map<string, string>();
  const textureFill = (x: number, y: number) => {
    const local = map.floorAt?.(x, y);
    const id = isTextureSetId(local) ? local : isTextureSetId(map.textures?.floor) ? map.textures.floor : "floor1";
    if (!patterns.has(id)) patterns.set(id, `${uid}-floor-${id}`);
    return `url(#${patterns.get(id)})`;
  };

  // raised floors show lighter, sunken ones darker
  const floor = (x: number, y: number) => {
    const h = floorHeight(map, x, y);
    if (paper) return `hsl(46 ${Math.round(78 - Math.min(10, Math.max(-10, h * 8)))}% ${Math.round(Math.max(48, Math.min(80, 64 + h * 14)))}%)`;
    const g = Math.round(Math.max(18, Math.min(110, 42 + h * 90)));
    const r = Math.round(Math.max(4, 10 + h * 20));
    return `rgb(${r}, ${g}, 18)`;
  };

  // ceilings show lighter the higher they are (while editing them)
  const ceilingShade = (x: number, y: number) => {
    const h = ceilingHeight(map, x, y);
    const g = Math.round(Math.max(30, Math.min(200, 40 + h * 45)));
    return `rgb(30, ${Math.round(g * 0.7)}, ${g})`;
  };

  const cells: ReactElement[] = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const cell = map.cells[y][x];
      if (cell === "wall") {
        if (paper) {
          // hatched, where it borders a room (or all of them, when editing)
          const borders = [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => (dx || dy) && map.cells[y + dy]?.[x + dx] !== undefined && map.cells[y + dy][x + dx] !== "wall"));
          if (editing || borders) hatchedWalls.push(<rect key={`w${x},${y}`} x={x} y={y} width={1} height={1} fill={`url(#${hatchId})`} />);
          continue;
        }
        // (when editing, every wall cell shows too: it can be dug out from here)
        if (editing) cells.push(<rect key={`c${x},${y}`} x={x + 0.04} y={y + 0.04} width={0.92} height={0.92} fill="#171a17" />);
        continue;
      }
      if (textured) {
        cells.push(<rect key={`texture${x},${y}`} x={x} y={y} width={1} height={1} fill={textureFill(x, y)} />);
        const h = surface === "ceiling" ? ceilingHeight(map, x, y) - 1 : floorHeight(map, x, y);
        cells.push(<rect key={`tint${x},${y}`} x={x} y={y} width={1} height={1} fill={h >= 0 ? "white" : "black"} opacity={Math.min(0.65, Math.abs(h) * 0.3)} />);
      }
      // too low for the party (a duct the cleaning drones use): as good as
      // a wall to it
      if (ceilingHeight(map, x, y) - floorHeight(map, x, y) < MIN_HEADROOM - 1e-6) continue;
      if (paper && cell === "door") {
        // a thick bar across the doorway (a locked one in red ink), on the room's yellow
        const facing = doorAt(map, x, y).facing;
        const horizontal = facing === "N" || facing === "S";
        cells.push(<rect key={`c${x},${y}`} x={x} y={y} width={1} height={1} fill={textured ? "transparent" : floor(x, y)} />);
        doorBars.push(
          <rect
            key={`d${x},${y}`}
            x={horizontal ? x + 0.02 : x + 0.36}
            y={horizontal ? y + 0.36 : y + 0.02}
            width={horizontal ? 0.96 : 0.28}
            height={horizontal ? 0.28 : 0.96}
            fill={locked.has(`${x},${y}`) ? "#9c1f18" : "#3a240a"}
            stroke={INK}
            strokeWidth={0.04}
          />,
        );
        continue;
      }
      cells.push(
        <rect
          key={`c${x},${y}`}
          x={paper ? x : x + 0.04}
          y={paper ? y : y + 0.04}
          width={paper ? 1 : 0.92}
          height={paper ? 1 : 0.92}
          fill={
            textured && cell !== "door" ? "transparent" : cell === "door" && doorVisible ? (locked.has(`${x},${y}`) ? LOCKED_COLOR : DOOR_COLOR) : surface === "ceiling" ? ceilingShade(x, y) : floor(x, y)
          }
        />,
      );
    }
  }
  const textureDefs = <defs>{[...patterns].map(([id, pattern]) => <pattern key={id} id={pattern} width={1} height={1} patternUnits="userSpaceOnUse"><image href={TEXTURE_SETS[id as keyof typeof TEXTURE_SETS].diffuse} width={1} height={1} preserveAspectRatio="none" style={{ imageRendering: "pixelated" }} /></pattern>)}</defs>;
  return {
    cells: <g>{cells}</g>,
    hatchedWalls: <g>{hatchedWalls}</g>,
    doorBars: <g>{doorBars}</g>,
    textureDefs,
  };
}
