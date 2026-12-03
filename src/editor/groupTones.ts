import type { CSSProperties } from "react";

// The one palette of the editor's colour-coded groups (map editor docks and Asset Manager). A tone is three muted
// shades of a hue: the header's background, the group's border and the header's lettering. index.css (.tone-*) draws them.
// (own hex values: the world themes remap Tailwind's tokens, the codes stay the same in both worlds)
const TONES = {
  gold:   ["#3d2c0c", "#8a6a22", "#fbe3a1"],
  green:  ["#18361c", "#3f7a45", "#c9f0c4"],
  blue:   ["#12324f", "#2f6a9c", "#c3e2ff"],
  red:    ["#471a16", "#98423a", "#ffd0c8"],
  teal:   ["#0e3a3c", "#2b7c7e", "#bdf0ee"],
  olive:  ["#38360f", "#7c772a", "#f0eeb0"],
  navy:   ["#172547", "#40579a", "#ccd8ff"],
  purple: ["#33194a", "#74459a", "#e8cdff"],
  indigo: ["#241f52", "#5750a8", "#d6d2ff"],
  cyan:   ["#0f3540", "#2a7488", "#c0eafa"],
} as const;

export type Tone = keyof typeof TONES;

export function toneStyle(tone: Tone): CSSProperties {
  const [bg, border, text] = TONES[tone];
  return { "--tone-bg": bg, "--tone-border": border, "--tone-text": text } as CSSProperties;
}

// the asset tree's groups (the Asset panel on the left)
export const TREE_TONES: Record<string, Tone> = {
  traverse: "blue", texture: "navy", prop: "gold", roof: "olive", fence: "green", operable: "teal",
  decal: "purple", item: "olive", robot: "red", light: "gold", smoke: "purple", sound: "indigo", events: "cyan",
};

// the Asset Manager's main categories
export const CATEGORY_TONES = {
  material: "navy", prop: "gold", item: "olive", actor: "red", door: "blue",
  still: "purple", sky: "cyan", sound: "indigo", dialogue: "teal", shop: "green",
} as const satisfies Record<string, Tone>;

// spread onto a <details>, <fieldset> or <section>: its <summary> / <legend> / .tone-head child becomes the coloured header
export const toned = (tone: Tone) => ({ "data-tone": tone, style: toneStyle(tone) });
