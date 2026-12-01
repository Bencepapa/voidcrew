export type WallSide = 0 | 1;
export type WallEdges<T> = [T, T];

// One height interval of a seam target, from y0 to y1 with z0/z1 at its ends.
// Like a relief edge profile, y0 may be above or below y1 depending on the
// coordinate system (world height or distance from a panel's top).
export interface WallSeamProfilePiece {
  y0: number;
  y1: number;
  z0: number;
  z1: number;
}

// A constant target ("Sík") or a per-height profile ("Átlag").
export type WallSeamDepth = number | readonly WallSeamProfilePiece[];

export interface WallSeamEdge {
  width: number;
  depth: WallSeamDepth;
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

export function profileDepthAt(profile: readonly WallSeamProfilePiece[], y: number): number {
  const count = profile.length;
  if (!count) return 0;
  const first = profile[0];
  const descending = first.y0 > first.y1;
  let top = 0;
  let bottom = count - 1;
  while (top <= bottom) {
    const index = (top + bottom) >> 1;
    const piece = profile[index];
    const pieceTop = Math.min(piece.y0, piece.y1);
    const pieceBottom = Math.max(piece.y0, piece.y1);
    if (y > pieceBottom) {
      if (descending) bottom = index - 1;
      else top = index + 1;
    } else if (y < pieceTop) {
      if (descending) top = index + 1;
      else bottom = index - 1;
    } else {
      const span = piece.y1 - piece.y0;
      if (Math.abs(span) < 1e-9) return piece.z0;
      return piece.z0 + (piece.z1 - piece.z0) * ((y - piece.y0) / span);
    }
  }
  // Outside the profile, keep its nearest end.
  if (descending ? y > first.y0 : y < first.y0) return first.z0;
  return profile[count - 1].z1;
}

export function seamDepthAt(depth: WallSeamDepth, y: number): number {
  return typeof depth === "number" ? depth : profileDepthAt(depth, y);
}

// Average two or more edge profiles sampled at the same world heights. Every
// piece boundary becomes a sample; a jump there gets a sample just above and
// just below it, so the average keeps the step instead of smearing it over
// the whole feature.
export function averageEdgeProfile(profiles: readonly (readonly WallSeamProfilePiece[])[]): WallSeamProfilePiece[] {
  const usable = profiles.filter((profile) => profile.length > 0);
  if (!usable.length) return [];
  const ranges = usable.map((profile) => {
    let min = Infinity;
    let max = -Infinity;
    for (const piece of profile) {
      min = Math.min(min, piece.y0, piece.y1);
      max = Math.max(max, piece.y0, piece.y1);
    }
    return { min, max };
  });
  const epsilon = 1e-4;
  const cuts = new Set<number>();
  for (const profile of usable) for (const piece of profile) {
    cuts.add(piece.y0);
    cuts.add(piece.y1);
  }
  const averageAt = (y: number) => {
    let sum = 0;
    let count = 0;
    usable.forEach((profile, index) => {
      const { min, max } = ranges[index];
      if (y < min - epsilon || y > max + epsilon) return;
      sum += profileDepthAt(profile, y);
      count++;
    });
    return count ? sum / count : 0;
  };
  const jumps = new Set<number>();
  for (const profile of usable) {
    for (let index = 1; index < profile.length; index++) {
      const previous = profile[index - 1];
      const next = profile[index];
      if (Math.abs(previous.y1 - next.y0) < 1e-9 && Math.abs(previous.z1 - next.z0) > 1e-9) {
        jumps.add(previous.y1);
      }
    }
  }
  const sorted = [...cuts].sort((a, b) => b - a);
  const samples: number[] = [];
  sorted.forEach((y, index) => {
    if (index === 0 || index === sorted.length - 1) {
      samples.push(y);
    } else if (jumps.has(y)) {
      samples.push(y + epsilon);
      samples.push(y - epsilon);
    } else {
      samples.push(y);
    }
  });
  samples.sort((a, b) => b - a);
  const result: WallSeamProfilePiece[] = [];
  for (let index = 1; index < samples.length; index++) {
    const top = samples[index - 1];
    const bottom = samples[index];
    if (top - bottom < 1e-9) continue;
    result.push({ y0: top, y1: bottom, z0: averageAt(top), z1: averageAt(bottom) });
  }
  return result;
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
  const leftDepth = left ? seamDepthAt(left.depth, y) : 0;
  const rightDepth = right ? seamDepthAt(right.depth, y) : 0;
  return z * remaining * (1 - horizontal * sideClearance) + leftDepth * lw + rightDepth * rw;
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
