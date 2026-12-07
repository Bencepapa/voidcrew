// English strings for Void Fantasy's attacks without aiming (game/frontAttack.ts, game/frontStrike.ts).
export const combatEn = {
  "combat.backRow": "{who} can't reach past the front row.",
  "combat.swingBlocked": "{who} swings - it hits the {what}.",
  "combat.fireBlocked": "{who} fires - it hits the {what}.",
  "combat.swingAir": "{who} swings at the air.",
  "combat.fireNothing": "{who} fires - it hits nothing.",
  "combat.wall": "wall",
  "combat.obstacle": "obstacle",
  "combat.miss": "{who} misses the {target} ({odds}%).",
  "combat.hit": "{who} hits the {target} for {damage} ({odds}%).",
  "combat.hitKilled": "{who} hits the {target} for {damage} ({odds}%) - it's destroyed!",
  "combat.hitEffect": "{who} hits the {target} for {damage} ({odds}%) - {effect}.",
  "combat.playingDead": "The {target} drops - dead?",
  "combat.stunned": "stunned",
  "combat.disarmed": "disarmed",
  "combat.slowed": "slowed",
} as const satisfies Record<string, string>;
