// Run: npx tsx src/editor/areaTargets.test.ts
import assert from "node:assert/strict";
import { register } from "node:module";
import type { MapFile } from "../game/mapFormat";
// (the editor's modules read the game's props, which read Vite's import.meta.glob: a stand-in is put in its place)
register("data:text/javascript," + encodeURIComponent(`
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.source && !url.includes("node_modules")) {
    result.source = String(result.source).replaceAll("import.meta.env", "({BASE_URL:'/'})").replaceAll("import.meta.glob", "((..._)=>({}))");
  }
  return result;
}`), import.meta.url);
const { collectArea, orientClip, pasteArea } = await import("./areaClipboard");

const base = (): MapFile =>
  ({
    layout: ["........", "........", "........", "........"],
    start: { x: 7, y: 3, facing: "N" },
    doors: [{ x: 1, y: 0, facing: "N" }],
    sounds: [{ x: 2, y: 0, id: "hum" }],
    props: [
      {
        prop: "lever1",
        x: 0,
        y: 0,
        operable: { targets: [{ kind: "door", x: 1, y: 0 }, { kind: "door", x: 6, y: 3 }, { kind: "sound", id: "hum" }, { kind: "sound", id: "far" }] },
      },
    ],
  }) as unknown as MapFile;

const targetsOfCopy = (file: MapFile) => (file.props!.at(-1) as unknown as { operable: { targets: Record<string, unknown>[] } }).operable.targets;

// copied with its door and sound: the copy works the copies, what was not copied stays
{
  const file = base();
  const clip = collectArea(file, { x0: 0, y0: 0, x1: 2, y1: 0 })!;
  pasteArea(file, clip, { x: 0, y: 2 });
  assert.deepEqual(targetsOfCopy(file), [{ kind: "door", x: 1, y: 2 }, { kind: "door", x: 6, y: 3 }, { kind: "sound", id: "hum-2" }, { kind: "sound", id: "far" }]);
  assert.deepEqual((file.props![0] as unknown as { operable: { targets: unknown[] } }).operable.targets[0], { kind: "door", x: 1, y: 0 });
}

// the lever alone: the copy still opens the old door
{
  const file = base();
  pasteArea(file, collectArea(file, { x0: 0, y0: 0, x1: 0, y1: 0 })!, { x: 0, y: 2 });
  assert.deepEqual(targetsOfCopy(file).slice(0, 3), [{ kind: "door", x: 1, y: 0 }, { kind: "door", x: 6, y: 3 }, { kind: "sound", id: "hum" }]);
}

// turned: the target turns with the clip
{
  const file = base();
  const clip = orientClip(collectArea(file, { x0: 0, y0: 0, x1: 2, y1: 0 })!, 1, false);
  pasteArea(file, clip, { x: 4, y: 0 });
  assert.deepEqual(targetsOfCopy(file)[0], { kind: "door", x: 4, y: 1 });
}
console.log("areaTargets ok");
