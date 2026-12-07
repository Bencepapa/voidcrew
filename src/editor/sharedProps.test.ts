import assert from "node:assert/strict";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import type { PropAttachment } from "../game/propAttachments";
import type { PerchSpec } from "../game/perches";
import type { PropType } from "../game/props";
import type { PropDraft } from "./sharedProps";

// Bundle the browser modules as the release tool does, replacing only the Vite globals.
const bundle = await build({
  stdin: {
    resolveDir: fileURLToPath(new URL(".", import.meta.url)),
    contents: 'export * from "./sharedProps"; export { PROP_TYPES } from "../game/props";',
  },
  bundle: true, format: "esm", platform: "node", write: false,
  define: {
    "import.meta.env": JSON.stringify({ BASE_URL: "/", VITE_SUPABASE_URL: "https://store.test", VITE_SUPABASE_PUBLISHABLE_KEY: "test-key" }),
    "import.meta.glob": "emptyGlob",
  },
  banner: { js: "const emptyGlob = () => ({}); const setTimeout = (...args) => globalThis.setTimeout(...args).unref();" },
});
const client = "data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].text).toString("base64");
let browser = 0;
const open = () => import(client + "#" + browser++) as Promise<typeof import("./sharedProps") & { PROP_TYPES: Record<string, PropType> }>;

const uuid = "12345678-1234-1234-1234-123456789abc";
const id = "fantasy_prop_" + uuid;
const folder = "fantasy/prop/" + uuid;
const revisionFile = folder + "/r1/meta.json";
const bucket = "/storage/v1/object/void-textures/";
const publicBucket = "/storage/v1/object/public/void-textures/";
const storage = new Map([
  ["voidcrew-lang", "en"],
  ["voidcrew-shared-session", JSON.stringify({ access_token: "test", expires_at: Date.now() + 3600000 })],
]);
const localStorage = {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => { storage.set(key, value); },
  removeItem: (key: string) => { storage.delete(key); },
};
const files = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: localStorage });
Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage, location: { search: "" } } });
globalThis.fetch = async (input, init) => {
  const { pathname, host } = new URL(String(input));
  assert.equal(host, "store.test");
  if (pathname === "/rest/v1/void_editors") return Response.json([{ user_id: "editor" }]);
  if (pathname === "/storage/v1/object/list/void-textures") {
    const { prefix } = JSON.parse(String(init?.body));
    if (prefix === folder && files.has(revisionFile)) return Response.json([{ name: "r1" }]);
    return Response.json([]);
  }
  if (pathname === bucket + revisionFile && init?.method === "POST") {
    files.set(revisionFile, String(init.body));
    return Response.json({});
  }
  if (pathname === publicBucket + revisionFile && files.has(revisionFile)) {
    return Response.json(JSON.parse(files.get(revisionFile)!));
  }
  return assert.fail("Unexpected request: " + pathname);
};

const attachments: PropAttachment[] = [
  { id: "berry", sprite: "fantasy_bokor_kerek", item: "gem", pickup: "coins", anchor: { u: 0.3, v: 0.7 }, count: 2 },
];
const perches: PerchSpec[] = [{ id: "branch", pose: "sit", tags: ["tree"], capacity: 2, anchor: { u: .5, v: .8 } }];
const draft: PropDraft = {
  id, world: "fantasy", definition: {
    kind: "billboard", name: "Berry bush", texture: "fantasy_bokor_bogyos", size: [1, 1, 1], attachments, perches,
  },
};

const first = await open();
first.savePropDraft(draft);
const second = await open();
const [reopened] = second.getPropDrafts();
assert.equal(reopened.definition.kind, "billboard");
assert.deepEqual(reopened.definition.attachments, attachments);
assert.deepEqual(reopened.definition.perches, perches);
for (const field of ["sprite", "item", "pickup"] as const) {
  await assert.rejects(second.publishProp({
    ...draft, definition: { ...draft.definition, kind: "billboard", attachments: [{ ...attachments[0], [field]: "missing-" + field }] },
  }), { message: "Attachment asset is unavailable: missing-" + field + "." });
}
assert.equal(files.size, 0);
await second.publishProp(reopened);
assert.deepEqual(JSON.parse(files.get(revisionFile)!).definition.attachments, attachments);
assert.deepEqual(JSON.parse(files.get(revisionFile)!).definition.perches, perches);

storage.clear();
const third = await open();
assert.deepEqual(third.getPropDrafts(), []);
await third.loadSharedPropsById("fantasy", new Set([id]));
const prop = third.PROP_TYPES[id];
assert.equal(prop.kind, "billboard");
assert.deepEqual(prop.attachments, attachments);
assert.deepEqual(prop.perches, perches);
