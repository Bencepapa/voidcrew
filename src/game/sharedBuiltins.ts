import catalog from "./sharedBuiltins.json";
import type { TextureTuning } from "../render/textureTuning";
import type { PerchSpec } from "./perches";
import type { BundledImageEntry } from "./bundledImages";
import type { BundleFiles } from "./bundleFiles";
import type { BuiltinSnapshot } from "./builtinTextureIndex";

interface BundledTexture {
  rev: number;
  label: string;
  kinds: ("wall" | "floor" | "ceiling" | "propFace")[];
  pixelArt: boolean;
  smooth?: boolean;
  // the real file names per map (see bundleFiles.ts); an old catalog listed them as an array of names
  files: BundleFiles | string[];
  tuning?: TextureTuning;
  perches?: PerchSpec[];
}

export const bundledTextures = catalog.textures as Record<string, BundledTexture>;
export const bundledBuiltinTextures = (catalog as unknown as { builtinTextures?: BuiltinSnapshot }).builtinTextures
  ?? { indexRev: 0, textures: {} };

export const bundledMaps: Record<string, Record<string, number>> = catalog.maps;
/** Published props, door types and NPCs bundled by `npm run pull:shared`, by asset id (re-checked when installed). */
export interface BundledDefinition { rev: number; definition: unknown }
export const bundledDefinitions = (catalog as { definitions?: unknown }).definitions as
  Record<"prop" | "door" | "actor", Record<string, BundledDefinition>> ?? { prop: {}, door: {}, actor: {} };
export const bundledImages = (catalog.images ?? {}) as Record<string, BundledImageEntry>;
export const bundledSounds = (catalog as typeof catalog & { sounds?: Record<string, BundledDefinition> }).sounds ?? {};

export const bundledDialogueRevisions = (catalog as { dialogues?: Record<string, number> }).dialogues ?? {};
export const bundledShopRevisions = (catalog as { shops?: Record<string, number> }).shops ?? {};
export const bundledStoryRevisions = (catalog as { stories?: Partial<Record<import("./worlds").WorldId, Record<string, number>>> }).stories ?? {};

export const bundledAssetRetirements = (catalog as { retiredAssets?: string[] }).retiredAssets ?? [];
