import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, realpath, rm } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const trialMap = "adventure-hall.json";
const { name: mapName } = JSON.parse(await readFile(join(root, "src/modes/adventure/maps/fantasy", trialMap), "utf8"));
const cache = resolve(root, ".cache");
await mkdir(cache, { recursive: true });
const out = await mkdtemp(join(cache, "check-addons-"));

async function check(enabled) {
  const outDir = join(out, enabled ? "enabled" : "disabled");
  process.env.VITE_ADDONS = enabled ? "adventure" : "";
  process.env.VITE_WORLD = "";
  const result = await build({
    root, configLoader: "runner", build: { outDir, reportCompressedSize: false }, logLevel: "error",
  });
  const chunks = [result].flat().flatMap(build => build.output).filter(file => file.type === "chunk");
  const addonModules = chunks.flatMap(chunk => Object.keys(chunk.modules))
    .map(id => id.replaceAll("\\", "/"))
    .filter(id => id.includes("/src/modes/adventure/"));
  const output = await readdir(outDir, { recursive: true });
  assert.equal(addonModules.some(id => id.endsWith("/AdventureApp.tsx")), enabled, "adventure app chunk");
  assert.equal(addonModules.some(id => id.endsWith("/AdventureReturn.tsx")), enabled, "adventure editor return chunk");
  assert.equal(addonModules.some(id => id.endsWith(`/${trialMap}?raw`)), enabled, "trial map module");
  assert.equal(chunks.some(chunk => chunk.code.includes(mapName)), enabled, "trial map data in JavaScript");
  if (!enabled) {
    assert.deepEqual(addonModules, [], "disabled add-on modules in emitted chunks");
    assert.ok(!output.some(file => /adventure/i.test(basename(file))), "disabled add-on files in build output");
  }
  console.log(`Adventure ${enabled ? "enabled: app, editor return and trial map are present" : "disabled: no add-on chunks or trial map"}.`);
}

try {
  process.env.NODE_ENV = "production";
  await check(false);
  await check(true);
} finally {
  const target = await realpath(out);
  if (dirname(target) === join(await realpath(root), ".cache") && basename(target).startsWith("check-addons-")) {
    await rm(target, { recursive: true, force: true });
  }
}
