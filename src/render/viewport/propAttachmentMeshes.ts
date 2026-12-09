import * as THREE from "three";
import { attachmentLocal, type PropAttachment } from "../../game/propAttachments";
import type { PropType } from "../../game/props";
import { createAttachmentMaterials, type AttachmentMaterialDeps } from "./attachmentMaterials";
import { PropBillboard } from "./propBillboard";

export function createPropAttachmentMeshes(deps: AttachmentMaterialDeps) {
  const { wallHeight } = deps;
  const arts = createAttachmentMaterials(deps);
  const geometries = new Map<string, THREE.PlaneGeometry>();
  let disposed = false;

  async function buildMesh(att: PropAttachment, type: Extract<PropType, { kind: "billboard" }>, parent: PropBillboard) {
    const art = await arts.artFor(att);
    if (!art || disposed) return;

    const parentW = type.size[0], parentH = type.size[1] * wallHeight;
    const { x, y, z, w, h } = attachmentLocal(att, parentW, parentH, art);
    // Preserve a small separation even when the asset specifies a zero offset.
    const depth = Math.max(0.002, z);
    const key = JSON.stringify([x, y, depth, w, h, att.flipX === true, parentW, parentH, parent.position.y]);
    let geometry = geometries.get(key);
    if (!geometry) {
      geometry = new THREE.PlaneGeometry(w, h).translate(x, y, depth);
      if (att.flipX) {
        const uv = geometry.getAttribute("uv");
        for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
      }
      geometries.set(key, geometry);
    }

    const mesh = new PropBillboard(geometry, art.material);
    mesh.name = "propAttachment";
    mesh.userData.attachmentId = att.id;
    mesh.position.copy(parent.position);
    mesh.renderOrder = parent.renderOrder;
    mesh.configureLike(parent);
    return mesh;
  }

  async function add(template: THREE.Group, type: Extract<PropType, { kind: "billboard" }>, parent: PropBillboard) {
    if (!type.attachments?.length) return;
    const meshes = await Promise.all(type.attachments.map(att => buildMesh(att, type, parent)));
    if (!disposed) for (const mesh of meshes) if (mesh) template.add(mesh);
  }

  function dispose() {
    disposed = true;
    arts.dispose();
    for (const geometry of geometries.values()) geometry.dispose();
    geometries.clear();
  }

  return { add, dispose };
}
