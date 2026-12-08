import type { Scene } from "three";
import { profBegin, profEnd, profSampleSceneObjects } from "./frameProfiler";
import { updateViewportMatrixWorld } from "./staticSceneMatrices";

export function renderMainScene(scene: Scene, draw: () => void) {
  profSampleSceneObjects(scene);
  const automatic = scene.matrixWorldAutoUpdate;
  profBegin("matrixWorld");
  try {
    updateViewportMatrixWorld(scene);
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
