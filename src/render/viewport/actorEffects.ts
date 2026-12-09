import * as THREE from "three";
import { actorEffectPresenceId } from "../../game/actorAttachmentState";
import type { ActorEffect } from "../../game/actorAttachments";
import { ACTOR_TYPES, type ActorState } from "../../game/actors";
import { actorSize } from "../../game/actorSize";
import { parseColor } from "../../game/lights";
import { cellKey } from "../../game/visibility";
import { actorTypeOffsets } from "../actorOffsets";
import type { LightGridUniforms } from "../lightGrid";
import { createSmoke, type Smoke, type SmokeEmitter, type SmokeStyle } from "../smoke";
import {
  effectLight, effectLightLevel, effectLocalPoint, effectsLit, effectWorldPoint, TORCH_FIRE_SIZE, TORCH_FLAME_LIFE,
  type EffectLight, type LocalPoint,
} from "./actorEffectPlacement";
import type { ActorEntry } from "./actorRendering";

// An NPC effect's light as the light pool takes it (see lightPool.ts): low priority - the map's own lights win.
export interface ActorEffectLightSource {
  key: string;
  x: number;
  y: number;
  z: number;
  color: number;
  intensity: number;
  range: number;
  cell: string;
}

interface Fx {
  effect: ActorEffect;
  light: EffectLight | null;
  // the flame's or smoke's moving source (in one of the particle systems)
  emitter?: SmokeEmitter;
  // a small glowing dot at the socket, so a light reads even when the pool has no slot for it
  dot?: THREE.Mesh;
  // its place on the quad on the last frame that showed its socket
  local: LocalPoint | null;
  // whether the current frame shows its socket
  shown: boolean;
  seed: number;
}

interface ActorFx {
  type: string;
  source: readonly ActorEffect[];
  present: ReadonlySet<string> | null | undefined;
  mesh: THREE.Mesh;
  fx: Fx[];
  // the frame and size it was last placed for
  frameKey: string;
}

// a smoke's puffs (a pipe's): smaller and fewer than a smoke emitter's, shorter-lived
const PIPE_SMOKE_SIZE = 0.35;
const PIPE_SMOKE_DENSITY = 0.5;
const PIPE_SMOKE_LIFE = 0.6;
const PIPE_SMOKE_COLOR = 0xb4b8bc;
// the dot: its size (a share of the actor's height) and how bright
const DOT_SIZE = 0.07;
const DOT_OPACITY = 0.9;

// Effect sockets (see ActorEffect): a light, a flame or a smoke at a socket of a living NPC, following its hand as it
// walks. A light (and a flame's glow) goes to the light pool at low priority; a flame lets out fire puffs and a smoke
// smoke puffs from a moving source - the puffs stay in the world. Out (no new puffs, no light) once the NPC dies,
// plays dead, hides in a vent or is a ghost; where its socket is hidden in a frame, it stays where it last was.
export function createActorEffects(deps: {
  scene: THREE.Scene;
  lightGrid: LightGridUniforms;
  particleQuality: number;
  floorY: (x: number, z: number) => number;
  ceilingY: (x: number, z: number) => number;
  // the effects each living actor has (actor id -> presence ids, see actorEffectPresenceId); null or unset: all
  getPresence?: () => ReadonlyMap<number, ReadonlySet<string>> | null;
}) {
  const { scene, lightGrid, particleQuality, floorY, ceilingY, getPresence } = deps;
  const actors = new Map<number, ActorFx>();
  const lights: ActorEffectLightSource[] = [];
  const lightPool: ActorEffectLightSource[] = [];
  let fire: Smoke | null = null;
  let smoke: Smoke | null = null;
  let dirty = false;
  let particleFrame = 0;
  let disposed = false;

  const dotGeometry = new THREE.PlaneGeometry(1, 1);
  const dotTexture = (() => {
    const size = 32;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.3, "rgba(255,255,255,0.7)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(canvas);
  })();
  // (one per color, shared)
  const dotMaterials = new Map<number, THREE.MeshBasicMaterial>();
  const dotMaterial = (color: number) => {
    let mat = dotMaterials.get(color);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        map: dotTexture, color, transparent: true, opacity: DOT_OPACITY, depthWrite: false,
        blending: THREE.AdditiveBlending, toneMapped: false,
      });
      dotMaterials.set(color, mat);
    }
    return mat;
  };

  function release(rec: ActorFx) {
    for (const fx of rec.fx) if (fx.dot) rec.mesh.remove(fx.dot);
    if (rec.fx.some(fx => fx.emitter)) dirty = true;
  }

  function build(id: number, actor: ActorState, entry: ActorEntry, present: ReadonlySet<string> | null | undefined): ActorFx {
    const type = ACTOR_TYPES[actor.type];
    const source = type?.effects ?? [];
    const scale = actorSize(actor.type);
    const rec: ActorFx = { type: actor.type, source, present, mesh: entry.mesh, fx: [], frameKey: "" };
    source.forEach((effect, i) => {
      if (present !== null && !present?.has(actorEffectPresenceId(effect.id))) return;
      const light = effectLight(effect, scale);
      const fx: Fx = { effect, light, local: null, shown: false, seed: id * 7.31 + i * 3.17 };
      if (effect.kind !== "light") {
        const flame = effect.kind === "flame";
        const color = parseColor(effect.color);
        fx.emitter = {
          x: 0, y: 0, z: 0, ceiling: 0, floor: 0, cell: "", paused: true,
          density: flame ? Math.max(0.2, effect.intensity ?? 1) : PIPE_SMOKE_DENSITY * (effect.intensity ?? 1),
          size: (flame ? TORCH_FIRE_SIZE : PIPE_SMOKE_SIZE) * scale,
          life: flame ? TORCH_FLAME_LIFE : PIPE_SMOKE_LIFE,
          // (a flame's own color tints it; none: as fire burns)
          color: new THREE.Color(color ?? (flame ? 0xffffff : PIPE_SMOKE_COLOR)),
        };
        dirty = true;
      }
      if (light) {
        const dot = new THREE.Mesh(dotGeometry, dotMaterial(light.color));
        dot.name = "actorEffectDot";
        dot.raycast = () => {};
        dot.visible = false;
        dot.renderOrder = 6;
        entry.mesh.add(dot);
        fx.dot = dot;
      }
      rec.fx.push(fx);
    });
    return rec;
  }

  function rebuildParticles() {
    dirty = false;
    for (const old of [fire, smoke]) {
      if (!old) continue;
      scene.remove(old.mesh);
      old.dispose();
    }
    fire = smoke = null;
    const flames: SmokeEmitter[] = [];
    const smokes: SmokeEmitter[] = [];
    for (const rec of actors.values()) {
      for (const fx of rec.fx) {
        if (!fx.emitter) continue;
        (fx.effect.kind === "flame" ? flames : smokes).push(fx.emitter);
      }
    }
    if (flames.length) {
      fire = createSmoke(flames, lightGrid, undefined, { fire: true, quality: particleQuality });
      scene.add(fire.mesh);
    }
    if (smokes.length) {
      smoke = createSmoke(smokes, lightGrid, undefined, { quality: particleQuality });
      scene.add(smoke.mesh);
    }
  }

  // After the actors are placed for the frame (see updateActors): each effect's place, light and source.
  function update(current: readonly ActorState[], actorMeshes: ReadonlyMap<number, ActorEntry>, now: number) {
    if (disposed) return;
    const presence = getPresence?.() ?? null;
    for (const [id, rec] of actors) {
      const entry = actorMeshes.get(id);
      if (!entry || entry.mesh !== rec.mesh || !current.some(a => a.id === id)) {
        release(rec);
        actors.delete(id);
      }
    }
    lights.length = 0;
    for (const actor of current) {
      const entry = actorMeshes.get(actor.id);
      if (!entry) continue;
      const type = ACTOR_TYPES[actor.type];
      const source = type?.effects ?? [];
      const lit = effectsLit(actor);
      const present = presence ? presence.get(actor.id) : null;
      let rec = actors.get(actor.id);
      // (a dead one keeps what it had, put out: the presence forgets the dead)
      if (rec && (rec.type !== actor.type || rec.source !== source || (actor.diedAt === null && rec.present !== present))) {
        release(rec);
        actors.delete(actor.id);
        rec = undefined;
      }
      if (!rec) {
        if (!source.length) continue;
        rec = build(actor.id, actor, entry, present);
        actors.set(actor.id, rec);
      }
      if (!rec.fx.length) continue;

      const frame = { col: entry.col, row: entry.row, mirror: entry.mirror, onCeiling: entry.onCeiling };
      const frameKey = `${frame.col},${frame.row},${frame.mirror},${frame.onCeiling},${entry.h}`;
      const placeNow = frameKey !== rec.frameKey;
      rec.frameKey = frameKey;
      const parent = { w: entry.h * type.cellAspect, h: entry.h };
      const offsets = placeNow ? actorTypeOffsets(type) : undefined;
      // (a see-through body - fading out, a ghost - shows no dot over it)
      const solid = !entry.material.transparent;
      for (const fx of rec.fx) {
        if (placeNow) {
          const socket = type.sockets?.find(s => s.id === fx.effect.socket);
          const local = effectLocalPoint(fx.effect, socket, type, offsets, frame, parent);
          fx.shown = !!local;
          if (local) fx.local = local;
        }
        const on = lit && fx.local !== null;
        if (fx.dot) {
          fx.dot.visible = on && fx.shown && solid;
          if (fx.dot.visible) {
            fx.dot.position.set(fx.local!.x, fx.local!.y, fx.local!.z);
            const size = DOT_SIZE * entry.h * (fx.effect.kind === "flame" ? 0.6 : 1);
            fx.dot.scale.set(size, size, 1);
          }
        }
        if (fx.emitter) fx.emitter.paused = !on;
        if (!on) continue;
        const p = effectWorldPoint(entry.mesh.position, entry.mesh.rotation.y, fx.local!);
        const cx = Math.round(p.x), cz = Math.round(p.z);
        if (fx.emitter) {
          const e = fx.emitter;
          e.x = p.x; e.y = p.y; e.z = p.z;
          e.floor = floorY(cx, cz);
          e.ceiling = ceilingY(cx, cz);
          e.cell = cellKey(cx, cz);
        }
        if (fx.light) {
          const l = lightPool[lights.length] ??= { key: "", x: 0, y: 0, z: 0, color: 0, intensity: 0, range: 0, cell: "" };
          l.key = `actorFx ${actor.id} ${fx.effect.id}`;
          l.x = p.x; l.y = p.y; l.z = p.z;
          l.color = fx.light.color;
          l.intensity = effectLightLevel(fx.light, now, fx.seed);
          l.range = fx.light.range;
          l.cell = cellKey(actor.cell.x, actor.cell.y);
          lights.push(l);
        }
      }
    }
    if (dirty) rebuildParticles();
  }

  // Moves the flames and smoke on (with the smoke's own frame skipping - see smokeFire's updateParticles).
  function updateParticles(gameDt: number, camera: THREE.Camera, cells: Set<string>, ambient: number, style: SmokeStyle,
    every: number, shown = true) {
    if (fire) fire.mesh.visible = shown;
    if (smoke) smoke.mesh.visible = shown;
    if (!fire && !smoke) return;
    particleFrame++;
    const n = Math.max(1, Math.round(every));
    if (n !== 1 && particleFrame % n !== 0) return;
    const pdt = gameDt * n;
    fire?.update(pdt, camera, cells, ambient, style);
    smoke?.update(pdt, camera, cells, ambient, style);
  }

  function dispose() {
    disposed = true;
    for (const rec of actors.values()) release(rec);
    actors.clear();
    lights.length = 0;
    for (const old of [fire, smoke]) {
      if (!old) continue;
      scene.remove(old.mesh);
      old.dispose();
    }
    fire = smoke = null;
    for (const mat of dotMaterials.values()) mat.dispose();
    dotMaterials.clear();
    dotTexture.dispose();
    dotGeometry.dispose();
  }

  return { update, updateParticles, dispose, getLights: (): readonly ActorEffectLightSource[] => lights };
}
