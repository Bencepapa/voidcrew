// What the credits page lists (names as they are to be shown; the headings are in i18n/<lang>/menu.ts).
export interface CreditSection {
  heading: "menu.credits.game" | "menu.credits.tools";
  names: readonly string[];
}

export const CREDITS: readonly CreditSection[] = [
  { heading: "menu.credits.game", names: ["Puli Games"] },
  { heading: "menu.credits.tools", names: ["three.js", "three-mesh-bvh", "React", "Tailwind CSS", "Lucide", "howler.js", "Cinzel, Outfit (SIL Open Font License)"] },
];
