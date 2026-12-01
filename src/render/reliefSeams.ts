export type WallSide = 0 | 1;
export type WallEdges<T> = [T, T];

export interface WallSeamEdge {
  width: number;
  depth: number;
}

export interface WallSeam {
  sides: WallEdges<WallSeamEdge | null>;
  top?: number;
  bottom?: number;
}

// Contribution of the seam depth, with zero slope at both ends of the band.
export function edgeWeight(distance: number, width: number): number {
  if (width <= 0 || distance >= width) return 0;
  const t = Math.max(0, distance) / width;
  return 1 - t * t * (3 - 2 * t);
}

export function blendWallSeam(z: number, x: number, y: number, width: number, height: number, seam: WallSeam): number {
  const [left, right] = seam.sides;
  const l = left ? edgeWeight(x, left.width) : 0;
  const r = right ? edgeWeight(width - x, right.width) : 0;
  // Give the nearest edge priority where wide bands overlap. Each edge
  // still reaches its own target exactly.
  const lw = l * (1 - r * x / width);
  const rw = r * (1 - l * (1 - x / width));
  const remaining = (1 - l) * (1 - r);
  // Preserve the existing profile on either side when easing into a floor or
  // ceiling. The vertical joins then see the same line at every height.
  const horizontal = Math.max(edgeWeight(y, seam.top ?? 0), edgeWeight(height - y, seam.bottom ?? 0));
  const sideClearance = 1 - edgeWeight(Math.min(x, width - x), Math.max(seam.top ?? 0, seam.bottom ?? 0));
  return z * remaining * (1 - horizontal * sideClearance) + (left?.depth ?? 0) * lw + (right?.depth ?? 0) * rw;
}

interface Panel {
  x: number;
  z: number;
  y: number;
  rotY: number;
  width: number;
  height: number;
}

interface Edge {
  panel: number;
  side: WallSide;
  nx: number;
  nz: number;
  ex: number;
  ez: number;
  top: number;
  bottom: number;
}

export interface WallMeeting {
  a: Edge;
  b: Edge;
  mode: -1 | 0 | 1;
}

function meetingMode(a: Edge, b: Edge): WallMeeting["mode"] | undefined {
  if (a.nx === b.nx && a.nz === b.nz && a.ex === -b.ex && a.ez === -b.ez) return 0;
  if (a.ex === b.nx && a.ez === b.nz && b.ex === a.nx && b.ez === a.nz) return 1;
  if (a.ex === -b.nx && a.ez === -b.nz && b.ex === -a.nx && b.ez === -a.nz) return -1;
}

// Match only reciprocal neighbours on each overlapping height interval.
// Diagonally touching solid cells can put four faces at one grid corner.
export function wallMeetings(panels: readonly Panel[]): WallMeeting[] {
  const points = new Map<string, Edge[]>();
  panels.forEach((p, panel) => {
    const nx = Math.round(Math.sin(p.rotY));
    const nz = Math.round(Math.cos(p.rotY));
    for (const side of [0, 1] as const) {
      const sign = 2 * side - 1;
      const ex = nz * sign;
      const ez = -nx * sign;
      const key = `${Math.round(2 * p.x + ex * p.width)},${Math.round(2 * p.z + ez * p.width)}`;
      const edge = { panel, side, nx, nz, ex, ez, top: p.y + p.height / 2, bottom: p.y - p.height / 2 };
      const list = points.get(key);
      if (list) list.push(edge);
      else points.set(key, [edge]);
    }
  });
  const meetings: WallMeeting[] = [];
  for (const edges of points.values()) {
    if (edges.length < 2) continue;
    const cuts = [...new Set(edges.flatMap(({ top, bottom }) => [top, bottom]))].sort((a, b) => a - b);
    for (let i = 1; i < cuts.length; i++) {
      if (cuts[i] - cuts[i - 1] < 1e-5) continue;
      const y = (cuts[i] + cuts[i - 1]) / 2;
      const active = edges.filter(({ top, bottom }) => bottom < y && y < top);
      const partners = active.map(a => active.filter(b => meetingMode(a, b) !== undefined));
      active.forEach((a, j) => {
        const [b] = partners[j];
        if (partners[j].length !== 1) return;
        const k = active.indexOf(b);
        if (k > j && partners[k].length === 1 && partners[k][0] === a) meetings.push({ a, b, mode: meetingMode(a, b)! });
      });
    }
  }
  return meetings;
}

export function meanEdgeDepth(edge: readonly { y0: number; y1: number; z0: number; z1: number }[]): number {
  let sum = 0;
  let height = 0;
  for (const { y0, y1, z0, z1 } of edge) {
    sum += (y0 - y1) * (z0 + z1) / 2;
    height += y0 - y1;
  }
  return height > 0 ? sum / height : 0;
}
