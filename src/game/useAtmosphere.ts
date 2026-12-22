import { useLayoutEffect, useRef, useState } from "react";
import { t } from "../i18n";
import { VACUUM_AIR } from "./airRooms";
import { createAtmosphere, type AtmosphereSave } from "./atmosphere";
export type { Atmosphere } from "./atmosphere";
import { gameClock } from "./clock";
import { crewOxygen, LOW_OXYGEN } from "./crewOxygen";
import type { Crewmate, GameMap, Vec2 } from "./types";

interface Options {
  // (read once, at the start)
  saved?: AtmosphereSave;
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
  const [air] = useState(() => createAtmosphere(options.saved));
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
