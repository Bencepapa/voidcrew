// Run: npx tsx src/modes/adventure/adventureCamera.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { PerspectiveCamera, Vector3 } from "three";
import { formatMapJson, scanLayout } from "../../editor/mapJson";
import type { MapFile } from "../../game/mapFormat";

// Stand-ins for Vite's import.meta.env and import.meta.glob in the map loader.
register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const { parseMap } = await import("../../game/mapFormat");
const { createAdventureCamera } = await import("./adventureCamera");

const text = readFileSync(new URL("../../maps/fantasy/adventure-hall.json", import.meta.url), "utf8");
const file = JSON.parse(text) as MapFile;
const map = parseMap("adventure-hall", file);
assert.equal(file.cameras?.length, 2);
assert.equal(file.cameras.flatMap((camera) => camera.views).length, 3);
assert.deepEqual(map.cameras, file.cameras);
// The editor saves and downloads this same formatted JSON.
const edited = { ...file, showTitle: true };
const exported = JSON.parse(formatMapJson(edited, scanLayout(text))) as MapFile;
assert.equal(exported.showTitle, true);
assert.deepEqual(exported.cameras, file.cameras);
assert.deepEqual(parseMap("adventure-hall", exported).cameras, map.cameras);
assert.equal(parseMap("adventure-hall", { ...file, cameras: undefined }).structureKey, map.structureKey);

const camera = new PerspectiveCamera(65, 16 / 9);
const apply = createAdventureCamera(map);
const [hall, chamber] = file.cameras;
const [main, passage] = hall.views;
const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);
const assertView = (position: number[], lookAt: number[], fov: number) => {
  const [x, y, z] = position;
  const [tx, ty, tz] = lookAt;
  close(camera.position.distanceTo(new Vector3(x, y * 2, z)), 0);
  close(camera.getWorldDirection(new Vector3()).distanceTo(new Vector3(tx - x, (ty - y) * 2, tz - z).normalize()), 0);
  close(camera.fov, fov);
};

const ears = apply(camera, 0.1, 2, { x: 7, z: 10 });
assertView(main.pos, main.lookAt, main.fov);
assert.deepEqual(apply(camera, 0.1, 2, { x: 2, z: 12 }), ears, "fixed camera stays put");
apply(camera, 0.4, 2, { x: 7, z: 9 });
const mid = (a: number[], b: number[]) => a.map((n, i) => (n + b[i]) / 2);
assertView(mid(main.pos, passage.pos), mid(main.lookAt, passage.lookAt), (main.fov + passage.fov) / 2);
apply(camera, 0.4, 2, { x: 7, z: 6 });
assertView(passage.pos, passage.lookAt, passage.fov);

const cut = apply(camera, 0.01, 2, { x: 7, z: 5 });
const [chamberView] = chamber.views;
assertView(chamberView.pos, chamberView.lookAt, chamberView.fov);
close(cut.fx, 0);
close(cut.fz, 1);
const turned = apply(camera, 0.35, 2, { x: 2, z: 5 });
assert.ok(turned.fx < 0);
close(camera.position.distanceTo(new Vector3(7, 1.76, 1.15)), 0);
const forward = camera.getWorldDirection(new Vector3()).setY(0).normalize();
close(turned.fx, forward.x);
close(turned.fz, forward.z);

const fallback = createAdventureCamera({ ...map, cameras: undefined });
fallback(camera, 0.1, 2, { x: 7, z: 10 });
assertView([7, 0.82, 14.3], [7, 0.05, 9.3], 58);

console.log("adventureCamera ok");
