import type { LightGridUniforms } from "./lightGrid";
import { spriteCloud, type SpriteEmitter } from "./spriteCloud";
export type { PetalEmitter } from "./motes";
export const createPetals = (emitters: SpriteEmitter[], quality: number, light: LightGridUniforms) => spriteCloud(emitters, quality, "petals", undefined, light);
