import * as THREE from "three";
import { buildCornerJoins, edgeModes, mergeCornerJoins, type JoinPanel } from "../render/cornerJoins";
import { createReliefWallGeometry, type HeightGrid, type ReliefOptions, type ReliefResult } from "../render/reliefMesh";
import type { TextureTuning } from "../render/textureTuning";
import { planWallSeams } from "../render/viewport/wallSeamPlan";
import { LOD_FACTOR } from "../render/viewport/walls";
import { partnerPreviewLayout } from "./partnerPreviewLayout";

interface PreviewTexture {
  id: string;
  grid?: HeightGrid;
  tuning?: TextureTuning;
  options: ReliefOptions;
  material: THREE.MeshStandardMaterial;
}

export async function buildPartnerPreviewWalls(
  size: 3 | 5,
  textures: { edited: PreviewTexture; partner: PreviewTexture },
  roomMat: THREE.Material,
  joined: boolean,
  disposed: () => boolean,
  keep: <T extends { dispose(): void }>(resource: T) => T,
) {
  const walls = partnerPreviewLayout(size);
  const modes = edgeModes(walls);
  const flatGrid = { width: 2, height: 2, data: new Float32Array(4) };
  const build = (
    { grid, options }: PreviewTexture,
    extra: Partial<ReliefOptions> = {},
  ) => {
    const result = createReliefWallGeometry(grid ?? flatGrid, {
      ...options, depth: grid ? options.depth : 0, flushEdges: !joined,
      joinEdges: joined ? LOD_FACTOR : undefined, ...extra,
    });
    keep(result.geometry);
    keep(result.aoMap);
    return result;
  };
  const profiles = new Map<string, ReliefResult>();
  const panels = walls.flatMap((slot, index) => {
    if (slot.role === "room") return [];
    const kit = textures[slot.role];
    return [{ slot: { ...slot, key: `preview:${index}` }, kit, modes: modes[index] }];
  });
  for (const kit of Object.values(textures)) {
    const profile = build(kit);
    profiles.set(kit.id, profile);
    kit.material.aoMap = profile.aoMap;
    kit.material.needsUpdate = true;
  }
  const seams = joined ? await planWallSeams(
    panels, 1, undefined, async ({ kit }) => profiles.get(kit.id)!,
    () => ({ top: true, bottom: true }),
    id => id === textures.edited.id ? textures.edited.tuning : textures.partner.tuning,
  ) : undefined;
  if (disposed()) return;

  const group = new THREE.Group();
  const flat = keep(new THREE.PlaneGeometry(1, 1));
  const backing = keep(new THREE.MeshBasicMaterial({ color: 0x121212 }));
  const inset = Math.max(...Object.values(textures).map(({ options }) => options.depth)) + 0.02;
  const joinPanels: JoinPanel[] = [];
  for (const [index, wall] of walls.entries()) {
    if (wall.role === "room") {
      const face = new THREE.Mesh(flat, roomMat);
      face.rotation.y = wall.rotY;
      face.position.set(wall.x, wall.y, wall.z);
      group.add(face);
    }
    const kit = wall.role === "room" ? undefined : textures[wall.role];
    if (!kit || !kit.grid?.solid) {
      const [left, right] = modes[index];
      const cover = new THREE.Mesh(flat, backing);
      const shift = (left - right) * inset / 2;
      cover.scale.set(1 - (left + right) * inset, 1 + 2 * inset, 1);
      cover.rotation.y = wall.rotY;
      cover.position.set(
        wall.x + shift * Math.cos(wall.rotY) - inset * Math.sin(wall.rotY), wall.y,
        wall.z - shift * Math.sin(wall.rotY) - inset * Math.cos(wall.rotY),
      );
      group.add(cover);
    }
  }
  for (const { slot, kit, modes } of panels) {
    const { geometry, edge, seamEdges } = build(kit, { edgeModes: modes, seam: seams?.get(slot) });
    const face = new THREE.Mesh(geometry, kit.material);
    face.rotation.y = slot.rotY;
    face.position.set(slot.x, slot.y, slot.z);
    group.add(face);
    if (edge) joinPanels.push({ ...slot, material: kit.material, edge, seamEdges, modes });
  }
  for (const strip of mergeCornerJoins(buildCornerJoins(joinPanels))) {
    keep(strip.mesh.geometry);
    strip.show(() => true);
    group.add(strip.mesh);
  }
  return group;
}
