import * as THREE from "three";
import { readAttachmentGrip, type ActorAttachment, type AttachmentGrip } from "../../game/actorAttachments";
import { ACTOR_TYPES } from "../../game/actors";
import { actorSize } from "../../game/actorSize";
import { actorTypeOffsets } from "../actorOffsets";
import { sharedImage } from "../sharedImages";
import { actorAttachmentPlacement, type ActorFrame } from "./actorAttachmentPlacement";
import { createAttachmentMaterials, type AttachmentArt, type AttachmentMaterialDeps } from "./attachmentMaterials";

interface Child {
  att: ActorAttachment;
  mesh?: THREE.Mesh;
  art?: AttachmentArt;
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
}

// An item's own grip, if its pickup picture's metadata carries one.
function itemGrip(att: ActorAttachment): AttachmentGrip | undefined {
  const item = att.item ?? att.pickup;
  if (att.sprite || !item) return;
  const pickup = sharedImage(item)?.pickup as { grip?: unknown } | undefined;
  return pickup?.grip === undefined ? undefined : readAttachmentGrip(pickup.grip);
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
        itemGrip: itemGrip(child.att),
      });
      child.placed = p.visible;
      if (p.visible) {
        mesh.position.set(p.x, p.y, p.z);
        mesh.rotation.set(0, 0, p.rotation);
        mesh.scale.set(p.scaleX, p.scaleY, 1);
      }
    }
    mesh.visible = child.placed && !set.hidden;
  }

  function placeAll(set: AttachmentSet) {
    for (const child of set.children) place(set, child);
  }

  function build(parent: THREE.Mesh, typeName: string, h: number, present: ReadonlySet<string> | null | undefined) {
    const source = ACTOR_TYPES[typeName]?.attachments ?? [];
    const set: AttachmentSet = { typeName, source, children: [], present, h, hidden: false };
    sets.set(parent, set);
    for (const att of source) {
      if (present !== null && !present?.has(att.id)) continue;
      const child: Child = { att, placed: false };
      set.children.push(child);
      void artOf(att).then(art => {
        if (!art || disposed || sets.get(parent) !== set) return;
        const mesh = new THREE.Mesh(unitQuad, art.material);
        mesh.name = "actorAttachment";
        mesh.userData.actorAttachmentId = att.id;
        // (not a target, not cover: shots and the aim pass through)
        mesh.raycast = () => {};
        child.mesh = mesh;
        child.art = art;
        parent.add(mesh);
        place(set, child);
      });
    }
    return set;
  }

  function detach(parent: THREE.Mesh) {
    const set = sets.get(parent);
    if (!set) return;
    for (const child of set.children) if (child.mesh) parent.remove(child.mesh);
    sets.delete(parent);
  }

  // Called each frame for each actor; `frameChanged` when its sheet frame
  // (or size) changed. `hidden`: faded out or a ghost - the child would
  // stay opaque over a see-through body.
  function update(parent: THREE.Mesh, actorId: number, typeName: string, h: number, frame: ActorFrame,
    frameChanged: boolean, hidden: boolean) {
    let set = sets.get(parent);
    const source = ACTOR_TYPES[typeName]?.attachments ?? [];
    const presence = deps.getPresence?.() ?? null;
    const present = presence ? presence.get(actorId) : null;
    if (set && (set.typeName !== typeName || set.source !== source || set.present !== present)) {
      detach(parent);
      set = undefined;
    }
    if (!set) {
      if (!source.length) return;
      set = build(parent, typeName, h, present);
      frameChanged = true;
    }
    if (hidden !== set.hidden) {
      set.hidden = hidden;
      for (const child of set.children) if (child.mesh) child.mesh.visible = child.placed && !hidden;
    }
    if (!frameChanged && set.h === h) return;
    set.h = h;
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
