// Where the fantasy game screen's parts go (concept/fantasy-ui-plan.md, concept/fantasy-ui-implementation-plan.md).
// The panels are drawn in the mockup's logical pixels (a 1080 tall stage) and scaled as one by `scale`; the
// 3D view is a real-pixel box (view × scale) so its canvas is never CSS-scaled. The stage is as wide as the
// window: extra width goes to the view (no side decorations), extra height to the view, the book and the log.

export interface Rect { x: number; y: number; w: number; h: number }

export interface FantasyLayoutInput {
  winW: number;
  winH: number;
  // the movement arrows bottom right (off: the log there, the context buttons under the view)
  arrows: boolean;
}

export interface FantasyLayout {
  scale: number;
  stageW: number;
  stageH: number;
  view: Rect;
  left: Rect; // the whole left column
  plaque: Rect; // settings gear + the place's name, top of the left column
  map: Rect;
  book: Rect;
  modeButtons: Rect;
  cards: Rect; // the 2×2 crew cards, top of the right column
  log: Rect;
  context: Rect | null; // the context buttons under the view (arrows off)
  arrowPad: Rect | null;
}

export const STAGE_H = 1080;
// the narrowest stage the panels need beside a usable view
export const MIN_STAGE_W = 1728;
export const LEFT_W = 400;
export const RIGHT_W = 600;
const PLAQUE_H = 64;
const MAP_H = 300;
const MODE_H = 136;
const CARDS_H = 700;
const BOTTOM_H = 224; // under the view: the log (arrows on) or the context buttons
const ARROWS_H = 376;

export function fantasyLayout({ winW, winH, arrows }: FantasyLayoutInput): FantasyLayout {
  const w = Math.max(1, winW), h = Math.max(1, winH);
  const scale = Math.min(h / STAGE_H, w / MIN_STAGE_W);
  const stageW = w / scale, stageH = h / scale;
  const viewW = stageW - LEFT_W - RIGHT_W;
  const viewH = stageH - BOTTOM_H;
  const right = stageW - RIGHT_W;
  const bookY = PLAQUE_H + MAP_H;
  return {
    scale,
    stageW,
    stageH,
    view: { x: LEFT_W, y: 0, w: viewW, h: viewH },
    left: { x: 0, y: 0, w: LEFT_W, h: stageH },
    plaque: { x: 0, y: 0, w: LEFT_W, h: PLAQUE_H },
    map: { x: 0, y: PLAQUE_H, w: LEFT_W, h: MAP_H },
    book: { x: 0, y: bookY, w: LEFT_W, h: stageH - MODE_H - bookY },
    modeButtons: { x: 0, y: stageH - MODE_H, w: LEFT_W, h: MODE_H },
    cards: { x: right, y: 0, w: RIGHT_W, h: CARDS_H },
    log: arrows ? { x: LEFT_W, y: viewH, w: viewW, h: BOTTOM_H } : { x: right, y: CARDS_H, w: RIGHT_W, h: stageH - CARDS_H },
    context: arrows ? null : { x: LEFT_W, y: viewH, w: viewW, h: BOTTOM_H },
    arrowPad: arrows ? { x: right, y: stageH - ARROWS_H, w: RIGHT_W, h: ARROWS_H } : null,
  };
}

// a logical rect in real CSS pixels
export const toPx = (r: Rect, scale: number): Rect => ({ x: r.x * scale, y: r.y * scale, w: r.w * scale, h: r.h * scale });
