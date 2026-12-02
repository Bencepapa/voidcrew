const directions = [
  { dx: 0, dz: -1, rotY: 0 },
  { dx: 1, dz: 0, rotY: -Math.PI / 2 },
  { dx: 0, dz: 1, rotY: Math.PI },
  { dx: -1, dz: 0, rotY: Math.PI / 2 },
] as const;

export type PartnerPreviewRole = "room" | "edited" | "partner";

// Remove the northeast cell to give the room an outside corner. The two
// north tiles at the west end also give it a straight join and an inside corner.
export function partnerPreviewLayout(size: 3 | 5) {
  const walls = [];
  const inset = size - 1;
  for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
    if (x === inset && z === 0) continue;
    for (const { dx, dz, rotY } of directions) {
      const nx = x + dx, nz = z + dz;
      const notch = nx === inset && nz === 0;
      if (!notch && nx >= 0 && nx < size && nz >= 0 && nz < size) continue;
      let role: PartnerPreviewRole = "room";
      if (notch) role = dx === 0 ? "edited" : "partner";
      else if (z === 0 && x === 0 && dz === -1) role = "edited";
      else if (z === 0 && ((x === 1 && dz === -1) || (x === 0 && dx === -1))) role = "partner";
      walls.push({ x: x + (1 - size + dx) / 2, z: z + (1 - size + dz) / 2, y: 0.5, width: 1, height: 1, rotY, role });
    }
  }
  return walls;
}
