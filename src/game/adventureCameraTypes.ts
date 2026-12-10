export type CameraArea = [x0: number, y0: number, x1: number, y1: number];
type CameraPosition = [x: number, height: number, y: number];

export interface CameraView {
  id: string;
  pos: CameraPosition;
  lookAt: CameraPosition;
  fov: number;
}

export interface AdventureCamera {
  id: string;
  area: CameraArea[];
  views: CameraView[];
  viewZones?: { area: CameraArea; view: string }[];
  follow?: { mode: "yaw"; deadZoneX: number };
}
