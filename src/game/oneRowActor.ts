export const ONE_ROW_VIEWS = ["front", "side", "back"] as const;
export const ONE_ROW_ROLES = ["idle", "walk", "attack", "hit", "die", "wreck"] as const;
export type OneRowRole = typeof ONE_ROW_ROLES[number];
export type OneRowActor = Record<typeof ONE_ROW_VIEWS[number], Partial<Record<OneRowRole, number[]>>>;

export function oneRowPreset(cols: number): OneRowActor {
  const frames = (...indices: number[]) => indices.filter(index => index < cols);
  return {
    front: { idle: [0], attack: frames(4, 5), hit: frames(6), die: frames(6, 7), wreck: frames(7) },
    side: { idle: frames(1), walk: frames(1, 2), die: frames(7), wreck: frames(7) },
    back: { idle: frames(3), die: frames(7), wreck: frames(7) },
  };
}

export function validOneRowActor(value: unknown, cols: number): value is OneRowActor {
  if (!value || typeof value !== "object") return false;
  const views = value as OneRowActor;
  return ONE_ROW_VIEWS.every(view => {
    const roles = views[view];
    return !!roles && typeof roles === "object" && !Array.isArray(roles) &&
      Object.entries(roles).every(([role, frames]) =>
        ONE_ROW_ROLES.some(key => role === key) && Array.isArray(frames) && frames.length <= 32 &&
        frames.every(frame => Number.isInteger(frame) && frame >= 0 && frame < cols));
  });
}

function oneRowView(angle: number) {
  const direction = Math.round(Math.abs(angle) / (Math.PI / 2));
  return direction === 0 ? "front" : direction === 1 ? "side" : "back";
}

export function oneRowFrame(layout: OneRowActor, angle: number, role: OneRowRole, frame: number, clamp = false) {
  const view = oneRowView(angle);
  const poses = layout[view];
  const selected = [poses[role], role === "wreck" ? layout.front.wreck : undefined, poses.idle, layout.front.idle].find(frames => frames?.length);
  const index = selected ? (role === "walk" ? Math.min(Math.floor(frame * selected.length), selected.length - 1)
    : clamp ? Math.min(frame, selected.length - 1) : frame % selected.length) : 0;
  return { col: selected?.[index] ?? 0, mirror: view === "side" && angle < 0 };
}

export function oneRowDeathFrame(layout: OneRowActor, angle: number, frame: number) {
  return frame < (layout[oneRowView(angle)].die?.length ?? 0)
    ? oneRowFrame(layout, angle, "die", frame, true)
    : oneRowFrame(layout, angle, "wreck", 0);
}
