import type { Key } from "../i18n";

// The map editor's keyboard shortcuts, as the handlers really have them (see
// App.tsx, GameViewport and useViewControls). The keys themselves are not
// translated - only the descriptions.
type Row = readonly [keys: string, text: Key];
export interface Group {
  title: Key;
  rows: readonly Row[];
}

export const GENERAL: Group = {
  title: "editorShell.shortcutsEditor",
  rows: [
    ["Tab", "editorShell.scTab"],
    ["Ctrl + S", "editorShell.scSave"],
    ["Ctrl + O", "mapManager.openRow"],
    ["Z / Y", "editorShell.scUndo"],
    ["Ctrl + C / V", "editorShell.scCopy"],
    ["?", "editorShell.scHelp"],
    ["Esc", "editorShell.scEscape"],
  ],
};

export const VIEW: Group = {
  title: "editorShell.shortcutsView",
  rows: [
    ["Mouse drag", "editorShell.scDragView"],
    ["W S / ↑ ↓", "editorShell.scMove"],
    ["A D", "editorShell.scAd"],
    ["Q E / ← →", "editorShell.scQe"],
    ["X", "editorShell.scDown"],
    ["O", "editorShell.scTopdown"],
    ["Wheel", "editorShell.scWheel"],
    ["Ctrl + wheel", "editorShell.scCtrlWheel"],
    ["Middle drag", "editorShell.scPan"],
    ["L", "editorShell.scLamp"],
  ],
};

export const SELECTION: Group = {
  title: "editorShell.shortcutsSelection",
  rows: [
    ["Arrows", "editorShell.scArrows"],
    ["Shift + arrows", "editorShell.scShiftArrows"],
    ["Page Up / Down", "editorShell.scPage"],
    ["R / Shift + R", "editorShell.scTurn"],
    ["Delete", "editorShell.scDelete"],
    ["Ctrl + drag", "editorShell.scCopyDrag"],
    ["Shift + drag", "editorShell.scAltDrag"],
    ["Wheel", "editorShell.scWheelSel"],
    ["Shift + Wheel / Page Up / Down", "editorShell.scFinePropHeight"],
    ["Ctrl / Alt + wheel", "editorShell.scScaleRotate"],
  ],
};

export const AREA: Group = {
  title: "area.group",
  rows: [
    ["Ctrl + C", "area.scCopy"],
    ["Ctrl + V", "area.scPaste"],
    ["R / Shift + R", "area.scTurn"],
    ["F", "area.scMirror"],
    ["Esc / right click", "area.scStop"],
  ],
};

export const TOOLS: Group[] = [
  {
    title: "editorBar.select",
    rows: [
      ["V / Esc", "editorShell.scSelect"],
      ["Alt (hold)", "editorShell.scAltSelect"],
    ],
  },
  { title: "editorBar.digFill", rows: [["Left / right click", "editorShell.scDig"]] },
  { title: "editorBar.height", rows: [["Left / right click", "editorShell.scHeight"]] },
  { title: "editorBar.texture", rows: [["Left / right click", "editorShell.scTexture"]] },
  {
    title: "editorBar.light",
    rows: [
      ["Click", "editorShell.scLightClick"],
      ["Shift + click", "editorShell.scLightShift"],
    ],
  },
  { title: "editorShell.shortcutsLadderBridge", rows: [["Click", "editorShell.scLadder"]] },
  {
    title: "editorBar.door",
    rows: [
      ["Click / drag", "editorShell.scDoorClick"],
      ["Arrows / right click", "editorShell.scDoorArrows"],
    ],
  },
  {
    title: "editorBar.prop",
    rows: [
      ["Click / drag", "editorShell.scPropClick"],
      ["R / right click", "editorShell.scPropTurn"],
    ],
  },
  {
    title: "roofauto.group",
    rows: [
      ["Click / drag", "roofauto.scPaint"],
      ["Right click / drag", "roofauto.scErase"],
      ["Shift + click", "roofauto.scBlock"],
      ["Ctrl + click", "roofauto.scNew"],
    ],
  },
  {
    title: "fence.group",
    rows: [
      ["Click / drag", "fence.scPaint"],
      ["Right click / drag", "fence.scErase"],
    ],
  },
  {
    title: "editorBar.decal",
    rows: [
      ["Click / drag / arrows", "editorShell.scDecalClick"],
      ["R / right click", "editorShell.scDecalTurn"],
    ],
  },
  {
    title: "editorBar.npc",
    rows: [
      ["Click / drag", "editorShell.scNpcClick"],
      ["Shift + click / right click", "editorShell.scNpcShift"],
    ],
  },
  {
    title: "editorShell.shortcutsItemSmoke",
    rows: [
      ["Click / drag", "editorShell.scPickClick"],
      ["Right click", "editorShell.scPickRight"],
    ],
  },
  { title: "editorBar.exit", rows: [["Click / right click", "editorShell.scExit"]] },
  { title: "link.stairsTool", rows: [["Click / right click", "editorShell.scStairs"]] },
  { title: "editorBar.start", rows: [["Click", "editorShell.scStart"]] },
  { title: "editorBar.restricted", rows: [["Click", "editorShell.scRestricted"]] },
  { title: "editorBar.chanceWall", rows: [["Click / right click", "editorShell.scChance"]] },
];

export const shortcutGroups = [GENERAL, VIEW, SELECTION, AREA, ...TOOLS];

export const shortcutRowId = (text: Key) => `shortcut.${text}`;
