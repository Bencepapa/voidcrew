// Items drawn from the ui-concept's generated art (public/fantasy-ui/<name>.webp) instead of a pickup image:
// the start kit's grimoire and food. (The potions have their own pickup images.)
export const ITEM_ART: Record<string, string> = {
  grimoire: "item-grimoar",
  ark_ration: "item-arkgyumolcs",
  steel_helmet: "item-vassisak",
  leather_boots: "item-borcsizma",
  chain_shirt: "item-sodronying",
  star_shield: "item-csillagpajzs",
  bone_amulet: "item-csontamulett",
  signet_ring: "item-pecsetgyuru",
  salamander_tail: "item-salamandertail",
};
// The picture of an item lying on the floor: its own `textures/item_<id>`. These have none yet and would lie
// there unseen, so they borrow one (an uploaded pickup picture still wins - see render/sharedImages.ts).
const FLOOR_STAND_IN: Record<string, string> = {
  ark_ration: "ark_fruit",
  ...Object.fromEntries(["bat_wing", "goblin_ear", "swamp_petal", "peat_fungus", "charcoal", "honeydew", "eyeball", "death_cap",
    "steel_helmet", "leather_boots", "chain_shirt", "star_shield", "bone_amulet", "signet_ring", "grimoire"].map(id => [id, "purse"])),
};
export const floorSprite = (id: string): string => `item_${Object.hasOwn(FLOOR_STAND_IN, id) ? FLOOR_STAND_IN[id] : id}`;
