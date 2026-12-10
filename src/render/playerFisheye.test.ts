import assert from "node:assert/strict";
import { loadFisheye, playerFisheyeStrength, saveFisheye } from "./playerFisheye";

const storage = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  },
});

assert.equal(loadFisheye(), 0);
storage.set("voidcrew.fisheye", "3");
assert.equal(loadFisheye(), 0.375);
assert.equal(playerFisheyeStrength(loadFisheye()), 3);
storage.set("voidcrew.fisheye", "garbage");
assert.equal(loadFisheye(), 0);
storage.set("voidcrew.fisheye", "9");
assert.equal(loadFisheye(), 1);
saveFisheye(0.25);
assert.equal(loadFisheye(), 0.25);
assert.equal(playerFisheyeStrength(1), 8);
