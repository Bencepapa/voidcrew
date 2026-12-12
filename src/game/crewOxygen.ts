import { VACUUM_AIR } from "./airRooms";
import type { Crewmate } from "./types";

export const SUIT_OXYGEN = 100;
export const LOW_OXYGEN = 25;
const DRAIN = 4;
const REFILL = 2;
const DAMAGE = 2;

export function crewOxygen(member: Crewmate, air: number, seconds: number, immortal = false): Crewmate {
  if (!member.maxO2 || member.hp <= 0) return member;
  const before = member.o2 ?? member.maxO2;
  const vacuum = air < VACUUM_AIR;
  const o2 = vacuum ? Math.max(0, before - DRAIN * seconds)
    : air >= 0.8 ? Math.min(member.maxO2, before + REFILL * seconds) : before;
  const damage = vacuum ? Math.floor(DAMAGE * Math.max(0, seconds - before / DRAIN)) : 0;
  const hp = Math.max(immortal ? Math.min(1, member.hp) : 0, member.hp - damage);
  return before === o2 && hp === member.hp ? member : { ...member, o2, hp };
}
