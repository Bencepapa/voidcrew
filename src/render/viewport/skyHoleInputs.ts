// Which wall panels and ceiling tiles of a map have a texture with the sky behind its holes, and those holes (see
// skyHoles.ts). The textures' alpha is read from their pictures, which load late: `loaded` is called when one is in.
import { cellAt, floorHeight, wallFaceSpans, windowPanels } from "../../game/mapGeometry";
import { DIR_VECTOR } from "../../game/movement";
import type { Direction, GameMap } from "../../game/types";
import { SKY_MASK, type SkyHoles } from "../skyHoles";
import { isTextureSetId, TEXTURE_SETS, type TextureSetId } from "../textureSets";
import { textureTuning } from "../textureTuning";
import type { ViewportSettings } from "./settings";
import { panelLevel, variantHeight, variantRows, wallPanels, wallVariantRoll } from "./walls";
import { WINDOW_SET } from "./constants";

const SIDES = ["E", "W", "S", "N"] as const;
// by picture URL: its mask, or null while it loads (or if it can't be read)
const masks = new Map<string, Uint8Array | null>();
const waiting = new Map<string, Set<() => void>>();

function maskOf(setId: string, loaded: () => void): Uint8Array | null {
  if (!textureTuning(setId)?.skyBehind || !isTextureSetId(setId)) return null;
  const url = TEXTURE_SETS[setId].diffuse;
  const known = masks.get(url);
  if (known) return known;
  waiting.set(url, (waiting.get(url) ?? new Set()).add(loaded));
  if (known === undefined) {
    masks.set(url, null);
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = SKY_MASK;
      const context = canvas.getContext("2d", { willReadFrequently: true })!;
      context.drawImage(image, 0, 0, SKY_MASK, SKY_MASK);
      const rgba = context.getImageData(0, 0, SKY_MASK, SKY_MASK).data;
      masks.set(url, Uint8Array.from({ length: SKY_MASK * SKY_MASK }, (_, i) => (rgba[i * 4 + 3] >= 128 ? 1 : 0)));
      for (const done of waiting.get(url) ?? []) done();
      waiting.delete(url);
    };
    image.onerror = () => console.warn(`Sky holes: "${setId}" could not be read`);
    image.src = url;
  }
  return null;
}

export function skyHolesOf(map: GameMap, settings: ViewportSettings, loaded: () => void): SkyHoles | undefined {
  const holes: SkyHoles = { masks: [], faces: [], ceilings: [] };
  const used = new Map<Uint8Array, number>();
  const index = (mask: Uint8Array) => {
    let i = used.get(mask);
    if (i === undefined) used.set(mask, (i = holes.masks.push(mask) - 1));
    return i;
  };
  const own = (id: unknown) => (typeof id === "string" && isTextureSetId(id) ? id : undefined);
  // (the same choices the scene makes: see structuralSurfaces.ts)
  const deckWall = own(map.textures?.wall);
  const primary: string = deckWall ?? settings.textureSet;
  const accent: string = own(map.textures?.accent) ?? (deckWall ? "none" : settings.accentTextureSet);
  const hasAccent = accent !== "none" && accent !== primary && settings.accentRatio > 0;
  const windowSet: string = own(map.textures?.window) ?? WINDOW_SET;
  const windows = new Map(windowPanels(map).map((p) => {
    const part = p.width === 1 ? "" : p.index === 0 ? "_left" : p.index === p.width - 1 ? "_right" : "_mid";
    return [`${p.cell.x},${p.cell.y},${p.wall}`, `${windowSet}${part}` as TextureSetId];
  }));
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (cellAt(map, x, y) === "wall") continue;
      const cell = y * map.width + x;
      const ceilingSet = settings.ceilingTextureSet === "none" ? undefined
        : own(map.ceilingTextureAt?.(x, y)) ?? own(map.textures?.ceiling) ?? settings.ceilingTextureSet;
      const above = ceilingSet && maskOf(ceilingSet, loaded);
      if (above) holes.ceilings.push([cell, index(above)]);
      SIDES.forEach((side: Direction & (typeof SIDES)[number], s) => {
        const spans = wallFaceSpans(map, { x, y }, side);
        if (!spans.length) return;
        const v = DIR_VECTOR[side];
        const base: string = own(map.faceTextureAt?.(x, y, side)) ?? own(map.wallTextureAt?.(x, y))
          ?? (hasAccent && wallVariantRoll(x + v.x * 0.5, y + v.y * 0.5) < settings.accentRatio ? accent : primary);
        for (const span of spans) {
          if (span.part === "riser") continue;
          for (const panel of wallPanels(span.bottom, span.top, span.part === "header" ? "top" : "bottom")) {
            const isWindow = panel.bottom === floorHeight(map, x, y) && panel.variant === "full" ? windows.get(`${x},${y},${side}`) : undefined;
            const set = isWindow ?? own(map.faceLevelTextureAt?.(x, y, side, panelLevel(panel))) ?? base;
            const mask = maskOf(set, loaded);
            if (!mask) continue;
            const [rowTop, rowBottom] = variantRows(panel.variant) ?? [0, 1];
            holes.faces.push([cell * 4 + s, panel.bottom, panel.bottom + variantHeight(panel.variant), rowTop, rowBottom, index(mask)]);
          }
        }
      });
    }
  }
  return holes.faces.length || holes.ceilings.length ? holes : undefined;
}
