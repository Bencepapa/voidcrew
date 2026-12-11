import assert from "node:assert/strict";
import { register } from "node:module";

register("data:text/javascript," + encodeURIComponent(`export async function load(url, context, next) {
  const r = await next(url, context);
  if (url.endsWith(".json")) return r;
  if (!r.source) return r;
  return { ...r, source: String(r.source).replaceAll("import.meta.glob", "(() => ({}))").replaceAll("import.meta.env", "({})") };
}`));

const { readTextureTuning } = await import("./readTextureTuning");
const { setTextureTuning, textureTuning } = await import("../render/textureTuning");

// every field the Asset Manager keeps must survive the shared store's reader
const all = { normal: 2, relief: 0.5, rough: 0.4, metal: 0.2, roomReflection: true, skyBehind: true, glass: "wired" as const,
  grip: { u: .25, v: .1, angle: -30 } };
setTextureTuning("x", all);
assert.deepEqual(readTextureTuning(JSON.parse(JSON.stringify(textureTuning("x")))), all);
assert.deepEqual(readTextureTuning({ skyBehind: true }), { skyBehind: true });
assert.equal(readTextureTuning({ skyBehind: "yes" }), undefined);
assert.equal(readTextureTuning({ grip: { u: "invalid", v: 0 } }), undefined);

for (const glass of ["clear", "wired", "cracked", "broken"]) {
  assert.deepEqual(readTextureTuning({ skyBehind: true, glass }), { skyBehind: true, glass });
}
assert.equal(readTextureTuning({ glass: "none" }), undefined);
assert.equal(readTextureTuning({ glass: "opaque" }), undefined);
