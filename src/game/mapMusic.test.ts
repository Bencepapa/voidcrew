// Run: npx tsx src/game/mapMusic.test.ts
import assert from "node:assert/strict";
import { register } from "node:module";
import type { MapFile } from "./mapFormat";
import { MAP_MUSIC_LIMITS, musicProblem, musicSwitch, readMapMusic } from "./mapMusic";
import { mapSharedRefs } from "./mapSharedRefs";

// (the game's modules read Vite's import.meta.env, which plain node lacks: an empty one is put in their place)
register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const { parseMap } = await import("./mapFormat");

const uuid = "0b8c1f6e-1111-4222-8333-444455556666";
const sharedSound = `fantasy_sound_${uuid}`;
const base = (extra: Record<string, unknown>): MapFile => ({
  name: "t", deck: 1, start: { x: 1, y: 1, facing: "E" }, layout: ["WWWWW", "W...W", "WWWWW"], ...extra,
} as unknown as MapFile);

// reading: defaults, limits, only a named sound survives
assert.equal(readMapMusic(undefined), undefined);
assert.equal(readMapMusic("music"), undefined);
assert.equal(readMapMusic({}), undefined);
assert.equal(readMapMusic({ sound: "  " }), undefined);
assert.deepEqual(readMapMusic({ sound: " birds-forest " }), { sound: "birds-forest", volume: MAP_MUSIC_LIMITS.volume.default, loop: true });
assert.deepEqual(readMapMusic({ sound: "x", volume: 2, loop: false }), { sound: "x", volume: 1, loop: false });
assert.deepEqual(readMapMusic({ sound: "x", volume: -1 }), { sound: "x", volume: 0, loop: true });
assert.deepEqual(readMapMusic({ sound: "x", volume: "loud" }), { sound: "x", volume: MAP_MUSIC_LIMITS.volume.default, loop: true });

// a map change: the same track keeps playing, a different one crossfades, none fades out
assert.equal(musicSwitch(null, null), "keep");
assert.equal(musicSwitch(undefined, undefined), "keep");
assert.equal(musicSwitch("a", "a"), "keep");
assert.equal(musicSwitch(null, "a"), "crossfade");
assert.equal(musicSwitch("a", "b"), "crossfade");
assert.equal(musicSwitch("a", null), "stop");
assert.equal(musicSwitch("a", undefined), "stop");

// a sound neither registry knows is a warning, not a crash
assert.deepEqual(musicProblem({ sound: "missing" }, (id) => id === "known"), { code: "musicSoundUnknown", id: "missing" });
assert.equal(musicProblem({ sound: "known" }, (id) => id === "known"), undefined);
assert.equal(musicProblem(undefined, () => false), undefined);

// the map file keeps the music as written (loop off and a limited volume), and an old map has none
const music = { sound: "birds-forest", volume: 0.35, loop: false };
const file = base({ music });
const parsed = parseMap("music", file);
assert.deepEqual(parsed.music, music);
assert.deepEqual(parseMap("music", JSON.parse(JSON.stringify(file)) as MapFile).music, music, "survives the JSON round trip");
assert.equal(parseMap("old", base({})).music, undefined);
assert.equal(parseMap("defaults", base({ music: { sound: sharedSound } })).music?.loop, true);
assert.equal(parseMap("bad", base({ music: { volume: 1 } })).music, undefined);
// the music is heard, not built: no scene rebuild on a change
assert.equal(parseMap("k", base({})).structureKey, parseMap("k", base({ music })).structureKey);

// shared reference collection: the map's music (and its sound emitters) name shared sounds to load
const referenced = parseMap("refs", base({
  music: { sound: sharedSound, volume: 0.5, loop: true },
  sounds: [{ x: 1, y: 1, kind: "sample", sample: sharedSound, volume: 0.5, range: 3 }],
}));
const refs = mapSharedRefs(referenced, { propTextures: () => [], doorTextures: () => [] });
assert.deepEqual([...refs.sounds], [sharedSound]);
const builtin = parseMap("builtin", base({ music: { sound: "birds-forest" } }));
assert.equal(mapSharedRefs(builtin, { propTextures: () => [], doorTextures: () => [] }).sounds.size, 0, "a built-in sample is not a shared reference");

console.log("mapMusic: ok");
