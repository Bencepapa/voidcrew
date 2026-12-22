import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import type { ActorType } from "../game/actors";
import type { ActorDraft } from "./sharedActors";

const draftStorage = new Map<string, ActorDraft>();
Object.defineProperty(globalThis, "actorTestDrafts", { value: draftStorage });

// Keep the real publication and loading paths. Only IndexedDB and canvas image encoding are replaced.
const bundle = await build({
  stdin: {
    resolveDir: fileURLToPath(new URL(".", import.meta.url)),
    contents: 'export * from "./sharedActors"; export { ACTOR_TYPES } from "../game/actors";',
  },
  bundle: true, format: "esm", platform: "node", write: false,
  define: {
    "import.meta.env": JSON.stringify({ BASE_URL: "/", VITE_SUPABASE_URL: "https://store.test", VITE_SUPABASE_PUBLISHABLE_KEY: "test-key" }),
    "import.meta.glob": "emptyGlob",
  },
  banner: { js: "const emptyGlob = () => ({}); const setTimeout = (...args) => globalThis.setTimeout(...args).unref();" },
  plugins: [{
    name: "test-browser-storage",
    setup(plugin) {
      plugin.onResolve({ filter: /^\.\/idb$/ }, () => ({ path: "idb", namespace: "test" }));
      plugin.onLoad({ filter: /^idb$/, namespace: "test" }, () => ({ contents: `
        const table = () => globalThis.actorTestDrafts;
        export class StorageFullError extends Error {}
        export const idb = {
          all: async store => store === "actorDrafts" ? [...table().values()].map(row => structuredClone(row)) : [],
          put: async (store, row) => { if (store === "actorDrafts") table().set(row.id, structuredClone(row)); },
          del: async (store, id) => { if (store === "actorDrafts") table().delete(id); },
          get: async () => undefined,
        };
        export const draftDatabase = store => ({ all: () => idb.all(store), put: row => idb.put(store, row), del: id => idb.del(store, id) });
      ` }));
      plugin.onResolve({ filter: /^\.\/losslessImage$/ }, () => ({ path: "losslessImage", namespace: "test" }));
      plugin.onLoad({ filter: /^losslessImage$/, namespace: "test" }, () => ({ contents: `
        export const encodeSmallestLossless = async blob => ({ blob, ext: "png" });
      ` }));
    },
  }],
});
const client = "data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].text).toString("base64");
let browser = 0;
const open = () => import(client + "#" + browser++) as Promise<typeof import("./sharedActors") & { ACTOR_TYPES: Record<string, ActorType> }>;

const uuid = "12345678-1234-1234-1234-123456789abc";
const id = "fantasy_actor_" + uuid;
const folder = "fantasy/actor/" + uuid;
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
Object.defineProperty(globalThis, "localStorage", { value: localStorage });
Object.defineProperty(globalThis, "window", { value: { localStorage, location: { search: "" } } });

const published = new Map<string, string | Blob>();
globalThis.fetch = async (input, init) => {
  const { pathname, host } = new URL(String(input));
  assert.equal(host, "store.test");
  if (pathname === "/rest/v1/void_editors") return Response.json([{ user_id: "editor" }]);
  if (pathname === "/storage/v1/object/list/void-textures") {
    const { prefix } = JSON.parse(String(init?.body));
    return Response.json(prefix === folder && published.has(revisionFile) ? [{ name: "r1" }] : []);
  }
  if (pathname.startsWith(bucket) && init?.method === "POST") {
    published.set(pathname.slice(bucket.length), init.body as string | Blob);
    return Response.json({});
  }
  if (pathname.startsWith(publicBucket)) {
    const file = published.get(pathname.slice(publicBucket.length));
    if (file) return new Response(file);
  }
  return assert.fail("Unexpected request: " + pathname);
};

const first = await open();
const draft: ActorDraft = {
  id, world: "fantasy", name: "Goblin", width: 32, height: 32, cols: 1, roles: ["idle"],
  offsets: [], directions: first.defaultActorDirections(1), worldHeight: .8,
  transparency: { source: "alpha", colorKey: "#ff00ff" },
  diffuse: new Blob(["sprite"], { type: "image/png" }), normal: null,
};
const fields = {
  sockets: [{ id: "handR", cols: [{ u: .5, v: .6 }] }],
  attachments: [{ id: "sword", socket: "handR", item: "sword", pickup: "coins", onDeath: "drop" as const }],
  effects: [{ id: "glow", socket: "handR", kind: "light" as const }],
};
await first.saveActorDraft(draft);
await first.setActorDraftFields(id, draft.world, fields);
const second = await open();
await second.loadActorDrafts();
const [reopened] = second.getActorDrafts();
for (const field of ["sockets", "attachments", "effects"] as const) assert.deepEqual(reopened[field], fields[field]);
for (const field of ["sprite", "item", "pickup"] as const) {
  await assert.rejects(second.publishActor({
    ...reopened, attachments: [{ ...fields.attachments[0], [field]: "missing-" + field }],
  }), { message: "NPC attachment asset is unavailable: missing-" + field + "." });
}
assert.equal(published.size, 0);
await second.publishActor(reopened);
assert.equal(draftStorage.size, 0);

storage.clear();
const guest = await open();
await guest.loadSharedActorsById("fantasy", new Set([id]));
const loaded = guest.ACTOR_TYPES[id];
const stored = JSON.parse(String(published.get(revisionFile))).definition;
for (const field of ["sockets", "attachments", "effects"] as const) {
  assert.deepEqual(stored[field], fields[field]);
  assert.deepEqual(loaded[field], fields[field]);
}
assert.deepEqual((await guest.reviseActor(id, "fantasy")).attachments, fields.attachments);

// a published NPC's draft plays on this browser's maps at once - its sheet, grid and normal map too - and discarding it
// brings the published one back
const publishedType = structuredClone(guest.ACTOR_TYPES[id]);
const heard: string[] = [];
guest.onSharedActorsChanged(ids => { heard.push(...ids); });
const revised = await guest.reviseActor(id, "fantasy");
await guest.saveActorDraft({ ...revised, worldHeight: 1.6, cols: 2, offsets: [[1, 0], [0, 0]], normal: new Blob(["normal"], { type: "image/png" }) });
const playing = guest.ACTOR_TYPES[id];
assert.match(playing.sheetFiles!.diffuse, /^blob:/);
assert.match(playing.sheetFiles!.normal!, /^blob:/);
assert.equal(playing.cols, 2);
assert.equal(playing.height, 1.6);
assert.deepEqual(heard, [id]);
// (a grid the sheet can't be cut by keeps the published sheet; the size still shows)
await guest.saveActorDraft({ ...revised, worldHeight: 1.6, cols: 3 });
assert.deepEqual(guest.ACTOR_TYPES[id].sheetFiles, publishedType.sheetFiles);
assert.equal(guest.ACTOR_TYPES[id].cols, 1);
assert.equal(guest.ACTOR_TYPES[id].height, 1.6);
await guest.discardActorDraft(id);
assert.deepEqual(structuredClone(guest.ACTOR_TYPES[id]), publishedType);

// behaviour, combat values and drops set on a draft play at once, and go with it; the sheet stays
await guest.saveActorDraft({ ...revised, stats: { behaviour: "ogre1", hp: 77, loot: { rolls: [1, 1], empty: 0, entries: [{ item: "gem", weight: 1, count: [1, 2] }] } } });
const fierce = guest.ACTOR_TYPES[id];
assert.equal(fierce.hp, 77);
assert.deepEqual(fierce.damage, guest.ACTOR_TYPES.ogre1.damage);
assert.equal(fierce.loot, `npc:${id}`);
assert.equal(fierce.name, publishedType.name);
await guest.saveActorDraft({ ...revised, stats: undefined });
assert.equal(guest.ACTOR_TYPES[id].hp, publishedType.hp);
assert.equal(guest.ACTOR_TYPES[id].loot, undefined);
await guest.discardActorDraft(id);
assert.deepEqual(structuredClone(guest.ACTOR_TYPES[id]), publishedType);
