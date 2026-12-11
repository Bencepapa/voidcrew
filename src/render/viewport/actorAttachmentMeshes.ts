import * as THREE from "three";
import type { ActorAttachment } from "../../game/actorAttachments";
import { ACTOR_TYPES } from "../../game/actors";
import { actorSize } from "../../game/actorSize";
import { actorTypeOffsets } from "../actorOffsets";
import { attachmentArtGrip } from "../attachmentArtGrip";
import { actorAttachmentPlacement, type ActorFrame } from "./actorAttachmentPlacement";
import { createAttachmentMaterials, type AttachmentArt, type AttachmentMaterialDeps } from "./attachmentMaterials";
import { createMaskCut, cutByMask, type MaskCut } from "./actorMaskCut";
import { MASK_CHANNEL } from "../../game/actorMask";

interface Child {
  att: ActorAttachment;
  mesh?: THREE.Mesh;
  art?: AttachmentArt;
  // set where the actor's mask cuts into it
  cut?: MaskCut;
  // Its placement on the current frame shows it.
  placed: boolean;
}

interface AttachmentSet {
  typeName: string;
  // The type's attachment list it was made from (remade when the Asset Manager swaps it).
  source: readonly ActorAttachment[];
  children: Child[];
  frame?: ActorFrame;
  // the presence set it was made for (null: all of them)
  present: ReadonlySet<string> | null | undefined;
  h: number;
  hidden: boolean;
  mask?: ActorMask;
}

// an actor's cover mask on its current frame
export interface ActorMask {
  mask: THREE.Texture;
  sheet: THREE.Texture;
  rect: readonly [u0: number, v0: number, u1: number, v1: number];
}

// Socket attachments (a sword in the hand, a hat on the head): small child
// quads on an actor's quad, so they take its yaw, slot, hover, perch, hop,
// ceiling and frame-alignment shifts for free. Placed again only when the
// sheet frame (or the actor's size) changes; hidden on dying and wreck rows
// unless a frame override says otherwise. Not aimed at, not hit, no shadow.
export function createActorAttachmentMeshes(deps: AttachmentMaterialDeps & {
  // The attachments each living actor carries (actor id -> attachment ids;
  // sets are replaced, not changed); null or unset: all of them.
  getPresence?: () => ReadonlyMap<number, ReadonlySet<string>> | null;
}) {
  const arts = createAttachmentMaterials(deps);
  // One material per picture, shared by every actor that shows it.
  const artByKey = new Map<string, Promise<AttachmentArt | undefined>>();
  const unitQuad = new THREE.PlaneGeometry(1, 1);
  const sets = new Map<THREE.Mesh, AttachmentSet>();
  let disposed = false;

  function artOf(att: ActorAttachment) {
    const key = att.sprite ? `sprite:${att.sprite}` : `item:${att.item ?? att.pickup}`;
    let pending = artByKey.get(key);
    if (!pending) {
      pending = arts.artFor(att);
      artByKey.set(key, pending);
    }
    return pending;
  }

  function place(set: AttachmentSet, child: Child) {
    const { mesh, art } = child;
    if (!mesh || !art) return;
    const type = ACTOR_TYPES[set.typeName];
    if (!set.frame || !type) {
      child.placed = false;
    } else {
      const p = actorAttachmentPlacement({
        att: child.att,
        socket: type.sockets?.find(socket => socket.id === child.att.socket),
        layout: type,
        offsets: actorTypeOffsets(type),
        frame: set.frame,
        parent: { w: set.h * type.cellAspect, h: set.h },
        art,
        actorScale: actorSize(set.typeName),
        itemGrip: attachmentArtGrip(child.att),
      });
      child.placed = p.visible;
      if (p.visible) {
        mesh.position.set(p.x, p.y, p.z);
        mesh.rotation.set(0, 0, p.rotation);
        mesh.scale.set(p.scaleX, p.scaleY, 1);
        if (child.cut && set.mask) {
          mesh.updateMatrix();
          child.cut.uCutChild.value.copy(mesh.matrix);
          child.cut.uCutSize.value.set(set.h * type.cellAspect, set.h);
          child.cut.uCutRect.value.set(...set.mask.rect);
          child.cut.uCutMask.value = set.mask.mask;
          child.cut.uCutSheet.value = set.mask.sheet;
        }
      }
    }
    mesh.visible = child.placed && !set.hidden;
  }

  function placeAll(set: AttachmentSet) {
    for (const child of set.children) place(set, child);
  }

  function build(parent: THREE.Mesh, typeName: string, h: number, present: ReadonlySet<string> | null | undefined,
    mask: ActorMask | undefined) {
    const source = ACTOR_TYPES[typeName]?.attachments ?? [];
    const set: AttachmentSet = { typeName, source, children: [], present, h, hidden: false, mask };
    sets.set(parent, set);
    for (const att of source) {
      if (present !== null && !present?.has(att.id)) continue;
      const child: Child = { att, placed: false };
      set.children.push(child);
      // (a masked one has a material of its own: its cut follows this actor's frame)
      const channel = mask && Object.hasOwn(MASK_CHANNEL, att.socket) ? MASK_CHANNEL[att.socket] : undefined;
      void (channel === undefined ? artOf(att) : arts.artFor(att)).then(art => {
        if (!art || disposed || sets.get(parent) !== set) return;
        const mesh = new THREE.Mesh(unitQuad, art.material);
        mesh.name = "actorAttachment";
        mesh.userData.actorAttachmentId = att.id;
        // (not a target, not cover: shots and the aim pass through)
        mesh.raycast = () => {};
        child.mesh = mesh;
        child.art = art;
        if (channel !== undefined) {
          child.cut = createMaskCut();
          child.cut.uCutChannel.value.set(+(channel === 0), +(channel === 1), +(channel === 2));
          cutByMask(art.material, child.cut);
        }
        parent.add(mesh);
        place(set, child);
      });
    }
    return set;
  }

  function detach(parent: THREE.Mesh) {
    const set = sets.get(parent);
    if (!set) return;
    for (const child of set.children) {
      if (child.mesh) parent.remove(child.mesh);
      if (child.cut) child.art?.material.dispose();
    }
    sets.delete(parent);
  }

  // Called each frame for each actor; `frameChanged` when its sheet frame
  // (or size) changed. `hidden`: faded out or a ghost - the child would
  // stay opaque over a see-through body.
  function update(parent: THREE.Mesh, actorId: number, typeName: string, h: number, frame: ActorFrame,
    frameChanged: boolean, hidden: boolean, mask?: ActorMask) {
    let set = sets.get(parent);
    const source = ACTOR_TYPES[typeName]?.attachments ?? [];
    const presence = deps.getPresence?.() ?? null;
    const present = presence ? presence.get(actorId) : null;
    if (set && (set.typeName !== typeName || set.source !== source || set.present !== present ||
      set.mask?.mask !== mask?.mask)) {
      detach(parent);
      set = undefined;
    }
    if (!set) {
      if (!source.length) return;
      set = build(parent, typeName, h, present, mask);
      frameChanged = true;
    }
    if (hidden !== set.hidden) {
      set.hidden = hidden;
      for (const child of set.children) if (child.mesh) child.mesh.visible = child.placed && !hidden;
    }
    if (!frameChanged && set.h === h) return;
    set.h = h;
    set.mask = mask;
    set.frame = { ...frame };
    placeAll(set);
  }

  function dispose() {
    disposed = true;
    for (const parent of [...sets.keys()]) detach(parent);
    arts.dispose();
    unitQuad.dispose();
    artByKey.clear();
  }

  return { update, detach, dispose };
}
