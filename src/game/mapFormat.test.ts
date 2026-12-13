import assert from "node:assert/strict";
import { register } from "node:module";
import type { MapFile } from "./mapFormat";
import { mapGlowStrength } from "./renderLook";
import { formatMapJson, scanLayout } from "../editor/mapJson";
import { mapSharedRefs } from "./mapSharedRefs";

// The map registries use Vite's import.meta extensions.
register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const { parseMap } = await import("./mapFormat");

const base: MapFile = { name: "Test", deck: 1, start: { x: 1, y: 1, facing: "E" }, layout: ["WWWWW", "W...W", "WWWWW"] };
const old = parseMap("test", base);
assert.equal(old.render, undefined);
assert.equal(old.audio, undefined);
assert.equal(old.horizonBand, undefined);
const switchSprite = { mode: "sprite", off: "scifi_portrait_00000000-0000-0000-0000-000000000001",
  on: "scifi_decal_00000000-0000-0000-0000-000000000002" } as const;
const switchMap = parseMap("test", JSON.parse(JSON.stringify({
  ...base, props: [{ prop: "button1", x: 1, y: 1, at: "N", operable: { switchSprite } }],
} satisfies MapFile)));
assert.deepEqual(switchMap.props?.[0]?.operable?.switchSprite, switchSprite);
assert.deepEqual([...mapSharedRefs(switchMap, { propTextures: () => [], doorTextures: () => [] }).images],
  [switchSprite.off, switchSprite.on]);

const horizonImage = "fantasy_portrait_0b8c1f6e-1111-4222-8333-444455556666";
for (const mode of ["panorama", "tiled"] as const) {
  const horizonBand = { image: horizonImage, mode, height: 30, offset: -4, rotation: 90, repeats: 6 };
  const file = { ...base, horizonBand };
  const json = formatMapJson(file, scanLayout(JSON.stringify(base, null, 2)));
  const reloaded = parseMap("test", JSON.parse(json));
  assert.deepEqual(reloaded.horizonBand, horizonBand);
  assert.equal(reloaded.structureKey, old.structureKey);
  assert.deepEqual([...mapSharedRefs(reloaded, { propTextures: () => [], doorTextures: () => [] }).images], [horizonImage]);
}

const render: MapFile["render"] = {
  bloom: false, glowStrength: 0.8, fov: 60, fisheye: 2, moveDurationMs: 0, eyeHeight: 0.4, cameraPullback: 0,
  probeReflections: true, probeReflectionStrength: 0.4, probeReflectionDensity: 2,
  roomCaptureHeight: "lowSky",
  smokeStyle: "noise", smokeWalls: false, smokeProps: false, smokeActors: false,
};
const file: MapFile = { ...base, render, audio: { rear: 0, reverb: 0.7, effectsVolume: 0.5, musicVolume: 0 } };
const map = parseMap("test", JSON.parse(JSON.stringify(file)));
assert.deepEqual(map.render, render);
assert.deepEqual(map.audio, file.audio);
assert.equal(map.structureKey, old.structureKey);
assert.equal(parseMap("test", { ...file, render: { ...render, roomCaptureHeight: "middle" } }).structureKey, map.structureKey);
assert.equal(mapGlowStrength(map.render ?? {}), 0);
assert.equal(mapGlowStrength(parseMap("test", { ...base, render: { glowStrength: 0.8 } }).render ?? {}), 0.8);

const parseAudio = (audio: unknown) => parseMap("test", { ...base, audio } as MapFile).audio;
assert.deepEqual(parseAudio({ rear: -0.5, reverb: 1.2, unused: 1 }), { rear: 0, reverb: 1 });
assert.deepEqual(parseAudio({ effectsVolume: 1.5, musicVolume: -0.5 }), { effectsVolume: 1, musicVolume: 0 });
assert.deepEqual(parseAudio({ reverb: 0.75, rear: "loud" }), { reverb: 0.75 });
assert.equal(parseAudio({ rear: Infinity, reverb: NaN }), undefined);
assert.equal(parseAudio([]), undefined);
assert.equal(parseAudio(null), undefined);
