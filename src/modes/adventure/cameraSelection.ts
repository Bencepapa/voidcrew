import type { AdventureCamera, CameraArea, CameraView } from "../../game/adventureCameraTypes";

export interface CameraSelection {
  camera: AdventureCamera;
  view: CameraView;
}

const contains = ([x0, y0, x1, y1]: CameraArea, x: number, y: number, margin = 0) =>
  x >= x0 - margin && x <= x1 + margin && y >= y0 - margin && y <= y1 + margin;

// the camera whose area is closest to a spot none of them covers
function nearest(cameras: readonly AdventureCamera[], x: number, y: number): AdventureCamera | undefined {
  const gap = ([x0, y0, x1, y1]: CameraArea) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));
  const far = (camera: AdventureCamera) => Math.min(...camera.area.map(gap));
  return [...cameras].sort((a, b) => far(a) - far(b))[0];
}

export function chooseCamera(
  cameras: readonly AdventureCamera[],
  x: number,
  y: number,
  current?: CameraSelection,
): CameraSelection | undefined {
  const camera = current && current.camera.area.some((area) => contains(area, x, y, 1))
    ? current.camera
    : cameras.find((candidate) => candidate.area.some((area) => contains(area, x, y))) ?? current?.camera ?? nearest(cameras, x, y);
  if (!camera) return undefined;

  const zones = camera.viewZones ?? [];
  if (current?.camera === camera && zones.some((zone) =>
    zone.view === current.view.id && contains(zone.area, x, y, 1))) {
    return current;
  }
  const zone = zones.find((candidate) => contains(candidate.area, x, y));
  const view = camera.views.find((candidate) => candidate.id === zone?.view) ?? camera.views[0];
  return current?.camera === camera && current.view === view ? current : { camera, view };
}

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object";
const tuple = (value: unknown, length: number): value is number[] =>
  Array.isArray(value) && value.length === length && value.every(Number.isFinite);
const areaOf = (value: unknown): value is CameraArea =>
  tuple(value, 4) && value.every(Number.isInteger) && value[0] <= value[2] && value[1] <= value[3];
const viewOf = (value: unknown): value is CameraView =>
  record(value) && typeof value.id === "string" && tuple(value.pos, 3) && tuple(value.lookAt, 3)
  && value.pos.some((coordinate, i) => coordinate !== (value.lookAt as number[])[i])
  && typeof value.fov === "number" && value.fov > 0 && value.fov < 180;

// Keep the editor's JSON intact. Ignore unusable definitions when setting up the adventure camera.
export function readAdventureCameras(raw: unknown): AdventureCamera[] {
  if (!Array.isArray(raw)) return [];
  const cameras: AdventureCamera[] = [];
  for (const entry of raw) {
    if (!record(entry) || typeof entry.id !== "string" || !Array.isArray(entry.area) || !Array.isArray(entry.views)) continue;
    const area = entry.area.filter(areaOf);
    const views = entry.views.filter(viewOf);
    if (!area.length || !views.length) continue;
    const viewZones = Array.isArray(entry.viewZones)
      ? entry.viewZones.filter((zone): zone is NonNullable<AdventureCamera["viewZones"]>[number] =>
        record(zone) && areaOf(zone.area) && views.some((view) => view.id === zone.view))
      : undefined;
    const follow = entry.follow;
    cameras.push({
      id: entry.id, area, views, viewZones,
      follow: record(follow) && follow.mode === "yaw" && typeof follow.deadZoneX === "number"
        && follow.deadZoneX >= 0 && follow.deadZoneX <= 1
        ? { mode: "yaw", deadZoneX: follow.deadZoneX }
        : undefined,
    });
  }
  return cameras;
}
