import type { Force } from "../game/forces";
import { spriteCloud, type SpriteEmitter } from "./spriteCloud";
export const createFireflies = (emitters: SpriteEmitter[], quality: number, forces: readonly Force[]) => spriteCloud(emitters, quality, "fireflies", undefined, undefined, forces);
