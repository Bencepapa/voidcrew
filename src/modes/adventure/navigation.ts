// Path finding for click-to-walk: A* over a grid finer than the map's cells,
// using the same collision the free movement uses, so a path never leads
// where the body can't go.

import { floorHeight } from "../../game/mapGeometry";
import { spotBlocked, type DoorState } from "../../game/freeMovement";
import { MAX_STEP } from "../../game/heights";
import type { GameMap } from "../../game/types";

export interface Point {
  x: number;
  z: number;
}

export interface Path {
  // waypoints after the start
  points: Point[];
  // false: the goal can't be reached, the path ends as near to it as one can get
  reached: boolean;
}

const PER_CELL = 4;
const SAMPLE = 0.1;

export function findPath(map: GameMap, from: Point, to: Point, doors: DoorState): Path {
  const w = map.width * PER_CELL;
  const h = map.height * PER_CELL;
  const worldOf = (i: number): Point => ({ x: -0.5 + ((i % w) + 0.5) / PER_CELL, z: -0.5 + (Math.floor(i / w) + 0.5) / PER_CELL });
  const floorAt = (p: Point) => floorHeight(map, Math.round(p.x), Math.round(p.z));
  const fits = (p: Point, feet: number) =>
    p.x > -0.5 && p.z > -0.5 && p.x < map.width - 0.5 && p.z < map.height - 0.5 && !spotBlocked(map, p.x, p.z, feet, doors);
  // a straight walk from a to b stays free all the way
  const clear = (a: Point, b: Point) => {
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / SAMPLE));
    let feet = floorAt(a);
    for (let k = 1; k <= steps; k++) {
      const p = { x: a.x + ((b.x - a.x) * k) / steps, z: a.z + ((b.z - a.z) * k) / steps };
      if (!fits(p, feet)) return false;
      const floor = floorAt(p);
      if (Math.abs(floor - feet) > MAX_STEP + 1e-6) return false;
      feet = floor;
    }
    return true;
  };

  const dist = (i: number, p: Point) => {
    const q = worldOf(i);
    return Math.hypot(q.x - p.x, q.z - p.z);
  };

  // the node to start from: the nearest one walkable straight from where one stands
  let start = -1;
  const ci = Math.floor((from.x + 0.5) * PER_CELL);
  const cj = Math.floor((from.z + 0.5) * PER_CELL);
  for (let r = 0; r <= 2 && start < 0; r++) {
    for (let j = cj - r; j <= cj + r; j++) {
      for (let i = ci - r; i <= ci + r; i++) {
        if (i < 0 || j < 0 || i >= w || j >= h) continue;
        const n = j * w + i;
        if (clear(from, worldOf(n)) && (start < 0 || dist(n, from) < dist(start, from))) start = n;
      }
    }
  }
  if (start < 0) return { points: [], reached: false };

  const cost = new Map<number, number>([[start, 0]]);
  const came = new Map<number, number>();
  const closed = new Set<number>();
  const open = new Heap();
  open.push(start, dist(start, to));
  let best = start;
  const goalFree = fits(to, floorAt(to));
  let reached = false;

  while (open.size) {
    const node = open.pop();
    if (closed.has(node)) continue;
    closed.add(node);
    if (dist(node, to) < dist(best, to)) best = node;
    const here = worldOf(node);
    if (goalFree && dist(node, to) <= 1 / PER_CELL && clear(here, to)) {
      best = node;
      reached = true;
      break;
    }
    const x = node % w;
    const y = Math.floor(node / w);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dy) || x + dx < 0 || y + dy < 0 || x + dx >= w || y + dy >= h) continue;
        const next = (y + dy) * w + x + dx;
        if (closed.has(next) || !clear(here, worldOf(next))) continue;
        const g = cost.get(node)! + Math.hypot(dx, dy) / PER_CELL;
        if (g >= (cost.get(next) ?? Infinity)) continue;
        cost.set(next, g);
        came.set(next, node);
        open.push(next, g + dist(next, to));
      }
    }
  }

  const nodes: Point[] = [];
  for (let n: number | undefined = best; n !== undefined; n = came.get(n)) nodes.push(worldOf(n));
  nodes.reverse();
  if (reached) nodes.push({ x: to.x, z: to.z });

  // pull the path taut: from each corner, straight to the furthest node in sight
  const points: Point[] = [];
  let at = from;
  for (let i = 0; i < nodes.length; ) {
    let far = nodes.length - 1;
    while (far > i && !clear(at, nodes[far])) far--;
    at = nodes[far];
    points.push(at);
    i = far + 1;
  }
  return { points, reached };
}

// a binary min-heap of node ids by priority
class Heap {
  private items: { node: number; priority: number }[] = [];

  get size() {
    return this.items.length;
  }

  push(node: number, priority: number) {
    const items = this.items;
    let i = items.length;
    items.push({ node, priority });
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (items[parent].priority <= priority) break;
      items[i] = items[parent];
      i = parent;
    }
    items[i] = { node, priority };
  }

  pop(): number {
    const items = this.items;
    const top = items[0].node;
    const last = items.pop()!;
    if (items.length) {
      let i = 0;
      for (;;) {
        let child = 2 * i + 1;
        if (child >= items.length) break;
        if (child + 1 < items.length && items[child + 1].priority < items[child].priority) child++;
        if (items[child].priority >= last.priority) break;
        items[i] = items[child];
        i = child;
      }
      items[i] = last;
    }
    return top;
  }
}
