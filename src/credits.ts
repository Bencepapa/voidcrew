// What the credits page lists (names as they are to be shown; the headings are in i18n/<lang>/menu.ts).
export interface CreditSection {
  heading: "menu.credits.art" | "menu.credits.story" | "menu.credits.code" | "menu.credits.tools";
  names: readonly string[];
}

export const CREDITS: readonly CreditSection[] = [
  // (Hungarian names: the family name first)
  { heading: "menu.credits.art", names: ["Molnár Mihály Róbert"] },
  { heading: "menu.credits.story", names: ["Tuska Miklós"] },
  { heading: "menu.credits.code", names: ["Dobos Bence"] },
  { heading: "menu.credits.tools", names: ["three.js", "three-mesh-bvh", "React", "Tailwind CSS", "Lucide", "howler.js", "Cinzel, Outfit (SIL Open Font License)"] },
];
