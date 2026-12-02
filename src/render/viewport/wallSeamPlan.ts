import { DEFAULT_RELIEF_SEAM_WIDTH, readReliefSeamSettings, type ReliefSeamSettings } from "../../game/reliefSeamSettings";
import { averageEdgeProfile, wallMeetings, type WallSeamDepth, type WallEdges, type WallSeam, type WallSide } from "../reliefSeams";
import type { ReliefResult } from "../reliefMesh";
import { textureTuning } from "../textureTuning";
import { variantHeight, type WallKit, type WallSlot } from "./walls";

interface Panel {
  kit: Pick<WallKit, "id">;
  slot: WallSlot;
  modes: WallEdges<number>;
}

export async function planWallSeams<P extends Panel>(
  panels: readonly P[],
  wallHeight: number,
  override: ReliefSeamSettings | undefined,
  readRelief: (panel: P) => Promise<ReliefResult | null>,
  boundaries: (slot: WallSlot) => { top: boolean; bottom: boolean },
  tuningFor: (id: string) => ReliefSeamSettings | undefined = textureTuning,
): Promise<Map<WallSlot, WallSeam>> {
  const seams = new Map<WallSlot, WallSeam>();
  const tuning = panels.map(({ kit }) => {
    const texture = readReliefSeamSettings(tuningFor(kit.id) ?? {});
    return {
      width: override?.reliefSeamWidth ?? texture.reliefSeamWidth ?? DEFAULT_RELIEF_SEAM_WIDTH,
      depth: override?.reliefSeamDepth ?? texture.reliefSeamDepth ?? "average",
    };
  });
  const meetings = wallMeetings(panels.map(({ slot }) => ({
    ...slot, width: 1, height: variantHeight(slot.variant ?? "full") * wallHeight,
  })));
  // Where a tall edge continues onto more than one short panel, all the
  // participating edges must agree on one depth for their common line.
  const groups = new Map<number, Set<number>>();
  const nominalEdges = new Set<number>();
  for (const { a, b, mode } of meetings) {
    const from = a.panel * 2 + a.side;
    const to = b.panel * 2 + b.side;
    if (panels[a.panel].modes[a.side] !== mode || panels[b.panel].modes[b.side] !== mode) {
      nominalEdges.add(from);
      nominalEdges.add(to);
    }
    const group = groups.get(from) ?? new Set([from]);
    for (const id of groups.get(to) ?? [to]) {
      group.add(id);
      groups.set(id, group);
    }
    groups.set(from, group);
  }
  const profiles = new Map<number, Promise<ReliefResult | null>>();
  await Promise.all([...new Set(groups.values())].map(async (group) => {
    const members = [...group].map((id) => ({ index: Math.floor(id / 2), side: (id % 2) as WallSide }));
    if (new Set(members.map(({ index }) => panels[index].kit.id)).size < 2) return;
    if (members.some(({ index }) => tuning[index].width === 0)) return;
    const reliefs = await Promise.all(members.map(({ index }) => {
      let profile = profiles.get(index);
      if (!profile) {
        profile = readRelief(panels[index]).catch(() => null);
        profiles.set(index, profile);
      }
      return profile;
    }));
    if (reliefs.some((relief) => !relief?.edge || relief.hasCutouts)) return;
    // A height transition can change the corner direction along one
    // panel’s edge. In that case the nominal line fits all of its mitres.
    const flat = members.some(({ index }) => tuning[index].depth === "flat")
      || [...group].some(id => nominalEdges.has(id));
    // Sample both faces' edge profiles at the same world heights and use
    // their average as the target at each height. A flat neighbour's zero
    // profile then pulls the band halfway to the plane instead of flattening
    // it all the way.
    const target = flat ? [] : averageEdgeProfile(members.map(({ index }, i) => {
      const { slot } = panels[index];
      return reliefs[i]!.edge!.map((segment) => ({
        y0: slot.y + segment.y0,
        y1: slot.y + segment.y1,
        z0: segment.z0,
        z1: segment.z1,
      }));
    }));
    for (const { index, side } of members) {
      const { slot } = panels[index];
      const { width } = tuning[index];
      const height = variantHeight(slot.variant ?? "full") * wallHeight;
      const top = slot.y + height / 2;
      const depth: WallSeamDepth = target.length
        ? target.map((piece) => ({
          y0: top - piece.y0,
          y1: top - piece.y1,
          z0: piece.z0,
          z1: piece.z1,
        }))
        : 0;
      let seam = seams.get(slot);
      if (!seam) {
        const { top: atTop, bottom } = boundaries(slot);
        seam = { sides: [null, null], top: atTop ? width * wallHeight : undefined, bottom: bottom ? width * wallHeight : undefined };
        seams.set(slot, seam);
      }
      seam.sides[side] = { width, depth };
    }
  }));
  return seams;
}
