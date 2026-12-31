import { EXTRA_LIGHTS } from "../extraLights";
import * as THREE from "three";
import { gameClock } from "../../game/clock";
import { ACTOR_TYPES, type ActorState } from "../../game/actors";
import { lightLevel } from "../../game/lightEffects";
import type { GameMap } from "../../game/types";
import { cellKey, visibleCells } from "../../game/visibility";
import { effectiveViewDistance } from "../graphics";
import { easeReveal, type CellReveal } from "../cellReveal";
import { createLightReach, REACH_BYTES, POOL_DECAY, POOL_DECAY_TAG, type LightGridUniforms } from "../lightGrid";
import type { ActorEffectLightSource } from "./actorEffects";
import type { ActorEntry } from "./actorRendering";
import { CAMERA_ALARM_LIGHT, CAMERA_WATCH_LIGHT } from "./constants";
import { profBegin, profEnd } from "./frameProfiler";
import type { createMapLightState } from "./lightFixtures";
import { LIGHT_POOL_SIZE, LIGHT_FADE_SPAN, LIGHT_BEHIND_PENALTY, LIGHT_BEHIND_SLACK,
  LIGHT_KEEP_BIAS, LIGHT_SLOT_FADE, FIRE_LIGHT_INTENSITY, FIRE_LIGHT_RANGE, FIRE_LIGHT_LIFT, fireFlicker } from "./lighting";
import { smoothstep } from "./poses";
import type { ViewportSettings } from "./settings";
import type { createSmokeFire } from "./smokeFire";
import { WISP_COLOR, WISP_LIGHT_INTENSITY, WISP_LIGHT_RANGE, wispLightPulse } from "../../game/wisp";

// added to an NPC light's rank (see updateLightPool): more than any distance in sight
export const ACTOR_EFFECT_LIGHT_RANK = 1000;
const WISP_LIGHT_COLOR = parseInt(WISP_COLOR.slice(1), 16);

export function createLightPool(deps: {
  map: GameMap;
  scene: THREE.Scene;
  settings: ViewportSettings;
  settingsRef: { readonly current: ViewportSettings };
  lightGrid: LightGridUniforms;
  wallHeight: number;
  lights: ReturnType<typeof createMapLightState>;
  getLiveMap: () => GameMap;
  openDoorsRef: { readonly current: ReadonlySet<string> };
  // the game's own fog of war, if it has one
  getReveal: () => CellReveal | undefined;
  getActorMeshes: () => ReadonlyMap<number, ActorEntry>;
  smokeFire: Pick<ReturnType<typeof createSmokeFire>, "fireEmitters">;
  actorsRef: { readonly current: readonly ActorState[] };
  refreshSight: (party: { x: number; z: number }, range: number) => ReadonlySet<string>;
  // the NPCs' torches and lanterns (see actorEffects.ts)
  getActorEffectLights?: () => readonly ActorEffectLightSource[];
}) {
  const {
    map, scene, settings, settingsRef, lightGrid, wallHeight, lights,
    getLiveMap, openDoorsRef, getReveal, getActorMeshes, smokeFire, actorsRef, refreshSight, getActorEffectLights,
  } = deps;

  // (the graphics setting's size, at most LIGHT_POOL_SIZE - fixed for the
  // build: a new size is a new shader for every lit material, so it comes
  // with a rebuild rather than mid-game)
  const poolSize = Math.max(1, Math.min(LIGHT_POOL_SIZE, Math.round(settings.lightPool) || LIGHT_POOL_SIZE));
  const lightPool = Array.from({ length: poolSize }, (_, slot) => {
    // (its decay tags it as this slot's - see POOL_DECAY_TAG)
    const light = new THREE.PointLight(0xffffff, 0, 1, POOL_DECAY + (slot + 1) * POOL_DECAY_TAG);
    scene.add(light);
    // the source it serves (see poolSources), and how faded in; the reach
    // its bits in the reach texture were set for
    return { light, key: null as string | null, level: 0, reach: null as string | null };
  });
  // The pool's lights don't shine through walls: each lights only the
  // cells it can see (see lightGrid.ts, LightGridUniforms.reach) - worked
  // out once per light, place and set of open doors
  lightGrid.reach.value.dispose();
  lightGrid.reach.value = createLightReach(map.width, map.height);
  lightGrid.reachOn.value = 1;
  const shownLevels = new Float32Array(map.width * map.height).fill(255);
  easeReveal(shownLevels, getReveal(), Infinity, lightGrid.reach.value.image.data as Uint8Array, REACH_BYTES, 1);
  const reachCache = new Map<string, string[]>();
  const reachOf = (id: string, l: { x: number; z: number; range: number }, doors: ReadonlySet<string>) => {
    let cells = reachCache.get(id);
    if (!cells) {
      // (flashes come and go, each a source of its own: let it not grow)
      if (reachCache.size > 256) reachCache.clear();
      cells = [...visibleCells(getLiveMap(), l.x, l.z, Math.ceil(l.range), (k) => doors.has(k))];
      reachCache.set(id, cells);
    }
    return cells;
  };
  // the slots' bits redone whenever a slot's light (or its reach) changes
  let doorsKeyOf: ReadonlySet<string> | null = null;
  let doorsKey = "";
  const ids: (string | null)[] = [];
  function updateLightReach(sources: Map<string, { x: number; z: number; range: number; moving?: boolean }>) {
    // dev: __voidcrewNoReach = true in the console lets them through walls again, to compare
    lightGrid.reachOn.value = import.meta.env.DEV && (window as { __voidcrewNoReach?: boolean }).__voidcrewNoReach ? 0 : 1;
    const doors = openDoorsRef.current;
    // (the open doors' set is replaced, never changed in place - see useGameState: keyed once per set)
    if (doors !== doorsKeyOf) {
      doorsKeyOf = doors;
      doorsKey = [...doors].sort().join(";");
    }
    let changed = false;
    for (let k = 0; k < lightPool.length; k++) {
      const slot = lightPool[k];
      const l = slot.key ? sources.get(slot.key) : undefined;
      // (a light carried about: its reach worked out again only as it crosses a quarter of a cell, not every step)
      const step = l?.moving ? 25 : 1;
      const id = l ? `${slot.key}|${Math.round(l.x * 100 / step) * step},${Math.round(l.z * 100 / step) * step},${l.range}|${doorsKey}` : null;
      if (id !== slot.reach) changed = true;
      ids[k] = id;
    }
    if (!changed) return;
    const tex = lightGrid.reach.value;
    const bits = tex.image.data as Uint8Array;
    for (let i = 0; i < bits.length; i += REACH_BYTES) bits[i] = 0;
    lightPool.forEach((slot, k) => {
      slot.reach = ids[k];
      const l = slot.key ? sources.get(slot.key) : undefined;
      if (!l || !ids[k]) return;
      for (const key of reachOf(ids[k]!, l, doors)) {
        const [x, y] = key.split(",").map(Number);
        if (x >= 0 && y >= 0 && x < map.width && y < map.height) bits[(y * map.width + x) * REACH_BYTES] |= 1 << k;
      }
    });
    tex.needsUpdate = true;
  }

  // (a cell's four neighbours' keys, worked out once - this runs for every light every frame)
  const neighbourKeys = new Map<string, readonly string[]>();
  const litNear = (key: string, cells: ReadonlySet<string>) => {
    if (cells.has(key)) return true;
    let around = neighbourKeys.get(key);
    if (!around) {
      const [x, y] = key.split(",").map(Number);
      around = [cellKey(x + 1, y), cellKey(x - 1, y), cellKey(x, y + 1), cellKey(x, y - 1)];
      neighbourKeys.set(key, around);
    }
    for (const k of around) if (cells.has(k)) return true;
    return false;
  };

  // What the pool of real lights serves: in baked mode (see lightGrid.ts)
  // only the flashes - a shot, a spark; else the map's lights too. Each by
  // a key that stays the same while it does (a light edited elsewhere keeps
  // its slot).
  interface PoolSource {
    key: string;
    x: number;
    y: number;
    z: number;
    color: number;
    intensity: number;
    range: number;
    // the cell it lights (a map light counts only near the cells in sight)
    cell?: string;
    flash?: boolean;
    // an NPC's light (see actorEffects.ts): it moves, and it gets a slot only after every other light in reach
    moving?: boolean;
  }
  const effectLevels = new Map<number, number>();
  // (reused every frame: the list, its entries, and the map lights' keys)
  const list: PoolSource[] = [];
  const sourcePool: PoolSource[] = [];
  let mapLightKeysOf: unknown = null;
  let mapLightKeys: string[] = [];
  function pushSource(key: string, x: number, y: number, z: number, color: number, intensity: number, range: number, cell?: string, flash?: boolean) {
    const source = sourcePool[list.length] ??= { key, x, y, z, color, intensity, range };
    source.key = key; source.x = x; source.y = y; source.z = z; source.color = color;
    source.intensity = intensity; source.range = range; source.cell = cell; source.flash = flash;
    source.moving = false;
    list.push(source);
    return source;
  }
  function poolSources(baked: boolean, now: number): PoolSource[] {
    list.length = 0;
    if (mapLightKeysOf !== lights.mapLights) {
      mapLightKeysOf = lights.mapLights;
      mapLightKeys = lights.mapLights.map((l) => `${l.kind} ${l.x} ${l.y} ${l.z}`);
    }
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i];
      const t = (now - f.start) / f.duration;
      if (t >= 1) {
        flashes.splice(i, 1);
        continue;
      }
      pushSource(f.key, f.x, f.y, f.z, f.color, f.intensity * (1 - t), f.range, undefined, true);
    }
    // a camera's light on the crew: a steady yellow while it watches, a
    // pulsing red while it raises the alarm (just below its lens)
    for (const actor of actorsRef.current) {
      const type = ACTOR_TYPES[actor.type];
      const entry = getActorMeshes().get(actor.id);
      if (!type.watcher || actor.diedAt !== null || actor.dormant || !entry?.mesh.visible) continue;
      if (!actor.hostile && !actor.watching) continue;
      const alarm = actor.hostile;
      const p = entry.mesh.position;
      pushSource(`camera ${actor.id}`, p.x, p.y - 0.08, p.z, alarm ? CAMERA_ALARM_LIGHT : CAMERA_WATCH_LIGHT,
        alarm ? 1.6 + 1.3 * Math.sin(now / 160) : 1.5, alarm ? 3 : 2.2, cellKey(actor.cell.x, actor.cell.y));
    }
    // the wisps' little blue glow (a moving source: it shares the fixed pool and ranks after the map's lights)
    for (const actor of actorsRef.current) {
      const type = ACTOR_TYPES[actor.type];
      const entry = type?.wisp ? getActorMeshes().get(actor.id) : undefined;
      if (!entry?.mesh.visible || actor.diedAt !== null) continue;
      const p = entry.mesh.position;
      pushSource(`wisp ${actor.id}`, p.x, p.y, p.z, WISP_LIGHT_COLOR,
        WISP_LIGHT_INTENSITY * wispLightPulse(now, actor.id * 0.7), WISP_LIGHT_RANGE,
        cellKey(actor.cell.x, actor.cell.y)).moving = true;
    }
    // the fires' flickering glow
    let fireIndex = 0;
    smokeFire.fireEmitters.forEach((e, i) => {
      const flickerIndex = fireIndex++;
      if (e.lightIntensity === 0) return;
      pushSource(`fire ${i}`, e.x, e.y + FIRE_LIGHT_LIFT * wallHeight, e.z, e.lightColor,
        FIRE_LIGHT_INTENSITY * e.lightIntensity * Math.sqrt(e.size * e.density) * fireFlicker(now, flickerIndex),
        FIRE_LIGHT_RANGE * e.lightReach * Math.sqrt(e.size), e.cell);
    });
    // the NPCs' own (a torch in the hand, a lantern)
    for (const l of getActorEffectLights?.() ?? []) {
      pushSource(l.key, l.x, l.y, l.z, l.color, l.intensity, l.range, l.cell).moving = true;
    }
    for (const l of EXTRA_LIGHTS.list) if (l.intensity > 0) pushSource(l.key, l.x, l.y, l.z, l.color, l.intensity, l.range);
    // the map's lights (baked: only the unsteady ones), at their level now
    effectLevels.clear();
    lights.mapLights.forEach((l, i) => {
      if (l.spot || (baked && !l.effect)) return;
      const level = l.effect ? lightLevel(l.effect, l.source * 7.13 + i, now / 1000) : 1;
      if (l.effect) effectLevels.set(i, level);
      pushSource(mapLightKeys[i], l.x, l.y * wallHeight, l.z, l.color, l.intensity * level, l.range, lights.lightCells[i]);
    });
    // their panels with them
    for (const panel of lights.effectPanels.values()) panel.mat.emissiveIntensity = panel.base * Math.min(1.3, effectLevels.get(panel.light) ?? 1);
    return list;
  }
  // a short burst of light (world position; ms), e.g. a muzzle flash
  const flashes: { id: number; key: string; x: number; y: number; z: number; color: number; intensity: number; range: number; start: number; duration: number }[] = [];
  let flashIds = 0;
  function addFlash(at: THREE.Vector3, color: number, intensity: number, range: number, duration: number) {
    const id = flashIds++;
    flashes.push({ id, key: `flash ${id}`, x: at.x, y: at.y, z: at.z, color, intensity, range, start: gameClock.now(), duration });
  }

  interface Candidate { l: PoolSource; dist: number; rank: number }
  const candidates: Candidate[] = [];
  const candidatePool: Candidate[] = [];
  const byRank = (a: Candidate, b: Candidate) => a.rank - b.rank;
  const wanted = new Map<string, Candidate>();
  const unassigned: Candidate[] = [];
  const placed = new Map<string, PoolSource>();
  const fadingSources: PoolSource[] = lightPool.map(() => ({ key: "", x: 0, y: 0, z: 0, color: 0, intensity: 0, range: 0 }));
  function updateLightPool(
    party: { x: number; z: number },
    cam: { x: number; y: number; z: number; fwdX: number; fwdZ: number },
    intensityScale: number,
    dt: number,
  ) {
    const reach = lightGrid.reach.value;
    if (easeReveal(shownLevels, getReveal(), dt, reach.image.data as Uint8Array, REACH_BYTES, 1)) reach.needsUpdate = true;
    const range = effectiveViewDistance(settingsRef.current);
    const fadeEnd = range;
    const fadeStart = range - LIGHT_FADE_SPAN;
    profBegin("sightVisibility");
    const sightCells = refreshSight(party, range);
    profEnd("sightVisibility");

    const sources = poolSources(lightGrid.scale.value > 0, gameClock.now());
    // (ranked with reused candidates, map and lists: this runs every frame)
    candidates.length = 0;
    for (const l of sources) {
      const dx = l.x - cam.x;
      const dz = l.z - cam.z;
      const dist = Math.hypot(dx, l.y - cam.y, dz);
      if (dist >= fadeEnd) continue;
      const along = dx * cam.fwdX + dz * cam.fwdZ;
      // (a light whose whole reach lies behind the eye lights nothing in
      // view: its slot goes to one ahead instead - a lit hall down the
      // corridor - with a little slack for the view tilting up or down)
      if (along < -(l.range + LIGHT_BEHIND_SLACK)) continue;
      if (l.cell && !litNear(l.cell, sightCells)) continue;
      const ahead = along / (Math.hypot(dx, dz) || 1);
      // a flash first, whatever the rest
      let rank = l.flash ? -1 : dist + LIGHT_BEHIND_PENALTY * Math.max(0, -ahead) * dist;
      if (!l.flash && lightPool.some((slot) => slot.key === l.key)) rank *= LIGHT_KEEP_BIAS;
      // (an NPC's light after all the others: with the pool full, the map's own lights win)
      if (l.moving) rank += ACTOR_EFFECT_LIGHT_RANK;
      const c = candidatePool[candidates.length] ??= { l, dist, rank };
      c.l = l; c.dist = dist; c.rank = rank;
      candidates.push(c);
    }
    candidates.sort(byRank);
    if (candidates.length > poolSize) candidates.length = poolSize;
    const ranked = candidates;
    wanted.clear();
    for (const c of ranked) wanted.set(c.l.key, c);

    // slots keep their source while it's wanted; freed slots fade out
    // before taking a new one (a flash takes one at once)
    unassigned.length = 0;
    for (const c of ranked) if (!lightPool.some((slot) => slot.key === c.l.key)) unassigned.push(c);
    for (const slot of lightPool) {
      const keep = wanted.get(slot.key ?? "");
      if (!keep && unassigned.length && (slot.level <= 0 || unassigned[0].l.flash)) {
        slot.key = unassigned.shift()!.l.key;
        if (wanted.get(slot.key)?.l.flash) slot.level = 1;
      }
      const target = wanted.get(slot.key ?? "");
      slot.level = Math.min(1, Math.max(0, slot.level + (target ? 1 : -1) * LIGHT_SLOT_FADE * dt));
      if (!target) {
        if (slot.level <= 0) slot.key = null;
        slot.light.intensity = slot.level > 0 ? slot.light.intensity * 0.9 : 0;
        continue;
      }
      const l = target.l;
      slot.light.color.setHex(l.color);
      slot.light.position.set(l.x, l.y, l.z);
      slot.light.distance = l.range;
      const scale = l.flash ? 1 : intensityScale;
      slot.light.intensity = l.intensity * scale * slot.level * (1 - smoothstep(fadeStart, fadeEnd, target.dist));
    }
    // (a slot fading out keeps the reach of the light it last had)
    placed.clear();
    for (const l of sources) placed.set(l.key, l);
    for (const slot of lightPool) {
      if (slot.key && !placed.has(slot.key)) {
        const p = slot.light.position;
        const fading = fadingSources[lightPool.indexOf(slot)];
        fading.key = slot.key; fading.x = p.x; fading.y = p.y; fading.z = p.z; fading.range = slot.light.distance;
        placed.set(slot.key, fading);
      }
    }
    profBegin("lightGrid");
    updateLightReach(placed);
    profEnd("lightGrid");
  }

  return { addFlash, updateLightPool };
}
