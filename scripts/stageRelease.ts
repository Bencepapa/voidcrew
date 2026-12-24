import { migrateLegacyWindows } from "../src/game/legacyWindows";
import type { MapFile } from "../src/game/mapFormat";
import { applyPropAppearance, propAppearanceTextureIds, propAttachmentAssetRefs } from "../src/game/builtinPropAppearance";
import { missingOverrideReferences } from "../src/game/builtinOverrideRefs";
import { actorAttachmentAssetRefs } from "../src/game/actorAttachmentFields";
import { readActorAttachments } from "../src/game/actorAttachments";
import { readActorAppearance } from "../src/game/builtinActorAppearance";
import { parseTwee } from "../src/game/dialogue";
import { parseShop } from "../src/game/shop";
import { activeBuiltinOverlays, builtinImageRef } from "./stageBuiltinMedia";
import { retiredFile, type AssetKind } from "../src/editor/assetDeletionLogic";
import * as fs from "node:fs";
import * as path from "node:path";
import { readBundleFiles, bundledTextureFiles } from "../src/game/bundleFiles";
import { actorFiles } from "../src/game/sharedContent";
import { WORLDS, type WorldId } from "../src/game/worlds";
import { crewOf } from "../src/game/crew";
import { releaseBuiltins } from "./releaseBuiltins";
import { defaultFootstep } from "../src/audio/footsteps";
import { readSoundDefinition } from "../src/audio/sharedSamples";
import { assetKey, isDepthFile, object, releaseClosure, type Ref, type ReleaseAsset, type ReleaseMap } from "./releaseClosure";
import { restrictReleaseRegistries } from "./releaseRegistries";
import type { PropType } from "../src/game/props";
import { type BuiltinLedger, type BuiltinSnapshot } from "../src/game/builtinTextureIndex";
import { addonMapFiles } from "./addonMapFiles";

type Entry = ReleaseAsset & { files: Map<string, boolean>; metadataBytes: number };
type ReportKind = { included: { count: number; bytes: number }; dropped: { count: number; bytes: number }; droppedIds: string[] };
const worlds = ["fantasy", "scifi"] as const;
const worldOf = (id: string) => worlds.find(world => id.startsWith(world) || id.startsWith(`item_${world}`));
const texture = (id: string, depth = true): Ref => ({ kind: "texture", id, depth });
const names = (value: unknown) => Array.isArray(value) ? value.filter((name): name is string => typeof name === "string") : [];

export async function stageRelease(stage: string, world: WorldId, keepAll: boolean) {
  const full = (file: string) => path.join(stage, file);
  const read = (file: string) => fs.readFileSync(full(file), "utf8").replace(/^\uFEFF/, "");
  const json = (file: string): unknown => JSON.parse(read(file));
  const write = (file: string, value: unknown) => fs.writeFileSync(full(file), JSON.stringify(value, null, 2) + "\n");
  const filesIn = (dir: string) => fs.existsSync(full(dir))
    ? fs.readdirSync(full(dir), { recursive: true, withFileTypes: true })
      .filter(entry => entry.isFile())
      .map(entry => path.relative(stage, path.join(entry.parentPath, entry.name)).replaceAll(path.sep, "/")).sort()
    : [];
  const remove = (file: string) => fs.rmSync(full(file), { force: true });
  // An older shared snapshot may still have a copy under src/maps.
  for (const { id, world: owner } of addonMapFiles(stage)) remove(`src/maps/${owner}/${id}.json`);
  const catalogFile = "src/game/sharedBuiltins.json";
  const catalog = object(json(catalogFile));
  const builtinSnapshot = catalog.builtinTextures as BuiltinSnapshot | undefined;
  const builtinLedger = json("src/game/builtinLedger.json") as BuiltinLedger;
  const overlays = activeBuiltinOverlays(builtinSnapshot, builtinLedger);
  const builtinOverlays = overlays.textures;
  const repoImagesFile = "src/game/builtinImages.json";
  const repoImages = object(json(repoImagesFile));
  const textureTunings = object(json("src/render/textureTuning.json"));
  const retired = new Set(names(catalog.retiredAssets));
  const isRetired = (kind: AssetKind, id: string, owner?: WorldId) => retired.has(retiredFile({ kind, world: owner, id }));
  const builtin = await releaseBuiltins(stage);
  const portraitWorlds = new Map(worlds.flatMap(owner => crewOf(owner).map(({ id }) => [id, owner] as const)));
  // Both worlds use the renderer defaults and generic trim and effect textures.
  const sharedTextures = new Set(["flat", "sky", "smoke1", "trim_paint", "trim_hazard", "item_medkit",
    "wall4", "wall5", "floor1", "ceiling1", "door1", "doorframe1", "liftdoor1",
    "window1", "window1_left", "window1_mid", "window1_right", "curtain_closed", "curtain_open"]);
  const sharedProps = new Set(["curtain_closed", "curtain_open"]);
  const assets = new Map<string, Entry>();
  function add(asset: ReleaseAsset, files: string[] = [], metadata?: unknown) {
    const key = assetKey(asset);
    const entry = assets.get(key) ?? { ...asset, files: new Map<string, boolean>(), metadataBytes: 0 };
    Object.assign(entry, asset);
    for (const file of files) entry.files.set(file, true);
    if (metadata !== undefined) entry.metadataBytes = Buffer.byteLength(JSON.stringify(metadata));
    assets.set(key, entry);
    return entry;
  }
  const textures = object(catalog.textures);
  const images = object(catalog.images);
  const definitions = object(catalog.definitions);
  const sounds = object(catalog.sounds);
  const soundRows = Object.entries({ ...sounds, ...overlays.sounds }).flatMap(([id, entry]) => {
    const definition = readSoundDefinition(overlays.sounds[id] ?? object(entry).definition);
    const owner = worldOf(id) ?? (/^(birds-|goblin-)/.test(id) ? "fantasy" : "scifi");
    return definition && owner ? [{ ...definition, id, world: owner }] : [];
  });
  const revisions = object(catalog.maps);
  const directories: Record<string, string> = { textures: "texture", decals: "decal", actors: "actorSheet", "shared-actors": "actor", "shared-sounds": "sound", models: "model" };
  const flattened: Record<string, string> = { loading: "image", "shared-images": "image", skies: "sky", portraits: "portrait", sounds: "sound", particles: "particle" };
  for (const file of filesIn("public")) {
    const [, folder, name] = file.split("/");
    if (name === "index.json" || folder === "sw.js") continue;
    if (folder === "builtin") continue;
    // the interface's own art, which no map refers to: always in the package
    // (portraits have mood variants, asked for by name as a story plays)
    if (folder === "item-icons" || folder === "story" || folder === "portraits" ||world === "fantasy" && (folder === "title" || folder === "fantasy-ui")) continue;
    const kind = directories[folder] ?? flattened[folder] ?? "file";
    const id = directories[folder] || kind === "particle" ? name
      : flattened[folder] ? name.replace(/(?:\.(?:normal|depth|height|relief|surface|emissive))?\.[^.]+$/, "") : file;
    const owner = worldOf(id) ?? publicAssetWorld(kind, id);
    add({ kind, id, world: owner }, [file]);
  }
  for (const [kind, entries] of Object.entries(overlays)) {
    for (const [id, row] of Object.entries(entries)) {
      const ref = kind === "images" ? builtinImageRef(id, object(repoImages[id])) : { kind: kind.slice(0, -1), id };
      const entry = assets.get(assetKey(ref)) ?? add(ref);
      for (const file of Object.values(row.files)) entry.files.set("public/" + file, fs.existsSync(full("public/" + file)));
    }
  }
  // Old immutable files are discarded from the package after the current snapshot has claimed its paths.
  const currentOverrideFiles = new Set([...assets.values()].flatMap(asset => [...asset.files.keys()]));
  for (const file of filesIn("public/builtin")) if (!currentOverrideFiles.has(file)) remove(file);
  function publicAssetWorld(kind: string, id: string): WorldId | undefined {
    if (kind === "actorSheet") return builtin.assetWorld(id);
    if (kind === "portrait") return portraitWorlds.get(id);
    if (kind === "decal" && id === "puddle_large") return;
    if (kind === "texture" && !sharedTextures.has(id)) return builtin.assetWorld(id.replace(/^item_/, ""));
    if (kind === "sound" && /^(birds-|goblin-)/.test(id)) return "fantasy";
    if (kind === "decal" && id !== "puddle_large" && !builtin.assetInWorld(id, "scifi")) return "fantasy";
  }
  for (const [id, metadata] of Object.entries(textures)) {
    const entry = add({ kind: "texture", id, world: worldOf(id) }, [], metadata);
    const current = new Set(Object.values(bundledTextureFiles(object(metadata).files)));
    for (const file of entry.files.keys()) entry.files.set(file, current.has(path.basename(file)));
  }
  for (const [id, metadata] of Object.entries(images)) {
    const m = object(metadata);
    const owner = m.world === "fantasy" || m.world === "scifi" ? m.world : worldOf(id);
    const entry = add({ kind: "image", id, world: owner }, [], metadata);
    if (m.type === "item") add({ kind: "item", id, world: owner, refs: [{ kind: "image", id, depth: true }] });
    const files = readBundleFiles(m.files);
    const expected = new Set([id + path.extname(files.diffuse ?? "diffuse.png")]);
    if (m.hasNormal || m.type === "item") expected.add(id + ".normal" + path.extname(files.normal ?? "normal.png"));
    if (m.type === "item" || m.hasDepth) expected.add(id + ".depth" + path.extname(files.depth ?? "depth.png"));
    for (const channel of ["surface", "emissive"] as const) {
      if (files[channel]) expected.add(id + "." + channel + path.extname(files[channel]));
    }
    for (const file of entry.files.keys()) entry.files.set(file, expected.has(path.basename(file)));
  }
  for (const [kind, entries] of Object.entries(definitions)) {
    for (const [id, metadata] of Object.entries(object(entries))) {
      const data = object(object(metadata).definition);
      const entry = add({
        kind, id, world: worldOf(id),
        ...(kind === "prop" ? { prop: data as PropType, data: propExtras(data) } : { data }),
      }, [], metadata);
      if (kind === "actor") {
        const current = new Set(actorFiles(data));
        for (const file of entry.files.keys()) entry.files.set(file, current.has(path.basename(file)));
      }
    }
  }
  for (const [id, metadata] of Object.entries(sounds)) {
    const m = object(metadata);
    const entry = add({ kind: "sound", id, world: worldOf(id), data: m.definition }, [], metadata);
    for (const file of entry.files.keys()) entry.files.set(file, file === `public/shared-sounds/${id}/r${m.rev}/sound.${object(m.definition).format}`);
  }
  for (const [id, type] of Object.entries(builtin.ACTOR_TYPES)) {
    const overlay = readActorAppearance(overlays.actors[id]?.appearance);
    // Keep the repository art available when the editor resets an override.
    const refs = actorAttachmentAssetRefs(overlay?.attachments);
    add({ kind: "actor", id, world: builtin.assetWorld(id), data: type, refs }, [], type);
  }
  for (const [id, type] of Object.entries(builtin.PROP_TYPES)) {
    const edit = `src/props/${id}.json`;
    const files = fs.existsSync(full(edit)) ? [edit] : [];
    const repo = { ...type, ...(files.length ? object(json(edit)) : {}) };
    const overlay = overlays.props[id];
    const prop = overlay ? applyPropAppearance(repo, overlay.appearance) ?? repo : repo;
    const owner = sharedProps.has(id) || worlds.every(candidate => builtin.assetInWorld(id, candidate))
      ? undefined : builtin.assetWorld(id);
    const textures = (type: PropType) => type.kind === "billboard" ? [type.texture] : propAppearanceTextureIds(type);
    const refs = overlay ? [...new Set([...textures(repo), ...textures(prop)])].map(id => texture(id)) : undefined;
    // Keep the repository attachments available when an override is reset in the packaged editor.
    if (refs && repo.kind === "billboard") refs.push(...propAttachmentAssetRefs(repo.attachments));
    add({ kind: "prop", id, world: owner, prop, refs, data: propExtras(prop) }, files, type);
  }
  for (const [id, sample] of Object.entries(builtin.SAMPLES)) {
    add({ kind: "sound", id, world: assets.get("sound:" + id)?.world }, [`public/sounds/${sample.file}`], sample);
  }
  for (const [id, value] of Object.entries(builtin.LOOT_TABLES)) add({ kind: "lootTable", id, data: value }, [], value);
  for (const [id, data] of Object.entries(builtin.ITEM_TYPES)) {
    add({ kind: "item", id, world: id === "medkit" ? undefined : builtin.assetWorld(id), refs: [texture(`item_${id}`)] }, [], data);
  }
  for (const file of filesIn("src/actors")) {
    if (file.endsWith(".json")) add({ kind: "actorSheet", id: path.basename(file, ".json"), world: builtin.assetWorld(path.basename(file, ".json")) }, [file]);
  }
  for (const [kind, dir, extension] of [["dialogue", "src/dialogues", ".twee"], ["shop", "src/shops", ".json"]]) {
    for (const file of filesIn(dir)) {
      if (!file.endsWith(extension)) continue;
      const data = kind === "shop" ? json(file) : read(file);
      const name = path.basename(file, extension);
      const shopId = object(data).id;
      const id = typeof shopId === "string" && shopId.trim() ? shopId.trim() : name;
      add({ kind, id, data }, [file], object(catalog[kind === "shop" ? "shops" : "dialogues"])[name]);
    }
  }
  // A texture's footstep override is a sound the package must carry (built-in tuning file, or a shared texture's meta).
  const footstepRef = (id: string): Ref | undefined => {
    const builtin = object(builtinOverlays[id] ? builtinOverlays[id].tuning : textureTunings[id]);
    const shared = object(object(textures[id]).tuning);
    const sound = typeof builtin.footstepSound === "string" ? builtin.footstepSound
      : typeof shared.footstepSound === "string" ? shared.footstepSound : undefined;
    return sound && assets.has("sound:" + sound) ? { kind: "sound", id: sound } : undefined;
  };
  // Common renderer resources and the party are reachable from every map.
  const rootRefs: Ref[] = [
    texture("flat"), texture("trim_paint", false), texture("trim_hazard", false),
    ...crewOf(world).map(mate => ({ kind: "portrait", id: mate.id })),
  ];
  // the shipped world's default floor, snow and water footstep sounds (the first of each use)
  for (const use of ["floor", "snow", "water"] as const) {
    const sound = defaultFootstep(soundRows, world, use);
    if (sound && assets.has("sound:" + sound.id)) rootRefs.push({ kind: "sound", id: sound.id });
  }
  const knownTextures = new Set(Object.keys(builtin.TEXTURE_SETS).filter(id => {
    const owner = assets.get("texture:" + id)?.world ?? worldOf(id);
    return !isRetired("texture", id, owner) && (!owner || owner === world);
  }));
  const maps: (ReleaseMap & { file: string; changed: boolean })[] = [];
  for (const owner of worlds) {
    for (const file of filesIn(`src/maps/${owner}`).filter(file => file.endsWith(".json"))) {
      const id = path.basename(file, ".json");
      const revision = object(revisions[owner])[id];
      const original = json(file);
      const migrated = migrateLegacyWindows(original as MapFile);
      const data = object(migrated);
      // Older maps can place assets from the other world. Filter the stage copy
      // first so those placements neither break parsing nor pull dependencies.
      let changed = migrated !== original;
      for (const [field, kind] of [["actors", "actor"], ["props", "prop"], ["items", "item"], ["decals", "decal"], ["sounds", "sound"]]) {
        const placements = data[field];
        if (!Array.isArray(placements)) continue;
        const own = placements.filter(placement => {
          const id = object(placement)[kind === "sound" ? "sample" : kind];
          const assetWorld = typeof id === "string" ? assets.get(`${kind}:${id}`)?.world ?? worldOf(id) : undefined;
          return !assetWorld || assetWorld === owner;
        });
        if (own.length !== placements.length) {
          changed = true;
          data[field] = own;
        }
      }
      // a map's music is a single sound, filtered like a placement: a sound of the other world cannot be shipped
      const music = object(data.music);
      const musicWorld = typeof music.sound === "string" ? assets.get("sound:" + music.sound)?.world ?? worldOf(music.sound) : undefined;
      if (music.sound && musicWorld && musicWorld !== owner) {
        changed = true;
        delete data.music;
      }
      const refs = owner === world ? mapResources(data, knownTextures) : [];
      if (owner === world && id === WORLDS[world].startMap) refs.push(...rootRefs);
      // Each ship class can be boarded directly from the Sci-fi base.
      const links = owner === "scifi" && id === WORLDS.scifi.startMap
        ? Object.values(builtin.SHIP_CLASSES).map(ship => ship.entry) : undefined;
      maps.push({ world: owner, id, rev: typeof revision === "number" ? revision : null, data, refs, links, file, changed });
    }
  }
  const storyFiles = filesIn("src/story").filter(file => /^src\/story\/[^/]+\.twee$/.test(file));
  const publishedStories = filesIn("src/story/published").filter(file => file.endsWith(".twee"));
  for (const file of publishedStories) {
    const owner = worlds.find(candidate => file.startsWith(`src/story/published/${candidate}/`));
    if (owner !== world) { remove(file); continue; }
    const id = path.basename(file, ".twee");
    add({ kind: "story", id, world, data: read(file) }, [file], object(object(catalog.stories)[world])[id]);
  }
  const retiredKeys = new Set<string>();
  for (const [key, { kind, id, world: owner }] of assets) {
    const type = kind === "image" ? object(images[id]).type : kind;
    if (typeof type !== "string") continue;
    if ((type === "shop" || type === "dialogue") && !Object.hasOwn(object(catalog[type === "shop" ? "shops" : "dialogues"]), id)) continue;
    if (isRetired(type as AssetKind, id, owner)) retiredKeys.add(key);
  }
  const candidates = [...assets.values()].filter(asset => !retiredKeys.has(assetKey(asset))).map(asset => {
    const footstep = asset.kind === "texture" ? footstepRef(asset.id) : undefined;
    return {
      ...asset,
      paths: [...asset.files.keys()].filter(file => file.startsWith("public/")),
      refs: [...(asset.refs ?? []), ...(footstep ? [footstep] : [])],
    };
  });
  const closure = releaseClosure({
    world, startMap: WORLDS[world].startMap, maps, assets: candidates, story: storyFiles.map(read), keepAll,
  });
  // A pulled override can point at shared content that was not bundled (retired, or never
  // loaded). These refs are dropped by the closure, so list them for the release report.
  const included = [...closure.assets.values()];
  const content = {
    actors: included.filter(asset => asset.kind === "actor").map(({ id, data }) => ({
      id, type: { attachments: readActorAppearance(overlays.actors[id]?.appearance)?.attachments ??
        readActorAttachments(object(data).attachments) },
    })),
    props: Object.keys(overlays.props).flatMap(id => {
      const prop = assets.get("prop:" + id)?.prop;
      return prop && closure.assets.has("prop:" + id) ? [{ id, type: prop }] : [];
    }),
    dialogues: included.filter(asset => asset.kind === "dialogue").map(asset =>
      ({ id: asset.id, dialogue: parseTwee(String(asset.data ?? ""), asset.id).dialogue })),
    shops: included.filter(asset => asset.kind === "shop").flatMap(asset => {
      const shop = parseShop(asset.data, asset.id);
      return shop ? [shop] : [];
    }),
    stories: included.filter(asset => asset.kind === "story").map(asset =>
      ({ id: asset.id, twee: String(asset.data ?? "") })),
    tunings: Object.entries(overlays.textures).flatMap(([id, entry]) =>
      entry.tuning && closure.assets.has("texture:" + id) ? [{ id, tuning: entry.tuning }] : []),
  };
  const missing = missingOverrideReferences(content, ref =>
    closure.assets.has(assetKey(ref)) ||
    (ref.kind === "portrait" && closure.assets.has("image:" + ref.id)) ||
    (ref.kind === "image" && closure.assets.has("portrait:" + ref.id)));
  if (missing.length) {
    console.warn(`Missing shared asset references in the ${world} release: ${missing.map(ref => `${ref.kind} ${ref.id} (${ref.from})`).join(", ")}`);
  }
  const report: Record<string, ReportKind> = Object.create(null);
  function count(kind: string, id: string, kept: boolean, bytes: number) {
    const row = report[kind] ??= { included: { count: 0, bytes: 0 }, dropped: { count: 0, bytes: 0 }, droppedIds: [] };
    const tally = kept ? row.included : row.dropped;
    tally.count++;
    tally.bytes += bytes;
    if (!kept) row.droppedIds.push(id);
  }
  for (const map of maps) {
    const kept = map.world === world && closure.maps.has(map.id);
    if (kept && map.changed) write(map.file, map.data);
    count("map", map.id, kept, fs.statSync(full(map.file)).size);
    if (!kept) remove(map.file);
  }
  for (const file of storyFiles) {
    count("story", path.basename(file, ".twee"), true, fs.statSync(full(file)).size);
    if (!kept) remove(file);
  }
  function filter(entries: unknown, kind: string) {
    return Object.fromEntries(Object.entries(object(entries)).filter(([id]) => !retiredKeys.has(assetKey({ kind, id })) && closure.assets.has(assetKey({ kind, id }))));
  }
  const keptTextures = filter(textures, "texture");
  for (const [id, metadata] of Object.entries(keptTextures)) {
    if (closure.depth.has("texture:" + id)) continue;
    const files = readBundleFiles(object(metadata).files);
    delete files.depth;
    keptTextures[id] = { ...object(metadata), files };
  }
  const rewritten = {
    ...catalog,
    ...(builtinSnapshot ? { builtinTextures: {
      indexRev: builtinSnapshot.indexRev,
      textures: filter(builtinOverlays, "texture"),
      images: Object.fromEntries(Object.entries(overlays.images).filter(([id]) => closure.assets.has(assetKey(builtinImageRef(id, object(repoImages[id])))))),
      sounds: filter(overlays.sounds, "sound"),
      props: filter(overlays.props, "prop"),
      actors: filter(overlays.actors, "actor"),
    } } : {}),
    maps: { [world]: Object.fromEntries(Object.entries(object(revisions[world])).filter(([id]) => closure.maps.has(id))) },
    textures: keptTextures,
    images: filter(images, "image"),
    sounds: filter(sounds, "sound"),
    definitions: Object.fromEntries(Object.entries(definitions).map(([kind, entries]) => [kind, filter(entries, kind)])),
    dialogues: filter(catalog.dialogues, "dialogue"),
    stories: { [world]: filter(object(catalog.stories)[world], "story") },
    shops: filter(catalog.shops, "shop"),
  };
  write(catalogFile, rewritten);
  write(repoImagesFile, Object.fromEntries(Object.entries(repoImages).filter(([id, image]) =>
    closure.assets.has(assetKey(builtinImageRef(id, object(image)))))));
  for (const [key, asset] of assets) {
    const kept = !retiredKeys.has(key) && closure.assets.has(key);
    let bytes = asset.metadataBytes;
    for (const [file, current] of asset.files) {
      const size = fs.statSync(full(file)).size;
      const isDepth = isDepthFile(file);
      const bundledOverride = file.startsWith("public/builtin/");
      const fileKept = kept && (bundledOverride ? current
        : keepAll || (current && (!isDepth || asset.kind === "decal" || closure.depth.has(key) || (asset.kind === "image" && object(images[asset.id]).hasDepth === true))));
      if (isDepth) count("depth", file, fileKept, size);
      else if (fileKept === kept) bytes += size;
      else count("staleFile", file, false, size);
      if (!fileKept) remove(file);
    }
    count(asset.kind, asset.id, kept, bytes);
  }
  for (const [kind, dir] of [["sky", "skies"], ["particle", "particles"], ["decal", "decals"]]) {
    const file = `public/${dir}/index.json`;
    if (!fs.existsSync(full(file))) continue;
    const manifest = json(file);
    write(file, Array.isArray(manifest) ? names(manifest).filter(id => closure.assets.has(kind + ":" + id)) : filter(manifest, kind));
  }
  // Vite copies empty public directories too. Remove them after pruning files.
  const dirs = fs.readdirSync(full("public"), { recursive: true, withFileTypes: true });
  for (const dir of dirs.filter(entry => entry.isDirectory()).reverse()) {
    const name = path.join(dir.parentPath, dir.name);
    if (!fs.readdirSync(name).length) fs.rmdirSync(name);
  }
  for (const [kind, file] of [["texture", "src/render/textureTuning.json"], ["actor", "src/game/actorSizes.json"]]) {
    write(file, filter(json(file), kind));
  }
  restrictReleaseRegistries(stage, builtin, closure, textures);
  return {
    world, keepAll, maps: rewritten.maps[world],
    includedMaps: [...closure.maps.values()].map(({ id, rev, why }) => ({ id, rev, why })),
    sounds: Object.fromEntries(Object.entries(rewritten.sounds).map(([id, value]) => [id, object(value).rev])),
    assets: report,
    missing: missing.map(({ kind, id, from }) => ({ kind, id, from })),
  };
}

function propExtras(prop: object) {
  const { texture, textureB, side, top, door, inside, views, attachments, ...extras } = object(prop);
  return extras;
}

function mapResources(data: Record<string, unknown>, known: Set<string>): Ref[] {
  const refs: Ref[] = [];
  const own = object(data.textures);
  const has = (slot: string) => typeof own[slot] === "string" && known.has(own[slot]);
  const defaultTex = (slot: string, id: string) => { if (!has(slot)) refs.push(texture(id)); };
  defaultTex("wall", "wall4");
  if (!has("wall")) defaultTex("accent", "wall5");
  defaultTex("floor", "floor1");
  defaultTex("ceiling", "ceiling1");
  if (names(data.layout).some(row => row.includes("D")) || Array.isArray(data.doors) && data.doors.length) {
    defaultTex("doorFrame", "doorframe1");
    if (names(data.layout).some(row => row.includes("D")) || (Array.isArray(data.doors) && data.doors.some(door => object(door).kind !== "lift"))) defaultTex("door", "door1");
    if (Array.isArray(data.doors) && data.doors.some(door => object(door).kind === "lift")) defaultTex("liftDoor", "liftdoor1");
  }
  if (Array.isArray(data.smokes) && data.smokes.length) {
    refs.push(texture("smoke1", false));
    if (data.smokes.some(smoke => object(smoke).effect === "petals" && !object(smoke).sprite)) refs.push({ kind: "particle", id: "petal1.png" });
  }
  if (Array.isArray(data.props)) {
    if (data.props.some(prop => object(prop).prop === "puddle_prop")) refs.push({ kind: "decal", id: "puddle_large" });
    if (data.props.some(prop => object(prop).prop === "crate1" && !object(prop).loot)) refs.push({ kind: "lootTable", id: "vault" });
    // a floor plate's own face (an uploaded picture: without it the plate is a bare slab)
    for (const prop of data.props) {
      const face = object(object(prop).operable).texture;
      if (typeof face === "string") refs.push({ kind: "image", id: face, depth: true });
    }
    // a floor plate's own face (an uploaded picture: without it the plate is a bare slab)
    for (const prop of data.props) {
      const face = object(object(prop).operable).texture;
      if (typeof face === "string") refs.push({ kind: "image", id: face, depth: true });
    }
  }
  return refs;
}
