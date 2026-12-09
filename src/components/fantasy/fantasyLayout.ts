// Where the fantasy game screen's parts go (concept/fantasy-ui-plan.md, concept/fantasy-ui-implementation-plan.md).
// The panels are drawn in the mockup's logical pixels (a 1080 tall stage) and scaled as one by `scale`; the
// 3D view is a real-pixel box (view × scale) so its canvas is never CSS-scaled. The stage is as wide as the
// window: extra width goes to the view (no side decorations), extra height to the view, the book and the log.

import type { PanelMode } from "../../game/fantasyUiPrefs";
import type { Panels } from "./fantasyPanels";

export interface Rect { x: number; y: number; w: number; h: number }

export interface FantasyLayoutInput {
  winW: number;
  winH: number;
  // the movement arrows bottom right (off: the log there, the context buttons under the view)
  arrows: boolean;
  // the sliding layouts (fantasyPanels.ts): which panels are open; the arrows float over the view when the crew is closed
  panels?: PanelMode;
  open?: Panels;
  floatArrows?: boolean;
  // 0.6..1: the whole interface smaller than the window fits (the 3D view takes the room)
  uiScale?: number;
  // every panel hidden (sliding layouts): the 3D view fills the whole stage
  hideUi?: boolean;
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
  sliding: boolean;
  leftOpen: boolean; // the left column (closed: the small map and the mode buttons over the view)
  rightOpen: boolean; // the crew cards (closed: the small portraits)
  floating: Rect | null; // the dark backdrop of the arrows / context buttons floating over the view
  miniCrew: { x: number; y: number }[] | null; // the small portraits' places
  shift: number; // how far the 3D picture moves toward the part no panel covers (compact)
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

export function fantasyLayout({ winW, winH, arrows, panels = "full", open, floatArrows = true, uiScale = 1, hideUi = false }: FantasyLayoutInput): FantasyLayout {
  const w = Math.max(1, winW), h = Math.max(1, winH);
  const scale = Math.min(h / STAGE_H, w / MIN_STAGE_W) * uiScale;
  const stageW = w / scale, stageH = h / scale;
  const viewW = stageW - LEFT_W - RIGHT_W;
  // (the interface hidden: the picture takes the bottom strip too)
  const viewH = hideUi && panels !== "full" ? stageH : stageH - BOTTOM_H;
  const right = stageW - RIGHT_W;
  const bookY = PLAQUE_H + MAP_H;
  const column = {
    left: { x: 0, y: 0, w: LEFT_W, h: stageH },
    plaque: { x: 0, y: 0, w: LEFT_W, h: PLAQUE_H },
    map: { x: 0, y: PLAQUE_H, w: LEFT_W, h: MAP_H },
    book: { x: 0, y: bookY, w: LEFT_W, h: stageH - MODE_H - bookY },
    modeButtons: { x: 0, y: stageH - MODE_H, w: LEFT_W, h: MODE_H },
    cards: { x: right, y: 0, w: RIGHT_W, h: CARDS_H },
  };
  if (panels !== "full") return sliding(scale, stageW, stageH, viewH, column, arrows, panels, open ?? { left: false, right: panels === "dock", side: "right" }, floatArrows);
  return {
    scale,
    stageW,
    stageH,
    view: { x: LEFT_W, y: 0, w: viewW, h: viewH },
    ...column,
    log: arrows ? { x: LEFT_W, y: viewH, w: viewW, h: BOTTOM_H } : { x: right, y: CARDS_H, w: RIGHT_W, h: stageH - CARDS_H },
    context: arrows ? null : { x: LEFT_W, y: viewH, w: viewW, h: BOTTOM_H },
    arrowPad: arrows ? { x: right, y: stageH - ARROWS_H, w: RIGHT_W, h: ARROWS_H } : null,
    sliding: false,
    leftOpen: true,
    rightOpen: true,
    floating: null,
    miniCrew: null,
    shift: 0,
  };
}

const FLOAT_W = 492;
const FLOAT_ARROWS_H = 326;
const CONTEXT_H = 206;

// dock and compact: the view fills what the docked panel leaves (compact: all of it, never resizing - its picture
// shifts instead); the panels slide over it
function sliding(
  scale: number, stageW: number, stageH: number, viewH: number,
  column: Pick<FantasyLayout, "left" | "plaque" | "map" | "book" | "modeButtons" | "cards">,
  arrows: boolean, panels: PanelMode, open: Panels, floatArrows: boolean,
): FantasyLayout {
  const dock = panels === "dock";
  const view = dock ? { x: open.side === "left" ? LEFT_W : 0, y: 0, w: stageW - RIGHT_W, h: viewH } : { x: 0, y: 0, w: stageW, h: viewH };
  const L = open.left ? LEFT_W : 0, R = open.right ? RIGHT_W : 0;
  const float = !R && (!arrows || floatArrows);
  const logX = dock ? view.x : L;
  const logEnd = Math.min(dock ? view.x + view.w : stageW - R, float ? stageW - FLOAT_W : stageW);
  const right = stageW - RIGHT_W;
  const floating = !float ? null : arrows ? { x: stageW - FLOAT_W, y: stageH - FLOAT_ARROWS_H, w: FLOAT_W, h: FLOAT_ARROWS_H } : { x: stageW - FLOAT_W, y: stageH - CONTEXT_H, w: FLOAT_W, h: CONTEXT_H };
  return {
    scale,
    stageW,
    stageH,
    view,
    ...column,
    log: { x: logX, y: viewH, w: Math.max(0, logEnd - logX), h: stageH - viewH },
    context: arrows ? null : R ? { x: right, y: stageH - CONTEXT_H, w: RIGHT_W, h: CONTEXT_H } : floating,
    arrowPad: !arrows ? null : R ? { x: right, y: stageH - ARROWS_H, w: RIGHT_W, h: ARROWS_H } : floating,
    sliding: true,
    leftOpen: open.left,
    rightOpen: open.right,
    floating: R ? null : floating,
    miniCrew: R ? null : [0, 1, 2, 3].map((pos) => (dock ? { x: stageW - 164, y: 6 + pos * 186 } : { x: stageW - 276 + (pos % 2) * 136, y: 10 + Math.floor(pos / 2) * 184 })),
    shift: panels === "compact" ? (L - R) / 2 : 0,
  };
}
// a logical rect in real CSS pixels
export const toPx = (r: Rect, scale: number): Rect => ({ x: r.x * scale, y: r.y * scale, w: r.w * scale, h: r.h * scale });
