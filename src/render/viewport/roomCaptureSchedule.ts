const SCENE_SETTLE_MS = 500;
const GRID_UPLOAD_GAP_MS = 50;
const CAPTURE_SPACING_MS = 250;

export function createRoomCaptureSchedule() {
  let earliest = 0;

  return {
    invalidate(now: number, sceneChanged: boolean, editing: boolean) {
      // In the editor the bake pipeline already waits for edits to settle.
      // Give the final light grid time to draw before capturing it.
      const delay = sceneChanged || !editing ? SCENE_SETTLE_MS : GRID_UPLOAD_GAP_MS;
      earliest = Math.max(earliest, now + delay);
    },
    canCapture(now: number, structurePreview: boolean, editing: boolean, pendingWork: boolean) {
      return !structurePreview && !(editing && pendingWork) && now >= earliest;
    },
    started(now: number) {
      earliest = now + CAPTURE_SPACING_MS;
    },
  };
}
