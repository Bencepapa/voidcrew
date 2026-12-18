import { FANTASY_ARMOR_ART } from "./fantasyArmor";
// Items drawn from the ui-concept's generated art (public/fantasy-ui/<name>.webp) instead of a pickup image:
// the start kit's grimoire and food. (The potions have their own pickup images.)
export const ITEM_ART: Record<string, string> = {
  ...FANTASY_ARMOR_ART,
  ...Object.fromEntries(["torch", "lantern", "candle", "empty_bottle", "wisp_bottle", "oxygen_canister"].map(id => [id, `item-${id}`])),
  rusty_bracket: "item-rusty_bracket",
  shovel: "item-shovel",
  grimoire: "item-grimoar",
  ark_ration: "item-arkgyumolcs",
  star_shield: "item-csillagpajzs",
  bone_amulet: "item-csontamulett",
  signet_ring: "item-pecsetgyuru",
  salamander_tail: "item-salamandertail",
};
