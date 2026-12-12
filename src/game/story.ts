import type { Direction, Vec2 } from "./types";

// Story: what the crew has found out on a ship (its flags), the terminals
// to read, the locks on doors and terminals, and the deck's triggers - "when
// this happens (and these flags are up), do that". A deck's map file holds
// its terminals and triggers (see MapFile); the flags last for the run, the
// ones named "story.*" for good (see meta.ts).
//
// Actions are short strings, easy to write by hand in a map file:
//   "set:flag"      the flag up         "clear:flag"   the flag down
//   "log:text"      a line in the log   "show:id"      a terminal opened
//   "unlock:x,y"    the door there unlocked (it stays shut)
//   "crack-glass:x,y,N" / "break-glass:x,y,N" / "seal-breach:x,y,N"  change a hull window
//   "open:x,y"      the door there unlocked and opened
//   "alert:20"      the ship's alert up (or down: "alert:-20") that much
//   "power:on"      the ship's power back (or "power:off")
//   "turrets:ally"  the ship's turrets fire at its robots ("off": powered
//                   down, "hostile": back to normal)
//   "cameras:off"   the ship's cameras dark ("on": watching again)
//   "stance:fooled" every robot aboard takes the crew for its own (new IDs
//                   from the security room) - or "dormant", "hostile"
// Conditions: a flag that must be up ("flag") or down ("!flag").

// A lock on a door or a terminal: it opens once `key` is up (a code read in
// a log, a keycard picked up) - or the crew's hacker breaks it, if `hack`
// (1..3: how hard; it costs them energy and time).
// A code lock (`code`) has a keypad: its code - a new one each ship - is
// shown on one of the ship's code-holding terminals (see shipPlan.ts). A lock
// with a `chance` is on only in some ships (the more, the tighter its
// security - see ShipMood.locks).
export interface Lock {
  key?: string;
  // An inventory item that opens a door's lock.
  keyItem?: string;
  hack?: number;
  code?: boolean;
  chance?: number;
  // what the party is told when it's shut (default: "It's locked.")
  message?: string;
}

// A terminal: a screen of text, opened by touching a decal whose action is
// "terminal:<id>" (or with Use, facing it). Its `do` runs the first time
// it's read.
// A code-holding terminal (`codes`) also shows the codes of some of the
// ship's code locks: where its text has "{codes}", else after it.
export interface Terminal {
  title: string;
  text: string;
  lock?: Lock;
  do?: string[];
  codes?: boolean;
}

// When a trigger fires: the party steps into a cell ("enter"), reads a
// terminal ("read"), opens a door ("open" - x, y: its cell), picks up an
// item ("pickup"), or arrives on the deck ("start").
export interface Trigger {
  on: "enter" | "read" | "open" | "pickup" | "start";
  x?: number;
  y?: number;
  terminal?: string;
  item?: string;
  if?: string[];
  do: string[];
  // fires each time (default: once a run)
  repeat?: boolean;
}

export type StoryEvent =
  | { on: "enter"; cell: Vec2 }
  | { on: "open"; cell: Vec2 }
  | { on: "read"; terminal: string }
  | { on: "pickup"; item: string }
  | { on: "start" };

export function triggerMatches(trigger: Trigger, event: StoryEvent): boolean {
  if (trigger.on !== event.on) return false;
  switch (event.on) {
    case "enter":
    case "open":
      return trigger.x === event.cell.x && trigger.y === event.cell.y;
    case "read":
      return trigger.terminal === event.terminal;
    case "pickup":
      return trigger.item === undefined || trigger.item === event.item;
    case "start":
      return true;
  }
}

export function conditionsMet(conditions: string[] | undefined, has: (flag: string) => boolean): boolean {
  return (conditions ?? []).every((c) => (c.startsWith("!") ? !has(c.slice(1)) : has(c)));
}

export type StoryStep =
  | { kind: "set" | "clear" | "log" | "show"; value: string }
  | { kind: "unlock" | "open"; cell: Vec2 }
  | { kind: "crack-glass" | "break-glass" | "seal-breach"; cell: Vec2; side: Direction }
  | { kind: "alert"; amount: number }
  | { kind: "power"; on: boolean }
  | { kind: "stance"; stance: "dormant" | "fooled" | "hostile" }
  | { kind: "turrets"; mode: "ally" | "off" | "hostile" }
  | { kind: "cameras"; on: boolean };

// an action string as a step; null: one that makes no sense
export function parseAction(action: string): StoryStep | null {
  const colon = action.indexOf(":");
  if (colon < 0) return null;
  const kind = action.slice(0, colon).trim();
  const value = action.slice(colon + 1).trim();
  if (kind === "set" || kind === "clear" || kind === "log" || kind === "show") return { kind, value };
  if (kind === "power" && (value === "on" || value === "off")) return { kind, on: value === "on" };
  if (kind === "stance" && (value === "dormant" || value === "fooled" || value === "hostile")) return { kind, stance: value };
  if (kind === "turrets" && (value === "ally" || value === "off" || value === "hostile")) return { kind, mode: value };
  if (kind === "cameras" && (value === "on" || value === "off")) return { kind, on: value === "on" };
  if (kind === "alert") {
    const amount = Number(value);
    return Number.isFinite(amount) ? { kind, amount } : null;
  }
  if (kind === "crack-glass" || kind === "break-glass" || kind === "seal-breach") {
    const face = /^(-?\d+)\s*,\s*(-?\d+)\s*,\s*([NESW])$/i.exec(value);
    if (!face) return null;
    const x = Number(face[1]), y = Number(face[2]);
    return Number.isSafeInteger(x) && Number.isSafeInteger(y)
      ? { kind, cell: { x, y }, side: face[3].toUpperCase() as Direction } : null;
  }
  if (kind === "unlock" || kind === "open") {
    const [x, y] = value.split(",").map((v) => Number(v.trim()));
    return Number.isInteger(x) && Number.isInteger(y) ? { kind, cell: { x, y } } : null;
  }
  return null;
}

// a door's lock taken off on a deck, as a run flag
export const unlockedFlag = (mapId: string, cell: Vec2) => `unlocked:${mapId}:${cell.x},${cell.y}`;

// The crew's hacker: who breaks locks, and what a lock of each level costs
// them (energy, and the time it takes).
export const HACKER_ROLE = "ANDROID";
export const HACK_ENERGY = 8;
export const HACK_MS = 1500;
