// Magyar szövegek: a Void Fantasy célzás nélküli támadásai (game/frontAttack.ts, game/frontStrike.ts).
export const combatHu = {
  "combat.backRow": "{who} a hátsó sorból nem ér el az első sor mögül.",
  "combat.swingBlocked": "{who} lecsap, de {what}.",
  "combat.fireBlocked": "{who} lő, de a lövés {what}.",
  "combat.swingAir": "{who} a levegőbe csap.",
  "combat.fireNothing": "{who} lő - nem talál el semmit.",
  "combat.wall": "falba ütközik",
  "combat.obstacle": "akadályba ütközik",
  "combat.miss": "{who} elvéti: {target} ({odds}%).",
  "combat.hit": "{who} eltalálja: {target}, {damage} sebzés ({odds}%).",
  "combat.hitKilled": "{who} eltalálja: {target}, {damage} sebzés ({odds}%) - elpusztult!",
  "combat.hitEffect": "{who} eltalálja: {target}, {damage} sebzés ({odds}%) - {effect}.",
  "combat.playingDead": "{target} összeesik - meghalt?",
  "combat.stunned": "elkábult",
  "combat.disarmed": "kiesett a fegyvere",
  "combat.slowed": "lelassult",
} as const satisfies Record<string, string>;
