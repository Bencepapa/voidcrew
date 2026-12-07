import { Mesh, MeshBasicMaterial, Raycaster, SphereGeometry, Vector2, Vector3, type Camera, type Group, type Scene } from "three";
import type { PerchPoint } from "../game/perches";
import { raycastDrawn } from "../render/viewport/raycastObjects";

export interface ModelPerchPreview {
  point: PerchPoint;
  onPick?: (point: PerchPoint) => void;
}

export function attachModelPerchPreview(canvas: HTMLCanvasElement, scene: Scene, camera: Camera, model: Group,
  current: () => ModelPerchPreview | null, previewLift: number) {
  const marker = new Mesh(new SphereGeometry(.018, 12, 8), new MeshBasicMaterial({ color: 0xfbbf24 }));
  marker.visible = false;
  scene.add(marker);
  const ray = new Raycaster();
  const targets = [model];
  const pointer = new Vector2();
  const markerPoint = new Vector3();
  let down: { x: number; y: number; id: number } | undefined;

  function start(event: PointerEvent) {
    if (event.button === 0 && current()?.onPick) down = { x: event.clientX, y: event.clientY, id: event.pointerId };
  }
  function move(event: PointerEvent) {
    if (down?.id === event.pointerId && Math.hypot(event.clientX - down.x, event.clientY - down.y) > 4) down = undefined;
  }
  function cancel() { down = undefined; }
  function finish(event: PointerEvent) {
    move(event);
    if (down?.id !== event.pointerId) return;
    cancel();
    const pick = current()?.onPick;
    if (!pick) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
    if (Math.abs(pointer.x) > 1 || Math.abs(pointer.y) > 1) return;
    camera.updateMatrixWorld();
    model.updateWorldMatrix(true, true);
    ray.setFromCamera(pointer, camera);
    const hit = raycastDrawn(ray, targets)[0];
    if (!hit) return;
    const { x, y, z } = model.worldToLocal(hit.point);
    pick({ x, y: y - previewLift, z });
  }

  canvas.addEventListener("pointerdown", start);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", finish);
  canvas.addEventListener("pointercancel", cancel);
  return {
    update() {
      const state = current();
      const cursor = state?.onPick ? "crosshair" : "";
      if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
      marker.visible = !!state;
      if (state) {
        const { x, y, z } = state.point;
        marker.position.copy(model.localToWorld(markerPoint.set(x, y + previewLift, z)));
      }
    },
    dispose() {
      canvas.removeEventListener("pointerdown", start);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", finish);
      canvas.removeEventListener("pointercancel", cancel);
      canvas.style.cursor = "";
      scene.remove(marker);
      marker.geometry.dispose();
      marker.material.dispose();
    },
  };
}
