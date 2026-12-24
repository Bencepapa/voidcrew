import * as THREE from "three";
import { DIR_VECTOR } from "../../game/movement";

import { ACTOR_TYPES, isFriendlySpec, type ActorState } from "../../game/actors";
import { storyHandles } from "../../game/story/storyRuntime";
import { PROP_TYPES } from "../../game/props";
import { hasClickables } from "../../game/operables";
import { actorInteraction, interactionAt, operableInteraction, sameInteractionCell, touchAt,
  type ClickEvent, type InteractionTarget, type WallInteractionTarget } from "../../game/interactions";
import { wallFaceSpans, type WallFacePart } from "../../game/mapGeometry";
import type { ActorSpec, Direction, GameMap, Vec2 } from "../../game/types";
import { TOPDOWN_REACH } from "./camera";
import { EDIT_REACH } from "./editor";
import type { ActorEntry } from "./actorRendering";
import { expandByPropModel } from "./propShadows";
import type { PickedTarget } from "./externalView";
import { drawnChain, raycastDrawn, seeThrough } from "./raycastObjects";
import { attachmentAction, attachmentTarget, nearestAttachmentForUse, withinUseCone, type AttachmentTarget } from "./attachmentPicking";

type RayTarget = InteractionTarget | AttachmentTarget;
const FAR_PICK = 60;

export function createInteractionRaycasts(deps: {
  group: THREE.Group;
  camera: THREE.Camera;
  topdown: { readonly on: boolean };
  latestMapRef: { readonly current: GameMap };
  lockedLayersRef: { readonly current: ReadonlySet<string> };
  editModeRef: { readonly current: boolean };
  interactionCallbacks: { readonly current: { onInteraction?: (event: ClickEvent) => boolean; interactionOpen?: boolean } };
  objectLayer: (obj: THREE.Object3D) => string | undefined;
  propObjects: ReadonlyMap<number, THREE.Object3D>;
  looseItems: ReadonlyMap<number, { obj: THREE.Object3D }>;
  decals: { center: (index: number) => THREE.Vector3 | undefined };
  getEventMarkers: () => THREE.Group;
  wallHeight: number;
  actorsRef: { readonly current: readonly ActorState[] };
  actorMeshes: ReadonlyMap<number, ActorEntry>;
  alphaAt: (typeName: string, u: number, v: number) => number;
  getAttachmentPresence: () => ReadonlySet<string> | null;
  onAttachmentTouch: (action: string) => void;
}) {
  const {
    group, camera, topdown, latestMapRef, lockedLayersRef, editModeRef, interactionCallbacks,
    objectLayer, propObjects, looseItems, decals, getEventMarkers, wallHeight, actorsRef,
    actorMeshes, alphaAt, getAttachmentPresence, onAttachmentTouch,
  } = deps;

  const interactionRay = new THREE.Raycaster();
  const centerAim = new THREE.Vector2();
  const interactionReach = 1.8;
  const interactionAlpha = new WeakMap<THREE.Texture, ImageData | null>();
  const hitUv = new THREE.Vector2();
  function visibleTexel(hit: THREE.Intersection) {
    const material = (hit.object as THREE.Mesh).material;
    const face = Array.isArray(material) ? material[hit.face?.materialIndex ?? 0] : material;
    const map = (face as THREE.MeshBasicMaterial | undefined)?.map;
    if (!map || !face || !hit.uv || face.alphaTest === 0) return true;
    if (!interactionAlpha.has(map)) {
      const image = map.image as CanvasImageSource & { width: number; height: number };
      let pixels: ImageData | null = null;
      if (image?.width && image?.height) {
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const ctx = canvas.getContext("2d");
        try {
          ctx?.drawImage(image, 0, 0);
          pixels = ctx?.getImageData(0, 0, image.width, image.height) ?? null;
        } catch {
          // Keep geometry picking for textures without readable CPU pixels.
        }
      }
      interactionAlpha.set(map, pixels);
    }
    const pixels = interactionAlpha.get(map);
    if (!pixels) return true;
    const { x, y } = map.transformUv(hitUv.copy(hit.uv));
    const column = THREE.MathUtils.clamp(Math.floor(x * pixels.width), 0, pixels.width - 1);
    const row = THREE.MathUtils.clamp(Math.floor(y * pixels.height), 0, pixels.height - 1);
    return pixels.data[(row * pixels.width + column) * 4 + 3] >= face.alphaTest * 255;
  }
  const interactable = (object: THREE.Object3D, present: ReadonlySet<string> | null): RayTarget | undefined => {
    let attachmentId: string | undefined;
    for (let o: THREE.Object3D | null = object; o && o !== group; o = o.parent) {
      const data = o.userData;
      if (typeof data.attachmentId === "string") attachmentId = data.attachmentId;
      if (typeof data.decalIndex === "number") return { kind: "decal", index: data.decalIndex };
      if (typeof data.propIndex === "number") {
        const attachment = attachmentId === undefined ? undefined : attachmentTarget(latestMapRef.current, present, data.propIndex, attachmentId);
        return attachment ?? { kind: "prop", index: data.propIndex };
      }
      if (typeof data.itemIndex === "number") return { kind: "item", index: data.itemIndex };
      if (data.actor === true && typeof data.actorId === "number") return { kind: "actor", index: data.actorId };
      if (data.doorCell) return { kind: "door", cell: data.doorCell as Vec2 };
      if (typeof data.eventSurface === "string") {
        const [x, y, side] = data.eventSurface.split(",");
        if (side === "N" || side === "E" || side === "S" || side === "W") {
          const part = data.eventPart ?? (o.parent instanceof THREE.LOD ? o.parent.userData.eventPart : undefined);
          return { kind: "wall", cell: { x: Number(x), y: Number(y) }, side, part };
        }
      }
    }
  };
  // one who is no enemy may be talked to: friendly, or keeping to itself (harmless, or neutral not yet hurt)
  const peaceful = (spec: ActorSpec) => isFriendlySpec(spec) || !!ACTOR_TYPES[spec.actor]?.passive || !!ACTOR_TYPES[spec.actor]?.neutral;
  const talks = (actor: ActorState) => actor.friendly || (!actor.hostile && !!latestMapRef.current.actors?.[actor.id] && peaceful(latestMapRef.current.actors[actor.id]));
  function actorTalk(map: GameMap, index: number) {
    const actor = map.actors?.[index];
    return actorInteraction(actor, index, !!actor && !actor.dialogue && !actor.shop && peaceful(actor) && storyHandles(actor.actor));
  }
  function rayHit(ndc: THREE.Vector2, editing: boolean, far: number, present: ReadonlySet<string> | null) {
    const m = latestMapRef.current;
    interactionRay.far = far;
    interactionRay.setFromCamera(ndc, camera);
    let solidDistance = Infinity;
    let solidTarget: RayTarget | null = null;
    for (const hit of raycastDrawn(interactionRay, group.children)) {
      if (hit.distance > solidDistance + 0.03) break;
      const layer = objectLayer(hit.object);
      if (editing && layer && lockedLayersRef.current.has(layer)) continue;
      if (layer === "light" || layer === "smoke") continue;
      let target = interactable(hit.object, present);
      if (target?.kind === "actor") {
        // (an actor: only a friendly one to talk to, only where its sprite is solid, never in the editor)
        const id = target.index;
        const actor = actorsRef.current.find(a => a.id === id);
        if (editing || !actor || actor.diedAt !== null) target = undefined;
        else if (hit.uv && alphaAt(actor.type, hit.uv.x, hit.uv.y) < 128) continue;
      } else if (target && !visibleTexel(hit)) continue;
      if (target?.kind === "decal") {
        if (editing || touchAt(m, target)) return { target, distance: hit.distance };
        continue;
      }
      if (seeThrough(hit.object) && target?.kind !== "item" && !(target && hit.object.userData.pickTransparentProp)) continue;
      if (solidDistance !== Infinity) continue;
      solidDistance = hit.distance;
      solidTarget = target ?? null;
    }
    return solidDistance < Infinity ? { target: solidTarget, distance: solidDistance } : null;
  }
  function findInteractionHit(ndc: THREE.Vector2, editing: boolean) {
    const m = latestMapRef.current;
    if (!editing && !m.wallInteractions?.length &&
        !m.doors?.some(d => d.interaction) && !m.decals?.some(d => d.interaction) &&
        !m.props?.some(p => p.interaction) && !m.items?.some(i => i.interaction) && !m.actors?.some((_, index) => actorTalk(m, index)) && !hasClickables(m)) return null;
    const hit = rayHit(ndc, editing, editing ? (topdown.on ? TOPDOWN_REACH : EDIT_REACH) : interactionReach, null);
    return hit && hit.target?.kind !== "attachment" ? { target: hit.target, distance: hit.distance } : null;
  }
  function findPointerAttachment(ndc: THREE.Vector2, far: number) {
    const present = getAttachmentPresence();
    if (!present?.size || editModeRef.current || interactionCallbacks.current.interactionOpen) return;
    const target = rayHit(ndc, false, far, present)?.target;
    if (target?.kind === "attachment") return target;
  }
  type UseCandidate = { event: ClickEvent; ndc: THREE.Vector2; distance: number; mount?: WallInteractionTarget };
  function activateInteraction(ndc: THREE.Vector2, source: "use" | "pointer", candidate?: UseCandidate) {
    const { onInteraction, interactionOpen } = interactionCallbacks.current;
    if (editModeRef.current || interactionOpen || !onInteraction) return false;
    const hit = findInteractionHit(ndc, false);
    const target = hit?.target;
    const event = target && (target.kind === "actor" ? actorTalk(latestMapRef.current, target.index) : touchAt(latestMapRef.current, target));
    if (event && (source === "pointer" || !event.clickOnly) && (!candidate || event === candidate.event)) {
      return onInteraction(event);
    }
    // A ray to the center can miss a narrow or openwork wall prop.
    // Accept its mounting face, or an unobstructed ray up to the prop.
    const mount = candidate?.mount;
    if (!candidate || !mount) return false;
    const mountedOnHit = target?.kind === "wall" && target.side === mount.side && sameInteractionCell(target.cell, mount.cell);
    const clearToProp = !hit || hit.distance > candidate.distance + 0.02;
    return (mountedOnHit || clearToProp) && onInteraction(candidate.event);
  }
  function interactionWallCenter(m: GameMap, cell: Vec2, side: Direction, part?: WallFacePart) {
    const span = wallFaceSpans(m, cell, side).find(span => span.part === part);
    if (!span) return undefined;
    const v = DIR_VECTOR[side];
    return new THREE.Vector3(cell.x + v.x * 0.5, (span.bottom + span.top) / 2 * wallHeight, cell.y + v.y * 0.5);
  }
  function useInteraction() {
    if (editModeRef.current || interactionCallbacks.current.interactionOpen) return false;
    const present = getAttachmentPresence();
    const centeredAttachment = present?.size ? rayHit(centerAim, false, interactionReach, present)?.target : null;
    if (centeredAttachment?.kind !== "attachment" && activateInteraction(centerAim, "use")) return true;
    // Check nearby targets within 55 degrees of the player's facing.
    // The world-space angle keeps Use independent of the screen's FOV.
    const m = latestMapRef.current;
    const candidates: UseCandidate[] = [];
    const forward = camera.getWorldDirection(new THREE.Vector3());
    forward.y = 0;
    forward.normalize();
    const bounds = new THREE.Box3();
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    const right = new THREE.Vector3(-forward.z, 0, forward.x);
    if (present?.size) {
      const nearest = nearestAttachmentForUse(m, present, propObjects, camera, forward, interactionReach, ndc => {
        const hit = rayHit(ndc, false, interactionReach, present)?.target;
        return hit?.kind === "attachment" ? hit : undefined;
      });
      const attachment = nearest ?? (centeredAttachment?.kind === "attachment" ? centeredAttachment : undefined);
      if (attachment) {
        onAttachmentTouch(attachmentAction(attachment));
        return true;
      }
    }
    function consider(event: ClickEvent | undefined, point: THREE.Vector3, mount?: WallInteractionTarget) {
      if (!event || event.clickOnly) return;
      const relative = point.clone().sub(camera.position);
      if (!withinUseCone(relative, forward, interactionReach)) return;
      const projected = point.clone().project(camera);
      candidates.push({ event, ndc: new THREE.Vector2(projected.x, projected.y), distance: relative.length(), mount });
    }
    m.props?.forEach((spec, index) => {
      // (a lever or button is touched the same way)
      const interaction = spec.interaction ?? operableInteraction(spec, "prop", index);
      const object = interaction && propObjects.get(index);
      if (!object || !drawnChain(object)) return;
      expandByPropModel(bounds.makeEmpty(), object);
      bounds.getCenter(center);
      const anchor = spec.at[0];
      const side = anchor === "N" || anchor === "E" || anchor === "S" || anchor === "W" ? anchor : undefined;
      const mount: WallInteractionTarget | undefined = PROP_TYPES[spec.prop].wall && side
        ? { kind: "wall", cell: spec.cell, side }
        : undefined;
      consider(interaction, center, mount);
      bounds.getSize(size);
      const quarterWidth = (Math.abs(right.x) * size.x + Math.abs(right.z) * size.z) / 4;
      consider(interaction, center.clone().addScaledVector(right, quarterWidth));
      consider(interaction, center.clone().addScaledVector(right, -quarterWidth));
      consider(interaction, new THREE.Vector3(center.x, center.y + size.y / 4, center.z));
      consider(interaction, new THREE.Vector3(center.x, center.y - size.y / 4, center.z));
    });
    m.items?.forEach(({ interaction }, index) => {
      const object = interaction && looseItems.get(index)?.obj;
      if (object && drawnChain(object)) consider(interaction, bounds.setFromObject(object).getCenter(center));
    });
    // a friendly NPC to talk to: its sprite's middle, and a little above and below it
    for (const actor of actorsRef.current) {
      const entry = actorMeshes.get(actor.id);
      const event = talks(actor) && actor.diedAt === null && entry?.mesh.visible ? actorTalk(m, actor.id) : undefined;
      if (!event || !entry) continue;
      bounds.setFromObject(entry.mesh);
      bounds.getCenter(center);
      bounds.getSize(size);
      consider(event, center);
      consider(event, new THREE.Vector3(center.x, center.y + size.y / 4, center.z));
      consider(event, new THREE.Vector3(center.x, center.y - size.y / 4, center.z));
    }
    m.decals?.forEach((spec, index) => {
      const interaction = spec.interaction ?? operableInteraction(spec, "decal", index);
      const point = interaction && decals.center(index);
      if (point) consider(interaction, point);
    });
    for (const { cell, side, part, interaction } of m.wallInteractions ?? []) {
      if (!part || interaction.clickOnly) continue;
      const point = interactionWallCenter(m, cell, side, part);
      if (point) consider(interaction, point);
    }
    candidates.sort((a, b) => Math.abs(a.ndc.x) - Math.abs(b.ndc.x) || a.distance - b.distance);
    return candidates.some(candidate => activateInteraction(candidate.ndc, "use", candidate));
  }

  // (messages are the picking view's own: it shows them its way)
  function working(event: ClickEvent | undefined, point: { x: number; z: number }): PickedTarget | null {
    if (!event || event.kind === "message") return null;
    return { point, run: () => void interactionCallbacks.current.onInteraction?.(event) };
  }
  function talkTo(id: number): PickedTarget | null {
    const actor = actorsRef.current.find(a => a.id === id);
    const mesh = actorMeshes.get(id)?.mesh;
    if (!actor || actor.diedAt !== null || !talks(actor) || !mesh) return null;
    return working(actorTalk(latestMapRef.current, id), { x: mesh.position.x, z: mesh.position.z });
  }
  function talkNear(x: number, z: number, reach = 1.2): PickedTarget | null {
    let best: PickedTarget | null = null;
    let distance = reach;
    for (const actor of actorsRef.current) {
      const target = talkTo(actor.id);
      const gap = target && Math.hypot(target.point.x - x, target.point.z - z);
      if (target && gap !== null && gap <= distance) {
        best = target;
        distance = gap;
      }
    }
    return best;
  }
  function pickTarget(ndc: THREE.Vector2): PickedTarget | null {
    const m = latestMapRef.current;
    const hit = rayHit(ndc, false, FAR_PICK, null);
    // a worked decal (a terminal, the breaker): in front of what else is met
    const acting = raycastDrawn(interactionRay, group.children)
      .find(h => h.object.userData.action && h.distance <= (hit?.distance ?? Infinity) + 0.05 && visibleTexel(h));
    if (acting) {
      const action = acting.object.userData.action as string;
      return { point: { x: acting.point.x, z: acting.point.z }, run: () => onAttachmentTouch(action) };
    }
    const target = hit?.target;
    if (!hit || !target || target.kind === "attachment" || target.kind === "item") return null;
    const at = interactionRay.ray.at(hit.distance, new THREE.Vector3());
    const point = { x: at.x, z: at.z };
    if (target.kind === "actor") return talkTo(target.index);
    if (target.kind === "door") return working(touchAt(m, target), point) ?? { point, door: target.cell };
    const worked = working(touchAt(m, target), point);
    if (worked) return worked;
    if (target.kind === "prop" && PROP_TYPES[m.props?.[target.index]?.prop ?? ""]?.container) return { point, run: () => onAttachmentTouch("use") };
    return null;
  }

  const markerRay = new THREE.Raycaster();
  function pickEventMarker(ndc: THREE.Vector2): InteractionTarget | null {
    const eventMarkers = getEventMarkers();
    if (!eventMarkers.visible || !eventMarkers.children.length) return null;
    markerRay.far = topdown.on ? TOPDOWN_REACH : EDIT_REACH;
    markerRay.setFromCamera(ndc, camera);
    const hit = markerRay.intersectObjects(eventMarkers.children, false)[0];
    if (!hit) return null;
    const target = hit.object.userData.interactionTarget as InteractionTarget;
    const surface = findInteractionHit(ndc, true);
    if (surface && surface.distance + 0.03 < hit.distance) return null;
    return interactionAt(latestMapRef.current, target) ? target : null;
  }

  return { findInteractionHit, findPointerAttachment, visibleTexel, activateInteraction, useInteraction, pickEventMarker, interactionWallCenter, pickTarget, talkNear };
}
