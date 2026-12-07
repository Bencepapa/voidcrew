import type { Scene } from "three";
import { profBegin, profEnd, profSampleSceneObjects } from "./frameProfiler";

export function renderMainScene(scene: Scene, draw: () => void) {
  profSampleSceneObjects(scene);
  const automatic = scene.matrixWorldAutoUpdate;
  profBegin("matrixWorld");
  try {
    scene.updateMatrixWorld();
  } finally {
    profEnd("matrixWorld");
  }
  scene.matrixWorldAutoUpdate = false;
  profBegin("mainRender");
  try {
    draw();
  } finally {
    scene.matrixWorldAutoUpdate = automatic;
    profEnd("mainRender");
  }
}
