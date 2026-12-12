import { useLayoutEffect, useRef, useState } from "react";
import { textureTuning, textureTuningSnapshot } from "../render/textureTuning";
import { t } from "../i18n";
import { airFaceKey, createAirRooms, VACUUM_AIR } from "./airRooms";
import { airWindows, type AirWindow } from "./airWindows";
import { gameClock } from "./clock";
import { crewOxygen, LOW_OXYGEN } from "./crewOxygen";
import type { GlassFinish } from "./glassFinish";
import type { Direction, Crewmate, GameMap, Vec2 } from "./types";

export type AirAction = "break-glass" | "seal-breach";

function createAtmosphere() {
  let rooms = createAirRooms();
  let windows: AirWindow[] = [];
  let overrides = new Map<string, GlassFinish>();
  let revision = 0;
  let previous: GameMap | undefined;
  let open: ReadonlySet<string> | undefined;
  let tuning: ReturnType<typeof textureTuningSnapshot> | undefined;
  let scope: string | undefined;
  const finish = (cell: Vec2, side: Direction) => overrides.get(airFaceKey(cell, side));
  const readBreaches = () => rooms.setBreaches(windows.filter(window => (finish(window.cell, window.side) ?? window.finish) === "broken"));
  const sameDoors = (a: ReadonlySet<string> | undefined, b: ReadonlySet<string>) =>
    a === b || (a?.size === b.size && [...a].every(key => b.has(key)));

  return {
    sync(map: GameMap, doors: ReadonlySet<string>, nextScope: string) {
      const currentTuning = textureTuningSnapshot();
      const reset = scope !== nextScope || previous?.vacuum !== map.vacuum || previous?.vacuumAt !== map.vacuumAt;
      if (reset) {
        rooms = createAirRooms();
        overrides = new Map();
        revision++;
        scope = nextScope;
      }
      if (reset || map.cells !== previous?.cells || map.floorHeights !== previous?.floorHeights ||
          map.ceilingHeights !== previous?.ceilingHeights || map.doors !== previous?.doors ||
          map.airSupply !== previous?.airSupply || !sameDoors(open, doors)) {
        rooms.rebuild(map, reset ? new Set() : doors);
        if (reset && doors.size) rooms.rebuild(map, doors);
        readBreaches();
      }
      if (reset || map.cells !== previous?.cells || map.floorHeights !== previous?.floorHeights ||
          map.ceilingHeights !== previous?.ceilingHeights || map.faceTextureAt !== previous?.faceTextureAt ||
          map.faceLevelTextureAt !== previous?.faceLevelTextureAt || map.wallTextureAt !== previous?.wallTextureAt ||
          map.textures?.wall !== previous?.textures?.wall || tuning !== currentTuning) {
        windows = map.world === "scifi" ? airWindows(map, textureTuning) : [];
        readBreaches();
      }
      previous = map;
      open = doors;
      tuning = currentTuning;
    },
    change(kind: AirAction, cell: Vec2, side: Direction) {
      const key = airFaceKey(cell, side);
      const current = finish(cell, side);
      const broken = kind === "break-glass";
      const changed = windows.find(window => airFaceKey(window.cell, window.side) === key &&
        ((current ?? window.finish) === "broken") !== broken);
      if (!changed) return false;
      // sealed: its own glass again, or plain glass if the map had it broken
      if (broken || changed.finish === "broken") overrides.set(key, broken ? "broken" : "clear");
      else overrides.delete(key);
      revision++;
      readBreaches();
      return true;
    },
    finish,
    revision: () => revision,
    tick: (dt: number) => rooms.tick(dt),
    airAt: (cell: Vec2) => rooms.airAt(cell),
    vacuumCells: () => rooms.vacuumCells(),
    vents: () => rooms.vents(),
  };
}

export type Atmosphere = ReturnType<typeof createAtmosphere>;

interface Options {
  map: GameMap;
  doors: ReadonlySet<string>;
  scope: string;
  paused: () => boolean;
  position: () => Vec2;
  crew: () => readonly Crewmate[];
  immortal: () => boolean;
  updateCrew: (crew: Crewmate[], hurt: boolean) => void;
  warn: (line: string) => void;
}

export function useAtmosphere(options: Options) {
  const [air] = useState(createAtmosphere);
  const [vacuumCells, setVacuumCells] = useState<readonly Vec2[]>([]);
  const latest = useRef(options);
  latest.current = options;
  const { map, doors, scope } = options;
  const clock = useRef({ last: 0, crewSeconds: 0, vacuum: false });
  useLayoutEffect(() => {
    clock.current = { last: gameClock.now(), crewSeconds: 0, vacuum: false };
  }, [scope]);
  useLayoutEffect(() => {
    if (map.world !== "scifi") {
      setVacuumCells(cells => cells.length ? [] : cells);
      return;
    }
    air.sync(map, doors, scope);
    setVacuumCells(air.vacuumCells());
  });
  useLayoutEffect(() => {
    if (map.world !== "scifi") return;
    const timer = setInterval(() => {
      const config = latest.current;
      const state = clock.current;
      const now = gameClock.now();
      const seconds = Math.min(0.5, Math.max(0, now - state.last) / 1000);
      state.last = now;
      if (config.paused()) return;
      if (air.tick(seconds)) setVacuumCells(air.vacuumCells());
      const fraction = air.airAt(config.position());
      const vacuum = fraction < VACUUM_AIR;
      if (vacuum !== state.vacuum) {
        if (vacuum) config.warn(t("air.enterVacuum"));
        state.vacuum = vacuum;
        state.crewSeconds = 0;
      }
      state.crewSeconds += seconds;
      if (state.crewSeconds < 1) return;
      state.crewSeconds -= 1;
      const before = config.crew();
      let hurt = false;
      const after = before.map(member => {
        const next = crewOxygen(member, fraction, 1, config.immortal());
        if ((member.o2 ?? Infinity) > LOW_OXYGEN && (next.o2 ?? Infinity) <= LOW_OXYGEN) {
          config.warn(t("air.lowOxygen", { name: member.name }));
        }
        hurt ||= next.hp < member.hp;
        return next;
      });
      if (after.some((member, i) => member !== before[i])) config.updateCrew(after, hurt);
    }, 100);
    return () => clearInterval(timer);
  }, [air, map.world]);
  return { air, vacuumCells };
}
