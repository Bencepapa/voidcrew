import { SUIT_OXYGEN } from "./crewOxygen";
import type { Crewmate } from "./types";
import type { WorldId } from "./worlds";

const suit = { o2: SUIT_OXYGEN, maxO2: SUIT_OXYGEN };

// Void Crew's crew (the ship's marines and robots)
export const initialCrew: Crewmate[] = [
  { ...suit, id: "reese", name: "REESE", role: "MARINE", hp: 42, maxHp: 42, en: 28, maxEn: 30 },
  { ...suit, id: "lyn", name: "LYN", role: "ENGINEER", hp: 36, maxHp: 36, en: 40, maxEn: 42 },
  { ...suit, id: "orion", name: "ORION", role: "ANDROID", hp: 30, maxHp: 30, en: 50, maxEn: 50 },
  { ...suit, id: "kell", name: "KELL", role: "MEDIC", hp: 28, maxHp: 28, en: 46, maxEn: 48 },
];

// Void Fantasy's crew: the great necromancer, who has forgotten every spell but one, and the undead skeleton warrior
// he raises in the opening (the story's @name calls him Simon or Hugo). The stats are placeholders. Portraits are
// public/portraits/<id>.webp
export const fantasyCrew: Crewmate[] = [
  { id: "balzaali", name: "BALZAALI", role: "NECROMANCER", hp: 70, maxHp: 70, en: 50, maxEn: 52 },
  { id: "skeleton", name: "SKELETON", role: "WARRIOR", hp: 110, maxHp: 110, en: 30, maxEn: 32 },
];

// who is in a new party, when not the whole crew: the others join through the story
export const startingCrew: Partial<Record<WorldId, string[]>> = { fantasy: ["balzaali"] };

// the party a world starts with
export function crewOf(world: WorldId): Crewmate[] {
  return world === "fantasy" ? fantasyCrew : initialCrew;
}
