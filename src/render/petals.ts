import type { Force } from "../game/forces";
import type { LightGridUniforms } from "./lightGrid";
import type { SmokeWorld } from "./smoke";
import { spriteCloud, type SpriteEmitter } from "./spriteCloud";
export type { PetalEmitter } from "./motes";
export const createPetals = (emitters: SpriteEmitter[], quality: number, light: LightGridUniforms, forces: readonly Force[], world: SmokeWorld) => spriteCloud(emitters, quality, "petals", undefined, light, forces, world);
