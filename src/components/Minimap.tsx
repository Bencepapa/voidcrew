import { t } from "../i18n";
import { memo, useCallback, useEffect, useId, useMemo, useState, useRef } from "react";
import { searchAnchor } from "../search/searchAnchor";
import type { ReactElement } from "react";
import { buildMinimapStaticMarks } from "./minimapStaticMarks";
import { buildMinimapTerrain } from "./minimapTerrain";
import { useTextureVersion } from "../editor/textureLibrary";
import type { Direction, GameMap, Vec2 } from "../game/types";
import type { Rect } from "../editor/mapEdits";
import type { MinimapZones } from "../editor/acousticsPanel";

import { CATEGORY_COLORS, type Category } from "../editor/categoryColors";
import { PROP_TYPES } from "../game/props";
import { operableLinks, operableSources } from "../game/operables";
import { fenceFormOf } from "../game/fences";
import { useSightCells } from "../render/sightStore";
import { profWork } from "../render/viewport/frameProfiler";
import { MinimapMarker } from "./MinimapMarker";
import { clipHasCell } from "../editor/areaClipboard";
import { cellKey } from "../editor/cellSet";
import { SelectionModeBar } from "../editor/SelectionModeBar";
import { exploredRuns, frontierCells, type Explored } from "../game/automap";
import { cellAt } from "../game/mapGeometry";
import type { AreaGhost } from "../editor/useAreaClipboard";
import { selectionLayer, type SelectionGesture, type SelectionMode } from "../editor/useMultiSelection";

// the operable props' links by what they work: doors amber, wall traps red, emitters orange, NPCs purple, items green
const LINK_COLORS: Record<string, string> = { door: "#fbbf24", trap: "#ff5a3c", emitter: "#ff9a3c", sound: "#2dd4bf", spawn: "#c084fc", item: "#4ade80" };

interface MinimapProps {
  map: GameMap;
  pos: Vec2;
  dir: Direction;
  // translucent variant for the mobile overlay layout
  vacuumCells?: readonly Vec2[];
  compact?: boolean;
  // where loot lies, a little or a lot (see useGameState's lootMarks)
  loot?: { x: number; y: number; big: boolean }[];
  // the door cells still locked ("x,y")
  locked?: string[];
  // the restricted cells shaded (the editor: the crew finds out the hard
  // way)
  showRestricted?: boolean;
  // the whole map in one view (the big map of Void Fantasy): centred on the map, the party shown where it stands
  big?: boolean;
  // the automap (see game/automap.ts): only these cells are drawn, and faintly the open cells beside them
  explored?: Explored | null;
  // editing the map: the whole map is shown with its bounds, and a click on a
  // cell edits it (the right button: the other way) - `surface` says whether
  // the floor or the ceiling is meant, and what the cells are shaded by
  edit?: {
    // what a click does now, in words ("Raise the", "Paint the"...): the tool's
    verb: string;
    // Optional: categories hidden by the editor layer controls.
    hiddenCategories?: ReadonlySet<string>;
    // Optional: select a placed object by its array index; alt means right-click.
    onMarker?: (category: string, index: number, alt: boolean) => void;
    surface: "floor" | "ceiling";
    onSurface: (surface: "floor" | "ceiling") => void;
    onCell: (cell: Vec2, alt: boolean) => void;
    // the zoomed minimap fills its space (the editor makes room for it) and
    // takes a dragged block of cells as a selection
    zoomed?: boolean;
    onZoom?: () => void;
    selection?: {
      mode: SelectionMode;
      cells: readonly Vec2[];
      count: number;
      onMode: (mode: SelectionMode) => void;
    };
    onSelect?: (rect: Rect, gesture: SelectionGesture) => void;
    // an area being pasted (see editor/useAreaClipboard): its outline and cells follow the pointer cell, which is
    // reported through onHover (null: it left the map)
    paste?: AreaGhost | null;
    onHover?: (cell: Vec2 | null) => void;
    // the sound zones (see editor/useAcousticsEditor): their cells tinted, the picked cells lit, and Shift+click on a room
    // picks it (Ctrl+Shift adds one, Alt+Shift takes one off)
    zones?: MinimapZones;
  };
}

// how many cells the window shows either side of the player
const RADIUS = 5;
const RADIUS_COMPACT = 4;
// how many cells the editor's small minimap shows across (about twice the game's window); the enlarged one's wheel zoom
// goes in until this many are left
const MINI_SPAN = 22;
const MIN_ZOOM_SPAN = 6;

const FACING_DEGREES: Record<Direction, number> = { N: 0, E: 90, S: 180, W: 270 };
const PLAYER_COLOR = "#7dffa8";

// A window onto the map around the player (who stays in its middle, the
// map sliding past), drawn as SVG in cell units: floors shaded by height,
// doors, ladders (yellow) and windows (blue) on their cell's side, bridges
// as a band along their axis, and the party as an arrow turning smoothly.
function MinimapImpl({ map, vacuumCells, pos, dir, compact, loot, locked, showRestricted, explored, edit, big }: MinimapProps) {
  const uid = useId().replace(/:/g, "");
  // (the plain minimap stays the flat chart; textures are for the enlarged one, when textures are being set)
  const [textures, setTextures] = useState(false);
  // the cells the engine counts as seen from the party, shown on the editing minimap (a button next to Floor / Ceiling)
  const [showSight, setShowSight] = useState(false);
  // the sound zones' tint (the picked cells show whatever this is)
  const [showZones, setShowZones] = useState(true);
  const sightCells = useSightCells(showSight);
  const texturesVersion = useTextureVersion();
  // the enlarged editing minimap's wheel zoom: the factor and the cell point in the middle (of the map it was set on)
  const [zoom, setZoom] = useState<{ mapId: string; k: number; x: number; y: number } | null>(null);
  const wheelCleanup = useRef<(() => void) | null>(null);
  const wheelMap = useRef(map);
  wheelMap.current = map;
  // (a native listener: React's wheel events are passive)
  const wheelRef = useCallback((svg: SVGSVGElement | null) => {
    wheelCleanup.current?.();
    wheelCleanup.current = null;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const ctm = svg.getScreenCTM();
      if (!ctm || !e.deltaY) return;
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
      const { id, width, height } = wheelMap.current;
      const max = Math.max(1, (Math.max(width, height) + 1) / MIN_ZOOM_SPAN);
      setZoom((old) => {
        const from = old?.mapId === id ? old : { mapId: id, k: 1, x: width / 2, y: height / 2 };
        const k = Math.min(max, Math.max(1, from.k * (e.deltaY < 0 ? 1.25 : 0.8)));
        if (k === 1) return null;
        // the point under the pointer stays where it is
        const keep = from.k / k;
        const clamp = (v: number, size: number) => Math.min(size, Math.max(0, v));
        return { mapId: id, k, x: clamp(p.x + (from.x - p.x) * keep, width), y: clamp(p.y + (from.y - p.y) * keep, height) };
      });
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    wheelCleanup.current = () => svg.removeEventListener("wheel", onWheel);
  }, []);
  useEffect(() => () => wheelCleanup.current?.(), []);
  const textured = !!edit?.zoomed && textures;
  const visible = (category: Category) => !edit?.hiddenCategories?.has(selectionLayer(category));
  const radius = big ? Math.ceil(Math.max(map.width, map.height) / 2) + 1 : compact ? RADIUS_COMPACT : RADIUS;
  // (the cell the window is centred on: the party, or - the big map - the map's middle)
  const focus = big ? { x: Math.floor(map.width / 2), y: Math.floor(map.height / 2) } : pos;
  const span = radius * 2 + 1;

  // Void Fantasy's map: a parchment chart - the rooms washed yellow, the walls
  // hatched in ink, the doors thick bars across their cells
  const paper = map.world === "fantasy";
  const hatchId = `${uid}-hatch`;

  // turn the arrow the short way round: keep a running angle
  const angleRef = useRef(FACING_DEGREES[dir]);
  // a drag across the editing minimap: where it started, and whether it went on to be a block
  const dragRef = useRef<{ pointerId: number; from: Vec2; moved: boolean; additive: boolean } | null>(null);
  const [dragPreview, setDragPreview] = useState<Rect | null>(null);
  const justDragged = useRef(false);
  const target = FACING_DEGREES[dir];
  const delta = ((((target - angleRef.current) % 360) + 540) % 360) - 180;
  angleRef.current += delta;

  // Marker positions are outside the structure key and update independently.
  const terrainKey = map.structureKey || map;
  const editing = !!edit;
  const surface = edit?.surface;
  const doorVisible = visible("door");
  const lockedDoorKey = (locked ?? []).join("|");
  const terrainTexturesVersion = textured ? texturesVersion : 0;
  const { cells, hatchedWalls, doorBars, textureDefs } = useMemo(
    () => buildMinimapTerrain(map, { uid, editing, surface, textured, doorVisible, lockedDoorKey }),
    [map.id, map.world, terrainKey, uid, editing, surface, textured, terrainTexturesVersion, doorVisible, lockedDoorKey],
  );

  const markerEdit = useRef(edit);
  markerEdit.current = edit;
  const activateMarker = useCallback((event: React.MouseEvent<SVGGElement>, category: Category, index: number, alt: boolean) => {
    const edit = markerEdit.current;
    if (!edit?.onMarker) return;
    if (!alt && (justDragged.current || (event.shiftKey && edit.zones) || (edit.onSelect && (event.ctrlKey || event.metaKey)))) return;
    event.preventDefault();
    event.stopPropagation();
    edit.onMarker(category, index, alt);
  }, []);
  const hiddenCategories = edit?.hiddenCategories;
  const canActivateMarker = !!edit?.onMarker;
  const markers = useMemo(() => {
    const markers: ReactElement[] = [];
    if (!editing) return markers;
    const marker = (category: Category, index: number, cell: Vec2, dx = 0, dy = 0, facing?: Direction) => {
      if (hiddenCategories?.has(selectionLayer(category))) return;
      markers.push(<MinimapMarker key={`${category}-${index}`} category={category} index={index}
        x={cell.x + 0.5 + dx} y={cell.y + 0.5 + dy} facing={facing && FACING_DEGREES[facing]}
        onActivate={canActivateMarker ? activateMarker : undefined} />);
    };
    const anchor = (side: string): [number, number] => [side.includes("E") ? 0.38 : side.includes("W") ? -0.38 : 0, side.includes("S") ? 0.38 : side.includes("N") ? -0.38 : 0];
    map.props?.forEach((p, i) => { const a = PROP_TYPES[p.prop]?.wall ? anchor(p.at) : [0, 0]; marker("prop", i, p.cell, a[0] + (p.offset?.[0] ?? 0), a[1] + (p.offset?.[1] ?? 0)); });
    map.decals?.forEach((d, i) => { const a = anchor(d.surface); marker("decal", i, d.cell, a[0], a[1]); });
    map.actors?.forEach((a, i) => marker("npc", i, a.cell, 0, 0, a.facing));
    map.items?.forEach((a, i) => marker("item", i, a.cell, a.offset?.[0] ?? 0.2, a.offset?.[1] ?? 0.2));
    map.lights?.forEach((a, i) => marker("light", i, a, a.pos?.[0] ?? 0, a.pos?.[2] ?? 0));
    map.smokes?.forEach((a, i) => marker("smoke", i, a.cell, a.pos[0], a.pos[2]));
    map.sounds?.forEach((a, i) => marker("sound", i, a, a.pos?.[0] ?? 0, a.pos?.[2] ?? 0));
    map.exits?.forEach((a, i) => marker("exit", i, a.cell));
    // (stairs wear the exits' marker - the same layer toggle)
    map.stairs?.forEach((a, i) => marker("exit", (map.exits?.length ?? 0) + i, a.cell));
    map.chanceWalls?.forEach((a, i) => marker("chanceWall", i, a.cell));
    return markers;
  }, [map, editing, hiddenCategories, canActivateMarker, activateMarker]);
  // the automap's mask: the seen cells whole, the open cells beside them faint (one rect a run of a row)
  const maskId = `${uid}-explored`;
  const exploredMask = useMemo(() => {
    if (!explored) return null;
    const isWall = (x: number, y: number) => cellAt(map, x, y) === "wall";
    return (
      <mask id={maskId} maskUnits="userSpaceOnUse" x={-1} y={-1} width={map.width + 2} height={map.height + 2}>
        {exploredRuns(explored).map(([y, x0, x1]) => <rect key={`e${y},${x0}`} x={x0} y={y} width={x1 - x0 + 1} height={1} fill="#fff" />)}
        {frontierCells(explored, isWall).map(({ x, y }) => <rect key={`f${x},${y}`} x={x} y={y} width={1} height={1} fill="#fff" fillOpacity={0.3} />)}
      </mask>
    );
  }, [explored, map, maskId]);
  const vacuumTint = useMemo(() => map.world === "scifi" && vacuumCells?.map(({ x, y }) =>
    <rect key={`vacuum:${x},${y}`} x={x} y={y} width={1} height={1} fill="#60a5fa" opacity={0.28} pointerEvents="none" />),
  [map.world, vacuumCells]);
  const vacuumMarkers = useMemo(() => (editing || showRestricted) && map.world === "scifi" && map.vacuumAt
    ? map.cells.flatMap((row, y) => row.map((kind, x) => kind !== "wall" && map.vacuumAt?.(x, y)
      ? <circle key={`vacuum-marker:${x},${y}`} cx={x + 0.5} cy={y + 0.5} r={0.16} fill="#93c5fd" pointerEvents="none" /> : null))
    : null, [editing, map, showRestricted]);
  const restrictedVisible = !!showRestricted && visible("restricted");
  const bridgesVisible = visible("bridge");
  const laddersVisible = visible("ladder");
  const { restricted, bridges, ladders, windows, fenceMarkElements } = useMemo(
    () => buildMinimapStaticMarks(map, editing, restrictedVisible, bridgesVisible, laddersVisible),
    [map, editing, restrictedVisible, bridgesVisible, laddersVisible],
  );
  // loot: a dot for a little, a glowing diamond for a lot (one mark a cell,
  // the bigger)
  const lootCells = new Map<string, { x: number; y: number; big: boolean }>();
  for (const m of loot ?? []) {
    const key = `${m.x},${m.y}`;
    if (!lootCells.get(key)?.big) lootCells.set(key, m);
  }
  const lootMarks = [...lootCells.values()].map((m) =>
    m.big ? (
      <polygon
        key={`loot${m.x},${m.y}`}
        points={`${m.x + 0.5},${m.y + 0.16} ${m.x + 0.84},${m.y + 0.5} ${m.x + 0.5},${m.y + 0.84} ${m.x + 0.16},${m.y + 0.5}`}
        fill="#ffffff"
        stroke="#000000"
        strokeWidth={0.1}
        strokeLinejoin="round"
        paintOrder="stroke"
      />
    ) : (
      <circle key={`loot${m.x},${m.y}`} cx={m.x + 0.5} cy={m.y + 0.5} r={0.17} fill="#ffffff" stroke="#000000" strokeWidth={0.09} />
    ),
  );

  const showOperables = editing && visible("prop");
  const operableMarks = useMemo(() => {
    if (!showOperables) return [];
    // the operable props' links (a lever to its doors and traps) and their floor marks: a plate's frame, a trap cell's cross
    return [
      ...operableLinks(map).map((l, i) => (
        <line key={`ol${i}`} x1={l.from.x + 0.5} y1={l.from.y + 0.5} x2={l.to.x + 0.5} y2={l.to.y + 0.5} stroke={LINK_COLORS[l.kind] ?? "#ff5a3c"} strokeWidth={0.07} strokeDasharray="0.25 0.15" pointerEvents="none" />
      )),
      ...operableSources(map).filter((s) => s.kind === "plate" || s.kind === "trapcell").map((s) => (
        <rect key={`op${s.key}`} x={s.cell.x + 0.12} y={s.cell.y + 0.12} width={0.76} height={0.76} fill="none" stroke={s.kind === "plate" ? "#3fd0ff" : "#ff4d4d"} strokeWidth={0.09} pointerEvents="none" />
      )),
    ];
  }, [map, showOperables]);

  if (edit) {
    // the whole map, at one scale: bounds drawn, clickable
    const W = map.width;
    const H = map.height;
    const paste = edit.paste;
    // what is in view: the enlarged one the whole map (or where the wheel zoomed to), the small one a window around the party
    let view = { x: -0.5, y: -0.5, w: W + 1, h: H + 1 };
    if (edit.zoomed) {
      if (zoom?.mapId === map.id) view = { x: zoom.x - (W + 1) / zoom.k / 2, y: zoom.y - (H + 1) / zoom.k / 2, w: (W + 1) / zoom.k, h: (H + 1) / zoom.k };
    } else {
      const w = Math.min(MINI_SPAN, W + 1);
      const h = Math.min(MINI_SPAN, H + 1);
      const slide = (at: number, size: number, full: number) => Math.min(full + 0.5 - size, Math.max(-0.5, at - size / 2));
      view = { x: slide(pos.x + 0.5, w, W), y: slide(pos.y + 0.5, h, H), w, h };
    }
    // the cell under the pointer (clamp: the nearest one, outside the map)
    const cellOf = (e: React.MouseEvent<SVGSVGElement>, clamp = false): Vec2 | null => {
      const ctm = e.currentTarget.getScreenCTM();
      if (!ctm) return null;
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
      const x = Math.floor(p.x);
      const y = Math.floor(p.y);
      if (clamp) return { x: Math.min(W - 1, Math.max(0, x)), y: Math.min(H - 1, Math.max(0, y)) };
      return x < 0 || y < 0 || x >= W || y >= H ? null : { x, y };
    };
    const blockOf = (a: Vec2, b: Vec2): Rect => ({ x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) });
    const click = (e: React.MouseEvent<SVGSVGElement>, alt: boolean) => {
      // (the click that ends a drag is not an edit of its own)
      if (!alt && justDragged.current) {
        justDragged.current = false;
        e.preventDefault();
        return;
      }
      const cell = cellOf(e);
      if (!cell) return;
      e.preventDefault();
      // Shift+click: a room for a sound zone (Ctrl adds, Alt takes off) - not an edit of the cell
      if (!alt && e.shiftKey && edit.zones) {
        edit.zones.onPick(cell, e.ctrlKey || e.metaKey ? "add" : e.altKey ? "remove" : "replace");
        return;
      }
      if (!alt && edit.onSelect && (e.ctrlKey || e.metaKey)) {
        edit.onSelect(blockOf(cell, cell), "toggle");
        return;
      }
      edit.onCell(cell, alt);
    };
    const dragStart = (e: React.PointerEvent<SVGSVGElement>) => {
      if (!e.isPrimary || e.button !== 0) return;
      justDragged.current = false;
      dragRef.current = null;
      setDragPreview(null);
      if (!edit.onSelect || e.shiftKey || e.altKey) return;
      const from = cellOf(e);
      if (!from) return;
      dragRef.current = { pointerId: e.pointerId, from, moved: false, additive: e.ctrlKey || e.metaKey };
    };
    const dragMove = (e: React.PointerEvent<SVGSVGElement>) => {
      const drag = dragRef.current;
      if (!drag && edit.onHover) edit.onHover(cellOf(e));
      if (!drag || drag.pointerId !== e.pointerId || !edit.onSelect) return;
      const to = cellOf(e, true);
      if (!to) return;
      if (!drag.moved && to.x === drag.from.x && to.y === drag.from.y) return;
      if (!drag.moved && e.buttons === 1) e.currentTarget.setPointerCapture(e.pointerId);
      drag.moved = true;
      setDragPreview(blockOf(drag.from, to));
    };
    const dragEnd = (e: React.PointerEvent<SVGSVGElement>, commit: boolean) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      dragRef.current = null;
      if (!drag.moved) return;
      setDragPreview(null);
      if (!commit) return;
      justDragged.current = true;
      const to = cellOf(e, true);
      if (to) edit.onSelect?.(blockOf(drag.from, to), drag.additive ? "add" : "replace");
    };
    // the sound zones: a tint over each one's cells (the selected one stronger), and the picked cells lit pink; one rect a run
    const zoneLayer = edit.zones ? (
      <g pointerEvents="none">
        {showZones &&
          edit.zones.zones.flatMap((zone, i) =>
            zone.cells.map(([y, x0, x1]) => <rect key={`z${i},${y},${x0}`} x={x0} y={y} width={x1 - x0 + 1} height={1} fill={zone.color} fillOpacity={zone.selected ? 0.55 : 0.22} />),
          )}
        {edit.zones.pick.map(([y, x0, x1]) => (
          <rect key={`k${y},${x0}`} x={x0} y={y} width={x1 - x0 + 1} height={1} fill="rgba(236, 72, 153, 0.55)" stroke="rgba(255, 255, 255, 0.7)" strokeWidth={0.05} />
        ))}
      </g>
    ) : null;
    return (
      <div className={`border border-green-800 bg-black/60 p-2 flex flex-col gap-1 ${edit.zoomed ? "h-full min-h-0" : ""}`} onPointerDown={(e) => e.stopPropagation()}>
        {/* (the small minimap has no buttons: its enlarge button is in the block's header) */}
        {edit.zoomed && <div className="flex flex-wrap items-center gap-1 text-[10px] font-mono">
          {(["floor", "ceiling"] as const).map((s) => (
            <button
              key={s}
              type="button"
              {...(s === "floor" ? searchAnchor("tool.minimap.floor") : searchAnchor("tool.minimap.ceiling"))}
              onClick={() => edit.onSurface(s)}
              className={`border rounded-sm px-2 py-0.5 ${edit.surface === s ? (s === "floor" ? "border-emerald-400 bg-emerald-400/20 text-emerald-200" : "border-sky-400 bg-sky-400/20 text-sky-200") : "border-neutral-600 text-neutral-300 hover:bg-neutral-800"}`}
              title={t(s === "floor" ? "minimap.editFloors" : "minimap.editCeilings")}
            >
              {s === "floor" ? t("minimap.floor") : t("minimap.ceiling")}
            </button>
          ))}
          <button type="button" {...searchAnchor("tool.minimap.sight")} aria-pressed={showSight} onClick={() => setShowSight((v) => !v)} className={`border rounded-sm px-2 py-0.5 ${showSight ? "border-cyan-400 bg-cyan-400/20 text-cyan-200" : "border-neutral-600 text-neutral-300 hover:bg-neutral-800"}`} title={t("minimap.sightHint")}>{showSight ? t("minimap.sightCount", { n: sightCells.size }) : t("minimap.sight")}</button>
          {edit.zones && <button type="button" {...searchAnchor("tool.minimap.zones")} aria-pressed={showZones} onClick={() => setShowZones((v) => !v)} className={`border rounded-sm px-2 py-0.5 ${showZones ? "border-violet-400 bg-violet-400/20 text-violet-200" : "border-neutral-600 text-neutral-300 hover:bg-neutral-800"}`} title={t("minimap.zonesHint")}>{t("minimap.zones")}</button>}
          <button type="button" {...searchAnchor("tool.minimap.textures")} aria-pressed={textures} onClick={() => setTextures(v => !v)} className={`border rounded-sm px-2 py-0.5 ${textures ? "border-amber-400 bg-amber-400/20 text-amber-200" : "border-neutral-600 text-neutral-200"}`}>{t("minimap.textures")}</button>
          {edit.selection && <SelectionModeBar mode={edit.selection.mode} count={edit.selection.count} onMode={edit.selection.onMode} />}
          <span className="text-neutral-500 ml-auto">{t("minimap.mapSize", { width: W, height: H })}</span>
          {edit.onZoom && (
            <button
              type="button"
              onClick={edit.onZoom}
              className="border border-neutral-600 rounded-sm px-2 py-0.5 text-neutral-200 hover:bg-neutral-800"
              title={t("minimap.backToTheSmallMinimap")}
              aria-label={t("minimap.shrinkTheMinimap")}
            >
              ⤡
            </button>
          )}
        </div>}
        <svg
          ref={edit.zoomed ? wheelRef : undefined}
          viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
          className={`block w-full cursor-crosshair touch-none ${edit.zoomed ? "min-h-0 flex-1" : ""}`}
          style={edit.zoomed ? undefined : { aspectRatio: `${view.w} / ${view.h}` }}
          aria-label={t("minimap.mapName", { name: map.name })}
          onClick={(e) => click(e, false)}
          onContextMenu={(e) => click(e, true)}
          onPointerDown={dragStart}
          onPointerMove={dragMove}
          onPointerUp={(e) => dragEnd(e, true)}
          onPointerCancel={(e) => dragEnd(e, false)}
          onLostPointerCapture={(e) => dragEnd(e, false)}
          onPointerLeave={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) dragEnd(e, false);
            edit.onHover?.(null);
          }}
        >
        {textureDefs}
        {paper && (
          <defs>
            <pattern id={hatchId} width={0.34} height={0.34} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width={0.34} height={0.34} fill="#150e07" />
              <line x1={0} y1={0} x2={0} y2={0.34} stroke="#a47c34" strokeWidth={0.15} />
            </pattern>
          </defs>
        )}
          {paper && <rect x={-0.5} y={-0.5} width={W + 1} height={H + 1} fill="#1c140c" />}
          {cells}
          {hatchedWalls}
          {visible("door") && doorBars}
          {vacuumTint}
          {vacuumMarkers}
          {restricted}
          {showSight && [...sightCells].map((key) => {
            const [x, y] = key.split(",").map(Number);
            // (a wall cell counts as seen when a sight line reaches it: amber; floor and doors: cyan)
            const wall = map.cells[y]?.[x] === "wall";
            return <rect key={`s${key}`} x={x} y={y} width={1} height={1} fill={wall ? "rgba(251, 146, 60, 0.5)" : "rgba(34, 211, 238, 0.4)"} stroke="rgba(255, 255, 255, 0.35)" strokeWidth={0.04} pointerEvents="none" />;
          })}
          {zoneLayer}
          {bridges}
          {ladders}
          {windows}
          {fenceMarkElements}
          {operableMarks}
          {markers}
          {edit.selection?.cells.map((cell) => (
            <rect key={cellKey(cell)} x={cell.x} y={cell.y} width={1} height={1}
              fill={edit.selection?.mode === "area" ? "#ffffff35" : "#22d3ee35"} stroke={edit.selection?.mode === "area" ? "#fff" : "#22d3ee"}
              strokeWidth={0.06} pointerEvents="none" />
          ))}
          {edit.onSelect && dragPreview && (
            <rect
              x={dragPreview.x0}
              y={dragPreview.y0}
              width={dragPreview.x1 - dragPreview.x0 + 1}
              height={dragPreview.y1 - dragPreview.y0 + 1}
              fill="rgba(255, 255, 255, 0.22)"
              stroke="#ffffff"
              strokeWidth={0.12}
              strokeDasharray="0.4 0.25"
              pointerEvents="none"
            />
          )}
          {paste && (
            <g pointerEvents="none">
              {paste.clip.layout.flatMap((row, ly) =>
                [...row].map((char, lx) => {
                  const { at, clip } = paste;
                  const x = at.x + lx;
                  const y = at.y + ly;
                  if (x < 0 || y < 0 || x >= W || y >= H || !clipHasCell(clip, lx, ly)) return null;
                  return <rect key={`p${lx},${ly}`} x={x} y={y} width={1} height={1} fill={char === "W" ? "rgba(0, 0, 0, 0.55)" : char === "D" ? "rgba(160, 60, 60, 0.6)" : "rgba(255, 196, 0, 0.28)"}
                    stroke={clip.mask ? "#ffc400" : undefined} strokeWidth={0.06} />;
                }),
              )}
              {paste.doomed.map((c) => <rect key={`d${c.x},${c.y}`} x={c.x + 0.08} y={c.y + 0.08} width={0.84} height={0.84} fill="rgba(239, 68, 68, 0.45)" stroke="#ef4444" strokeWidth={0.14} />)}
              {!paste.clip.mask && <rect x={paste.at.x} y={paste.at.y} width={paste.clip.w} height={paste.clip.h} fill="none" stroke="#ffc400" strokeWidth={0.14} strokeDasharray="0.4 0.25" />}
            </g>
          )}
          <rect x={0} y={0} width={W} height={H} fill="none" stroke={edit.surface === "floor" ? "#4ade80" : "#38bdf8"} strokeWidth={0.1} strokeDasharray="0.5 0.3" />
          {/* the deck's start: a flag-like marker, pointing the way the party faces there */}
          {visible("start") && <g transform={`translate(${map.start.cell.x + 0.5} ${map.start.cell.y + 0.5}) rotate(${FACING_DEGREES[map.start.facing]})`}>
            <circle r={0.46} fill="none" stroke={CATEGORY_COLORS.start} strokeWidth={0.1} />
            <polygon points="0,-0.36 0.2,0.1 -0.2,0.1" fill={CATEGORY_COLORS.start} />
          </g>}
          <g transform={`translate(${pos.x + 0.5} ${pos.y + 0.5}) rotate(${FACING_DEGREES[dir]})`}>
            <polygon points="0,-0.42 0.34,0.34 0,0.16 -0.34,0.34" fill={paper ? "#9c1f18" : PLAYER_COLOR} stroke={paper ? "#3a0d0a" : "#062b12"} strokeWidth={0.07} strokeLinejoin="round" />
          </g>
        </svg>
      </div>
    );
  }

  return (
    <div
      className={`border ${paper ? "border-[#b8902f] bg-[#1c140c]" : `border-green-800 ${compact ? "bg-black/25" : "bg-black/60"}`} ${compact ? "p-1" : "p-2"}`}
    >
      <svg
        viewBox={`0 0 ${span} ${span}`}
        className="block w-full aspect-square"
        style={{ opacity: compact ? 0.8 : 1 }}
        aria-label={t("minimap.mapName", { name: map.name })}
      >
        {/* the map, slid so the player's cell sits in the middle */}
        {textureDefs}
        {paper && (
          <defs>
            <pattern id={hatchId} width={0.34} height={0.34} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width={0.34} height={0.34} fill="#150e07" />
              <line x1={0} y1={0} x2={0} y2={0.34} stroke="#a47c34" strokeWidth={0.15} />
            </pattern>
          </defs>
        )}
        <g
          style={{
            transform: `translate(${radius - focus.x}px, ${radius - focus.y}px)`,
            transition: "transform 180ms ease-out",
          }}
        >
          {exploredMask}
          <g mask={exploredMask ? `url(#${maskId})` : undefined}>
          {cells}
          {hatchedWalls}
          {visible("door") && doorBars}
          {vacuumTint}
          {vacuumMarkers}
          {restricted}
          {showSight && [...sightCells].map((key) => {
            const [x, y] = key.split(",").map(Number);
            // (a wall cell counts as seen when a sight line reaches it: amber; floor and doors: cyan)
            const wall = map.cells[y]?.[x] === "wall";
            return <rect key={`s${key}`} x={x} y={y} width={1} height={1} fill={wall ? "rgba(251, 146, 60, 0.5)" : "rgba(34, 211, 238, 0.4)"} stroke="rgba(255, 255, 255, 0.35)" strokeWidth={0.04} pointerEvents="none" />;
          })}
          {bridges}
          {ladders}
          {windows}
          {fenceMarkElements}
          {lootMarks}
          </g>
        </g>
        {/* the party: an arrowhead with a notched tail, pointing its way */}
        <g
          style={{
            transform: `translate(${radius + 0.5 + pos.x - focus.x}px, ${radius + 0.5 + pos.y - focus.y}px) rotate(${angleRef.current}deg)`,
            transition: "transform 180ms ease-out",
          }}
        >
          <polygon
            points="0,-0.42 0.34,0.34 0,0.16 -0.34,0.34"
            fill={paper ? "#9c1f18" : PLAYER_COLOR}
            stroke={paper ? "#3a0d0a" : "#062b12"}
            strokeWidth={0.07}
            strokeLinejoin="round"
          />
        </g>
      </svg>
    </div>
  );
}

// What of a map the chart shows - the cells' structure and where the placed things are (not their other settings:
// a chance, a colour or an intensity being dragged does not change the chart). Worked out once for each map.
const chartOf = new WeakMap<GameMap, string>();
function chartKey(map: GameMap): string {
  let key = chartOf.get(map);
  if (key === undefined) {
    const at = (c: Vec2 | undefined) => (c ? `${c.x},${c.y}` : "");
    key = [
      map.id,
      map.structureKey ?? "",
      // (a fence piece's marks follow its side and its turn)
      map.props?.map((p) => `${p.prop}${at(p.cell)}${p.at}${p.offset?.join(",") ?? ""}${fenceFormOf(p.prop) ? `${p.rotation ?? ""}${p.fence?.opaque ?? ""}${p.fence?.layers ?? ""}${p.fence?.cross ?? ""}` : ""}`).join(";"),
      map.decals?.map((d) => `${at(d.cell)}${d.surface}`).join(";"),
      map.actors?.map((a) => `${at(a.cell)}${a.facing}`).join(";"),
      map.items?.map((i) => `${at(i.cell)}${i.offset?.join(",") ?? ""}`).join(";"),
      map.lights?.map((l) => `${l.x},${l.y}${l.pos?.join(",") ?? ""}`).join(";"),
      map.smokes?.map((m) => `${at(m.cell)}${m.pos.join(",")}`).join(";"),
      map.sounds?.map((s) => `${s.x},${s.y}${s.pos?.join(",") ?? ""}`).join(";"),
      map.exits?.map((e) => at(e.cell)).join(";"),
      map.stairs?.map((s) => at(s.cell)).join(";"),
      map.chanceWalls?.map((w) => at(w.cell)).join(";"),
      map.restricted?.map(at).join(";"),
      // (the sound zones' cells)
      map.acoustics?.map((z) => z.cells.map((r) => r.join(".")).join(",")).join(";"),
      // (the operable props' links)
      operableLinks(map).map((l) => `${at(l.from)}>${at(l.to)}${l.kind}`).join(";"),
    ].join("|");
    chartOf.set(map, key);
  }
  return key;
}
// The chart is drawn again only when something it shows changed: it is a few hundred SVG elements, and the
// editor changes the map on every step of a dragged slider. (The callbacks in `edit` are not compared: the
// ones that look at changing state go through refs in the app.)
function sameChart(a: MinimapProps, b: MinimapProps): boolean {
  if (a.map.world !== b.map.world) return false;
  if (a.explored !== b.explored) return false;
  if (a.vacuumCells !== b.vacuumCells || a.map.vacuumAt !== b.map.vacuumAt) return false;
  if (a.big !== b.big || a.compact !== b.compact || a.showRestricted !== b.showRestricted || a.dir !== b.dir || a.pos.x !== b.pos.x || a.pos.y !== b.pos.y) return false;
  if (a.locked?.join() !== b.locked?.join() || JSON.stringify(a.loot) !== JSON.stringify(b.loot)) return false;
  if (a.map !== b.map && chartKey(a.map) !== chartKey(b.map)) return false;
  const e = a.edit;
  const f = b.edit;
  if (!!e !== !!f) return false;
  if (e && f) {
    if (e.verb !== f.verb || e.surface !== f.surface || e.zoomed !== f.zoomed || e.paste !== f.paste) return false;
    if (e.selection?.mode !== f.selection?.mode || e.selection?.cells !== f.selection?.cells || e.selection?.count !== f.selection?.count) return false;
    if ([...(e.hiddenCategories ?? [])].sort().join() !== [...(f.hiddenCategories ?? [])].sort().join()) return false;
    if (!!e.onMarker !== !!f.onMarker || !!e.onSelect !== !!f.onSelect || !!e.onZoom !== !!f.onZoom) return false;
    if (e.zones?.key !== f.zones?.key) return false;
  }
  return true;
}
export const Minimap = memo(profWork("minimapRender", MinimapImpl), sameChart);
Minimap.displayName = "Minimap";
