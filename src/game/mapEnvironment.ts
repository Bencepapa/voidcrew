import type { GameMap } from "./types";

export interface AttachmentContext {
  time: NonNullable<GameMap["timeOfDay"]>;
  rain: boolean;
  snow: boolean;
  flags: ReadonlySet<string>;
}

export function dayPhase(map: Pick<GameMap, "timeOfDay">): AttachmentContext["time"] {
  return map.timeOfDay ?? "day";
}

export function attachmentContext(map: Pick<GameMap, "timeOfDay" | "weather">, flags: ReadonlySet<string>): AttachmentContext {
  const weather = map.weather?.indoors ? undefined : map.weather;
  return { time: dayPhase(map), rain: weather?.type === "rain", snow: weather?.type === "snow", flags };
}
