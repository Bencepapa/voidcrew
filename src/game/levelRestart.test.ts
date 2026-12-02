import assert from "node:assert/strict";
import { clearLevelKeys, clearLevelLocks, levelScope, restoreCrew } from "./levelRestart";

const scope = levelScope(42, "deck");
const restoredKeys = [
  "42|deck|actor 1", "42|deck|spawn 1000", "42|deck|actor 1 wreck",
  "42|deck|drop 4", "42|deck|item 2", "42|deck|3",
];
const otherKeys = ["43|deck|actor 1", "42|deck-two|item 2", "42|other|drop 4"];
const keys = new Set([...restoredKeys, ...otherKeys]);
assert.deepEqual(clearLevelKeys(keys, scope), new Set(otherKeys));
assert.equal(keys.size, restoredKeys.length + otherKeys.length);

const persistentFlags = ["unlocked:deck-two:2,3", "story.quest", "read:deck:log", "reward.deck.chest"];
assert.deepEqual(clearLevelLocks(new Set([
  ...persistentFlags, "unlocked:deck:2,3", "unlocked:deck:prop 4", "unlocked:deck:terminal log",
]), "deck"), new Set(persistentFlags));

const mate = { id: "medic", name: "Medic", role: "MEDIC", hp: 0, maxHp: 28, en: 2, maxEn: 48 };
assert.deepEqual(restoreCrew([mate]), [{ ...mate, hp: 28, en: 48 }]);
assert.equal(mate.hp, 0);
