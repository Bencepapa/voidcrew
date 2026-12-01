export interface MapReflections {
  roomReflections?: boolean;
  surfaceSsr?: boolean;
}

export function readMapReflections(file: MapReflections): MapReflections {
  return {
    roomReflections: typeof file.roomReflections === "boolean" ? file.roomReflections : undefined,
    surfaceSsr: file.surfaceSsr === true,
  };
}
