import { wallSkyOpeningFaces } from "../game/wallSkyOpeningFaces";
import { textureTuning } from "../render/textureTuning";
import type { Direction, GameMap, Vec2 } from "../game/types";
import { CATEGORY_COLORS } from "../editor/categoryColors";
import { fenceIndex, fenceMarks } from "../game/fences";

// a side of a cell as a line, in cell units from its top-left corner
const EDGE: Record<Direction, [number, number, number, number]> = {
  N: [0.08, 0.1, 0.92, 0.1],
  S: [0.08, 0.9, 0.92, 0.9],
  E: [0.9, 0.08, 0.9, 0.92],
  W: [0.1, 0.08, 0.1, 0.92],
};
const LADDER_COLOR = "#d4a72c";
const WINDOW_COLOR = "#9fc4ff";
const BRIDGE_COLOR = "rgba(120, 190, 130, 0.85)";
export function buildMinimapStaticMarks(
  map: GameMap, editing: boolean, restrictedVisible: boolean, bridgesVisible: boolean, laddersVisible: boolean,
) {
  const restricted = restrictedVisible
    ? (map.restricted ?? []).map((c) => (
        <rect key={`r${c.x},${c.y}`} x={c.x + 0.04} y={c.y + 0.04} width={0.92} height={0.92} fill="rgba(220, 40, 40, 0.45)" />
      ))
    : [];
  const bridges = (bridgesVisible ? map.bridges ?? [] : []).map((b) => (
    <rect
      key={`b${b.cell.x},${b.cell.y}`}
      x={b.cell.x + (b.axis === "EW" ? 0 : 0.3)}
      y={b.cell.y + (b.axis === "EW" ? 0.3 : 0)}
      width={b.axis === "EW" ? 1 : 0.4}
      height={b.axis === "EW" ? 0.4 : 1}
      fill={editing ? CATEGORY_COLORS.bridge : BRIDGE_COLOR}
    />
  ));
  const edge = (key: string, cell: Vec2, side: Direction, color: string) => {
    const [x1, y1, x2, y2] = EDGE[side];
    return (
      <line
        key={key}
        x1={cell.x + x1}
        y1={cell.y + y1}
        x2={cell.x + x2}
        y2={cell.y + y2}
        stroke={color}
        strokeWidth={0.14}
        strokeLinecap="round"
      />
    );
  };
  const ladders = (laddersVisible ? map.ladders ?? [] : []).map((l) => edge(`l${l.cell.x},${l.cell.y},${l.wall}`, l.cell, l.wall, editing ? CATEGORY_COLORS.ladder : LADDER_COLOR));
  const windows = wallSkyOpeningFaces(map, id => textureTuning(id)?.skyBehind === true).map((p) => edge(`w${p.cell.x},${p.cell.y},${p.side}`, p.cell, p.side, WINDOW_COLOR));
  // the fences and blocks (see game/fences.ts), in play too: a block is an amber square with a cross (dashed when it is
  // see-through), a fence a line - cyan along an edge, green through the middle - each on a dark underline
  const fenceMarkElements = fenceMarks(fenceIndex(map.props)).map((m, i) =>
    m.kind === "block" ? (
      <g key={`fb${i}`} pointerEvents="none">
        <rect x={m.x + 0.1} y={m.y + 0.1} width={0.8} height={0.8} fill="#d9a441" fillOpacity={m.opaque ? 0.95 : 0.55} stroke="#151515" strokeWidth={0.08} strokeDasharray={m.opaque ? undefined : "0.18 0.1"} />
        <path d={`M ${m.x + 0.2} ${m.y + 0.2} L ${m.x + 0.8} ${m.y + 0.8} M ${m.x + 0.8} ${m.y + 0.2} L ${m.x + 0.2} ${m.y + 0.8}`} stroke="#151515" strokeWidth={0.1} />
      </g>
    ) : m.kind === "cross" ? (
      // foliage: an X in the cell (magenta; one more dashed X behind it for each layer, up to three)
      <g key={`fx${i}`} pointerEvents="none" fill="none" strokeLinecap="round" strokeDasharray={m.opaque ? undefined : "0.16 0.1"}>
        {Array.from({ length: Math.min(3, m.layers) }, (_, k) => {
          const o = (k - (Math.min(3, m.layers) - 1) / 2) * 0.16;
          const d = m.diagonal
            ? `M ${m.x + 0.15 + o} ${m.y + 0.15 - o} L ${m.x + 0.85 + o} ${m.y + 0.85 - o} M ${m.x + 0.85 + o} ${m.y + 0.15 + o} L ${m.x + 0.15 + o} ${m.y + 0.85 + o}`
            : `M ${m.x + 0.1} ${m.y + 0.5 + o} L ${m.x + 0.9} ${m.y + 0.5 + o} M ${m.x + 0.5 + o} ${m.y + 0.1} L ${m.x + 0.5 + o} ${m.y + 0.9}`;
          return (
            <g key={k}>
              <path d={d} stroke="#151515" strokeWidth={0.2} strokeDasharray="none" />
              <path d={d} stroke="#ff7de0" strokeWidth={0.1} />
            </g>
          );
        })}
      </g>
    ) : (
      <g key={`fl${i}`} pointerEvents="none">
        {/* (layered: that many parallel bands, up to three, lime; a plain fence is one band) */}
        {Array.from({ length: Math.min(3, m.layers) }, (_, k) => {
          const n = Math.min(3, m.layers);
          const dx = m.y1 === m.y2 ? 0 : (k - (n - 1) / 2) * 0.2;
          const dy = m.y1 === m.y2 ? (k - (n - 1) / 2) * 0.2 : 0;
          const base = { x1: m.x1 + 0.5 + dx, y1: m.y1 + 0.5 + dy, x2: m.x2 + 0.5 + dx, y2: m.y2 + 0.5 + dy };
          return (
            <g key={k}>
              <line {...base} stroke="#151515" strokeWidth={n > 1 ? 0.2 : 0.26} strokeLinecap="butt" />
              <line {...base} stroke={n > 1 ? "#d4ff3f" : m.form === "edge" ? "#4fd1ff" : "#7dff9a"} strokeWidth={n > 1 ? 0.08 : 0.14} strokeLinecap="butt" strokeDasharray={m.opaque ? undefined : "0.2 0.12"} />
            </g>
          );
        })}
      </g>
    ),
  );
  return { restricted, bridges, ladders, windows, fenceMarkElements };
}
