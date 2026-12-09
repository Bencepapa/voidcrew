import assert from "node:assert/strict";
import { actorAppearance, actorGridAllowsZones, applyActorAppearance, readActorAppearance, resizeActorLayout } from "./builtinActorAppearance";
import type { ActorType } from "./actors";
import { applyPropAppearance, propAppearance, readPropAppearance } from "./builtinPropAppearance";
import type { PropType } from "./props";
import type { PerchSpec } from "./perches";
import { builtinKey } from "./builtinMediaIndex";
import { builtinAssetRevision, builtinIndexPath, builtinSource, emptyBuiltinIndex, parseBuiltinIndex } from "./builtinTextureIndex";
import { publishBuiltinAsset } from "./publishBuiltinTexture";

const crate: PropType = { kind: "box", size: [.5, .4, .5], side: "crate", top: "crate_top", container: "loot" };
const look = propAppearance(crate);
assert.deepEqual(applyPropAppearance(crate, look), crate);
assert.deepEqual(propAppearance({ ...crate, container: "betterLoot" }), look);
const hostileProp = readPropAppearance({ ...look, name: "Chest", kind: "views", flame: { up: 20 }, container: "newLoot" })!;
assert.deepEqual(applyPropAppearance(crate, hostileProp), { ...crate, name: "Chest" });
assert.equal(applyPropAppearance(crate, { name: "Broken" }), undefined);
assert.equal(readPropAppearance({ parts: [{ min: [0, 0, 0], max: [1, 1, 1], shape: "wrong" }] }), undefined);
const pillar: PropType = { kind: "pillar", size: [1, 1, 1], shaft: .6, flare: .1 };
assert.deepEqual(applyPropAppearance(pillar, { size: [2, 2, 2], wall: true, texture: "stone" }), { ...pillar, texture: "stone" });
const table: PropType = { kind: "views", size: [1, .6, .5], views: "table1", parts: [{ min: [0, 0, 0], max: [1, .6, .5], off: ["top"] }] };
assert.deepEqual(applyPropAppearance(table, readPropAppearance(propAppearance(table))!), table);

const bush2 = { kind: "billboard", texture: "fantasy_bokor_bogyos", size: [.7, .54, .3] } satisfies PropType;
const berry = { id: "berry", sprite: "berries", item: "gem", pickup: "gem", anchor: { u: .5, v: .7 } };
const bushAppearance = propAppearance({ ...bush2, attachments: [berry] });
assert.deepEqual(applyPropAppearance(bush2, readPropAppearance({ ...bushAppearance, attachments: [berry, null] })!),
  { ...bush2, attachments: [berry] });
assert.deepEqual(applyPropAppearance({ ...bush2, attachments: [berry] }, { ...bushAppearance, attachments: [] }),
  { ...bush2, attachments: [] });
assert.deepEqual(applyPropAppearance(crate, { ...look, attachments: [berry] }), crate);
const perch: PerchSpec = { id: "top", pose: "sit", tags: [], capacity: 1, point: { x: 0, y: .4, z: 0 } };
const crateWithPerch = { ...crate, perches: [perch] };
assert.deepEqual(applyPropAppearance(crate, readPropAppearance({ ...propAppearance(crateWithPerch), perches: [null, perch] })!), crateWithPerch);
assert.deepEqual(applyPropAppearance(crateWithPerch, look), crateWithPerch);
assert.deepEqual(applyPropAppearance(crateWithPerch, { ...look, perches: [] }), { ...crate, perches: [] });

const robot = {
  name: "Robot", sheet: "robot1", cols: 5, rows: 7, height: .93, eyeHeight: .62, cellAspect: 1,
  idleRow: 0, walkRows: [1, 0, 2, 0], hitRow: 4, dieRows: [4, 5], wreckRow: 6,
  hp: 55, loot: "wreck", body: { headroom: .9 },
  crits: [{ zones: [[], [[0, 0, 1, 1]], [], [], []] }],
  watcher: { alert: 2, watchRow: 1, alarmRow: 5 },
} as ActorType;
const appearance = actorAppearance(robot, 1.2, { cell: [128, 128], offsets: [[1, -2]] });
assert.deepEqual(readActorAppearance(appearance)?.layout.dieRows, robot.dieRows);
assert.deepEqual(readActorAppearance(appearance)?.layout.walkRows, robot.walkRows);
assert.deepEqual(actorAppearance({ ...robot, hp: 90, loot: "better" }, 1.2, appearance.alignment), appearance);
const changed = readActorAppearance({ ...appearance, name: "Sentinel", height: 1.2, hp: 1, body: {}, eyeHeight: 8 })!;
const actor = applyActorAppearance({ ...robot, hp: 90 }, 1.2, changed, { diffuse: "/robot.png" })!;
assert.equal(actor.height * 1.2, 1.2);
assert.equal(actor.hp, 90);
// a new height takes the eyes and the headroom along; the written one leaves them as they are
assert.ok(Math.abs(actor.eyeHeight / robot.eyeHeight - actor.height / robot.height) < 1e-5);
assert.ok(actor.body.headroom >= robot.body.headroom);
assert.equal(applyActorAppearance(robot, 1.2, appearance, { diffuse: "/robot.png" })!.body, robot.body);
assert.equal(actor.crits, robot.crits);
assert.equal(actor.watcher, robot.watcher);
assert.ok(actorGridAllowsZones(robot, resizeActorLayout(appearance.layout, 2, 6)));
assert.ok(!actorGridAllowsZones(robot, resizeActorLayout(appearance.layout, 1, 6)));
assert.ok(!actorGridAllowsZones(robot, resizeActorLayout(appearance.layout, 5, 5)));
// flight height and stance: an appearance without them keeps the code's; set, they win (neutral over harmless)
assert.ok(!("elevation" in appearance) && !("neutral" in appearance), "the code's defaults are not written");
const bat = { ...robot, elevation: 0.7, neutral: { calmMs: 9000 } } as ActorType;
assert.deepEqual([actorAppearance(bat, 1).elevation, actorAppearance(bat, 1).neutral], [0.7, true]);
assert.equal(applyActorAppearance(bat, 1, appearance, { diffuse: "/bat.png" })!.elevation, 0.7);
assert.deepEqual(applyActorAppearance(bat, 1, appearance, { diffuse: "/bat.png" })!.neutral, { calmMs: 9000 });
const grounded = applyActorAppearance(bat, 1, readActorAppearance({ ...appearance, elevation: 0, neutral: false })!, { diffuse: "/bat.png" })!;
assert.equal(grounded.elevation, undefined);
assert.equal(grounded.neutral, undefined);
const flying = applyActorAppearance({ ...robot, passive: { fleeMs: 1, fleeSpeed: 1 } }, 1,
  readActorAppearance({ ...appearance, elevation: 1.5, neutral: true })!, { diffuse: "/bat.png" })!;
assert.equal(flying.elevation, 1.5);
assert.ok(flying.neutral && flying.neutral.calmMs > 0);
assert.equal(flying.passive, undefined);
assert.equal(readActorAppearance({ ...appearance, elevation: -1 }), undefined);
assert.equal(readActorAppearance({ ...appearance, elevation: 5 }), undefined);
assert.equal(readActorAppearance({ ...appearance, neutral: 1 }), undefined);
const ogre = { ...robot, wide: true } as ActorType;
assert.equal(actorAppearance(ogre, 1).wide, true);
assert.equal(applyActorAppearance(ogre, 1, appearance, { diffuse: "/o.png" })!.wide, true, "missing: the code's");
assert.equal(applyActorAppearance(ogre, 1, readActorAppearance({ ...appearance, wide: false })!, { diffuse: "/o.png" })!.wide, undefined);
assert.equal(applyActorAppearance(robot, 1, readActorAppearance({ ...appearance, wide: true })!, { diffuse: "/o.png" })!.wide, true);
assert.equal(readActorAppearance({ ...appearance, wide: "no" }), undefined);

const goblin = { ...robot, name: "Goblin", sheet: "goblin" };
const point = { u: .4, v: .6 };
const socket = { id: "handR", cols: [point, null, point], frames: { "1:1": point, "5:0": point, "1:2": point } };
const attachments = [{ id: "sword", socket: socket.id, item: "sword", onDeath: "drop" as const }];
const effects = [{ id: "flame", socket: socket.id, kind: "flame" as const }];
const equipped = actorAppearance({ ...goblin, sockets: [socket], attachments, effects }, 1);
const decoded = readActorAppearance(JSON.parse(JSON.stringify({ ...equipped, attachments: [null, ...attachments] })))!;
const override = applyActorAppearance(goblin, 1, decoded, { diffuse: "/goblin.png" })!;
assert.deepEqual(actorAppearance(override, 1), equipped);
assert.deepEqual(applyActorAppearance(override, 1, { ...decoded, sockets: [], attachments: [], effects: [] }, { diffuse: "/goblin.png" })?.attachments, []);
const resized = resizeActorLayout({ ...decoded.layout, sockets: decoded.sockets }, 2, 4);
assert.deepEqual(resized.sockets, [{ id: socket.id, cols: [point, null], frames: { "1:1": point } }]);
assert.deepEqual(decoded.sockets, [socket]);

const index = { ...emptyBuiltinIndex(), future: { flags: ["preserve"] } };
let head = index as ReturnType<typeof emptyBuiltinIndex>;
const objects = new Map<string, Blob | string>();
const store = {
  readLatest: async () => head,
  async insert(path: string, value: Blob | string) {
    if (objects.has(path)) return "exists" as const;
    objects.set(path, value);
    if (typeof value === "string") head = parseBuiltinIndex(JSON.parse(value), Number(/r(\d+)\.json/.exec(path)![1]));
    return "inserted" as const;
  },
};
const date = () => "2026-12-03T00:00:00Z";
const file = { role: "diffuse", blob: new Blob(["png"]), hash: "a".repeat(64), ext: "png", mime: "image/png" };
await publishBuiltinAsset(store, index, "actors", "robot1", 0, { fields: { appearance: changed }, files: [file] }, () => assert.fail("Unexpected conflict"), date);
const firstFile = head.actors!.robot1.files.diffuse;
assert.ok(firstFile.startsWith("builtin/actor/robot1/r1/"));
assert.equal(builtinAssetRevision(head, "robot1", "actors"), 1);
const published = await publishBuiltinAsset(store, index, "props", "crate", 0, { fields: { appearance: look }, files: [] }, () => assert.fail("Unexpected conflict"), date);
assert.deepEqual(published?.future, index.future);
assert.deepEqual(head.props!.crate.files, {});
assert.deepEqual(head.actors?.robot1.appearance, changed);
await publishBuiltinAsset(store, head, "actors", "robot1", 1, { fields: { appearance }, files: [file] }, () => assert.fail("Unexpected conflict"), date);
assert.equal(head.actors!.robot1.files.diffuse, firstFile);
let conflict = 0;
const declined = await publishBuiltinAsset(store, head, "actors", "robot1", 1, undefined, theirs => { conflict = theirs; return false; }, date);
assert.equal(declined, undefined);
assert.equal(conflict, 3);
await publishBuiltinAsset(store, head, "actors", "robot1", 3, undefined, () => assert.fail("Unexpected conflict"), date);
assert.equal(head.actors?.robot1, undefined);
assert.equal(head.restoredMedia?.[builtinKey("actors", "robot1")], 4);
assert.ok(objects.has(firstFile));
assert.ok(objects.has(builtinIndexPath(4)));
assert.equal(builtinSource({ hash: "x", changedAt: date() }, 0, undefined, { rev: 4, entry: head.props?.crate }), undefined);

await publishBuiltinAsset(store, head, "props", "bush2", 0, { fields: { appearance: bushAppearance }, files: [] }, () => assert.fail("Unexpected conflict"), date);
assert.deepEqual(applyPropAppearance(bush2, head.props!.bush2.appearance), { ...bush2, attachments: [berry] });
