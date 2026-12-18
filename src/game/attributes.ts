// The six attributes of the design sheet ("Táblázatok", Alap tulajdonságok) and the bonuses their values give.
// A base value is 2..18 (8..18 for the characters), up to 25 with items and effects. Shown on the character
// sheet; no game rule reads the bonuses yet (concept/sheet-deviations.md).

export const ATTRIBUTES = ["str", "agi", "int", "wis", "con", "cha"] as const;
export type Attribute = (typeof ATTRIBUTES)[number];

// each bonus: its values at 2..25, in order
type Table = Record<string, number[]>;
export const BONUSES: Record<Attribute, Table> = {
  str: {
    meleeAttack: [-5, -3, -2, -1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 3, 4, 4, 5, 5, 6],
    damage: [-3, -2, -1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5],
  },
  agi: {
    rangedAttack: [-5, -3, -2, -1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 3, 4, 4, 4, 5, 5],
    defense: [-5, -3, -2, -1, -1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 3, 4, 4, 5, 5, 5, 6, 6],
  },
  int: {
    learn: [-150, -100, -80, -50, -20, 0, 5, 20, 35, 40, 45, 50, 60, 65, 70, 80, 90, 92, 94, 96, 98, 100, 100, 100],
    spellLevel: [0, 0, 0, 0, 0, 0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6, 6, 6, 7, 7, 7, 8, 8],
    recharge: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -1, -1, -1, -2, -2, -2, -3, -3, -3, -4, -4, -5],
    trap: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5, 5, 10, 15, 20, 25, 30, 30, 35, 35, 40, 40, 45, 45],
  },
  wis: {
    save: [-5, -4, -3, -2, -1, -1, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 4, 4, 5, 5, 5, 6, 6],
    manaCost: [3, 2, 2, 1, 1, 0, 0, 0, 0, 0, 0, 0, -1, -1, -1, -2, -2, -2, -3, -3, -3, -4, -4, -5],
  },
  con: {
    hp: [-3, -2, -1, -1, -1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 4, 5, 5, 5, 6, 6, 7],
    poison: [-30, -20, -15, -10, -5, -5, 0, 0, 0, 0, 0, 0, 5, 10, 15, 20, 20, 25, 25, 30, 30, 30, 40, 40],
  },
  cha: {
    persuade: [-6, -5, -4, -3, -2, -1, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 4, 5, 5, 5, 6, 6, 6],
    discount: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 15, 20, 20, 25, 25, 30, 30, 30, 40, 40],
  },
};

// the characters' base values (chosen for the game: the sheet leaves them fixed or random)
export const CREW_ATTRIBUTES: Record<string, Record<Attribute, number>> = {
  balzaali: { str: 9, agi: 11, int: 17, wis: 15, con: 10, cha: 9 },
  skeleton: { str: 16, agi: 10, int: 8, wis: 8, con: 16, cha: 8 },
};

// a value's bonuses, the ones that are not 0
export function bonusesOf(attribute: Attribute, value: number): [string, number][] {
  const at = Math.min(25, Math.max(2, Math.round(value))) - 2;
  return Object.entries(BONUSES[attribute]).map(([key, row]): [string, number] => [key, row[at]]).filter(([, n]) => n !== 0);
}
