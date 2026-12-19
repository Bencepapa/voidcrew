import { assetIsRetired, subscribeAssetRetirements } from "./assetRetirements";
import { useSyncExternalStore } from "react";
import { isSharedPropId, PROP_TYPES, type EditableProp } from "../game/props";
import { propAttachmentAssetRefs } from "../game/builtinPropAppearance";
import { ITEM_TYPES } from "../game/items";
import { isSharedTextureId } from "../game/mapSharedRefs";
import { readPropAttachments } from "../game/propAttachments";
import { readPerches } from "../game/perches";
import { prismInset, prismSides, prismWrap } from "../game/propPrism";
import { propShadowStrength } from "../game/propShadow";
import { MODEL_FILE, MODEL_MIME, modelYaw } from "../game/propModel";
import { readModelBytes } from "../render/viewport/propModelAsset";
import { dropDraftModel } from "./propModelStore";
import { bundledDefinitions } from "../game/sharedBuiltins";
import { definitionIdOk } from "../game/sharedContent";
import { assetInWorld, assetWorld, type WorldId } from "../game/worlds";
import { t } from "../i18n";
import { isTextureSetId, TEXTURE_SETS, textureFolder } from "../render/textureSets";
import { propOwnTextureId } from "./channelEditor";
import { sharedConfigured, sharedToken } from "./sharedAuth";
import { loadDefinitions, publishDefinition } from "./sharedDefinitions";
import { definitionRevisionOf, mergeDefinitionHeads, withDefinitionHead, type DefinitionHead } from "./sharedDefinitionRevisions";
import { textureStatus } from "./textureLibrary";
import { loadSharedTexturesById, patchSharedTexture, publishTextureRevision } from "./sharedTextures";
import { discardDraft, draftById, draftsReady, isPropTexture, newDraft } from "./textureDrafts";

export const PROP_SHAPES = ["panel", "billboard", "cross", "prism", "model"] as const;

export interface PropDraft {
  id: string;
  world: WorldId;
  definition: EditableProp;
}

const storageKey = "voidcrew:prop-drafts";
const texturePattern = /^[a-z0-9_-]+$/i;
const bound = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;

function readDefinition(raw: Partial<EditableProp> | null | undefined): EditableProp | undefined {
  if (!raw || !raw.kind || !PROP_SHAPES.includes(raw.kind) || !Array.isArray(raw.size) ||
      typeof raw.texture !== "string" || (raw.texture !== "" && !texturePattern.test(raw.texture))) return;
  const attachments = raw.kind === "billboard" ? readPropAttachments(raw.attachments) : undefined;
  const perches = readPerches(raw.perches, raw.kind === "billboard" ? "billboard" : "model");
  return {
    kind: raw.kind,
    ...(attachments === undefined ? {} : { attachments }),
    ...(perches === undefined ? {} : { perches }),
    name: typeof raw.name === "string" ? raw.name.slice(0, 100) : "",
    texture: raw.texture,
    size: [bound(raw.size[0], .05, 8, .6), bound(raw.size[1], .05, 8, .6), bound(raw.size[2], .01, 8, .15)],
    elevation: bound(raw.elevation, 0, 8, 0),
    ...(raw.shadow === undefined ? {} : { shadow: propShadowStrength(raw.shadow) }),
    relief: bound(raw.relief, 0, 3, 1),
    blocks: raw.blocks === true,
    ...(raw.noShadow === true ? { noShadow: true } : {}),
    wall: raw.wall === true,
    ...(raw.kind === "model" ? {
      texture: "",
      model: typeof raw.model === "string" ? raw.model : "",
      yaw: modelYaw(raw.yaw),
    } : {}),
    ...(raw.kind === "prism" ? {
      sides: prismSides(raw.sides),
      inset: prismInset(raw.inset),
      wrap: prismWrap(raw.wrap),
      textureB: typeof raw.textureB === "string" && texturePattern.test(raw.textureB) ? raw.textureB : undefined,
    } : {}),
  };
}

function readDrafts(): PropDraft[] {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "[]") as PropDraft[];
    return saved.flatMap(draft => {
      const definition = readDefinition(draft?.definition);
      return definition && typeof draft.id === "string" && isSharedPropId(draft.id) &&
        (draft.world === "scifi" || draft.world === "fantasy") && draft.id.startsWith(draft.world + "_")
        ? [{ ...draft, definition }] : [];
    });
  } catch {
    return [];
  }
}

let drafts = readDrafts();
const listeners = new Set<() => void>();
const registryListeners = new Set<(ids: ReadonlySet<string>) => void>();
let catalogueVersion = 0;
const installed = new Map<WorldId, Map<string, DefinitionHead<EditableProp>>>();
const knownRevision = (world: WorldId) => (id: string) => installed.get(world)?.get(id)?.rev ?? 0;
const loads = new Map<WorldId, number>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export const getPropDrafts = () => drafts;
export const usePropDrafts = () => useSyncExternalStore(subscribe, getPropDrafts);
export const useSharedPropVersion = () => useSyncExternalStore(subscribe, () => catalogueVersion);

export function savePropDraft(draft: PropDraft) {
  const next = drafts.some(row => row.id === draft.id)
    ? drafts.map(row => row.id === draft.id ? draft : row)
    : [...drafts, draft];
  localStorage.setItem(storageKey, JSON.stringify(next));
  drafts = next;
  for (const listener of listeners) listener();
}

export function createPropDraft(world: WorldId, kind: EditableProp["kind"], texture = "") {
  const draft: PropDraft = {
    id: `${world}_prop_${crypto.randomUUID()}`,
    world,
    definition: { name: "", kind, texture: kind === "model" ? "" : texture, size: [.6, .6, kind === "prism" ? .6 : .15], elevation: 0, relief: 1, wall: false, blocks: false },
  };
  savePropDraft(draft);
  return draft;
}

// Give the prop's private texture a stable ID across reloads and partial publishes.
export const propTextureId = propOwnTextureId;

export function reviseSharedProp(id: string) {
  const world = assetWorld(id);
  const definition = installed.get(world)?.get(id)?.definition;
  if (definition && !drafts.some(draft => draft.id === id)) savePropDraft({ id, world, definition });
}

/** The draft says what is already published (made by only opening the prop's editor). */
export const publishedPropDefinition = (draft: PropDraft) => installed.get(draft.world)?.get(draft.id)?.definition;

export async function attachPropTexture(draft: PropDraft) {
  await draftsReady;
  if (!drafts.some(row => row.id === draft.id)) return;
  const id = propTextureId(draft.id);
  if (!draftById(id) && !isTextureSetId(id)) {
    await newDraft(draft.world, draft.definition.name || t("assetManager.propDraft.ownTexture"), {
      uuid: draft.id.slice((draft.world + "_prop_").length), kinds: ["propFace"],
    });
  }
  const latest = drafts.find(row => row.id === draft.id);
  if (latest) savePropDraft({ ...latest, definition: { ...latest.definition, texture: id } });
}

export async function discardPropDraft(id: string) {
  await draftsReady;
  const texture = draftById(propTextureId(id));
  if (texture) await discardDraft(texture.uuid, true);
  const model = drafts.find(row => row.id === id)?.definition;
  if (model?.kind === "model" && model.model) await dropDraftModel(model.model);
  const next = drafts.filter(row => row.id !== id);
  localStorage.setItem(storageKey, JSON.stringify(next));
  drafts = next;
  for (const listener of listeners) listener();
}

export function propTextures(world: WorldId) {
  const sets = Object.entries(TEXTURE_SETS).filter(([id, paths]) => id !== "sky" && assetInWorld(id, world) &&
    textureStatus(id) !== "new" && !(id.startsWith(world + "_shared_") && isPropTexture([paths.kind].flat())));
  const options = new Map(sets.map(([id, paths]) => [id, { label: paths.label, diffuse: paths.diffuse }]));
  for (const [id, prop] of Object.entries(PROP_TYPES)) {
    if (isSharedPropId(id) || !PROP_SHAPES.some(kind => prop.kind === kind) ||
        !("texture" in prop) || !prop.texture || !assetInWorld(id, world) || options.has(prop.texture)) continue;
    options.set(prop.texture, { label: prop.texture, diffuse: textureFolder(prop.texture).diffuse });
  }
  return options;
}

export function onSharedPropsChanged(listener: (ids: ReadonlySet<string>) => void) {
  registryListeners.add(listener);
  return () => { registryListeners.delete(listener); };
}

function install(world: WorldId, next: Map<string, DefinitionHead<EditableProp>>) {
  next = new Map([...next].filter(([id]) => !assetIsRetired({ kind: "prop", world, id })));
  const before = installed.get(world) ?? new Map();
  const changed = new Set<string>();
  for (const id of before.keys()) {
    if (next.has(id)) continue;
    delete PROP_TYPES[id];
    changed.add(id);
  }
  for (const [id, head] of next) {
    if (before.get(id) === head) continue;
    PROP_TYPES[id] = head.definition;
    changed.add(id);
  }
  installed.set(world, next);
  notifyPropsChanged(changed);
}

export function notifyPropsChanged(changed: ReadonlySet<string>, quiet = false) {
  if (!changed.size) return;
  catalogueVersion++;
  for (const listener of listeners) listener();
  if (!quiet) for (const listener of registryListeners) listener(changed);
}

const usable = (raw: unknown) => {
  const definition = readDefinition(raw as Partial<EditableProp>);
  return definition?.name?.trim() && (definition.kind === "model" ? definition.model : definition.texture) ? definition : undefined;
};

// The props `npm run pull:shared` put into the release; the store's newer ones replace them by id.
// (a model is named by its file in the revision's folder: the installed definition holds the whole address)
const readSharedProp = (raw: unknown, base: string) => {
  const head = withDefinitionHead(usable)(raw, base);
  if (head?.definition.kind === "model") head.definition = { ...head.definition, model: base + MODEL_FILE };
  return head;
};

function bundledProps(world: WorldId) {
  const rows = Object.entries(bundledDefinitions.prop).flatMap(([id, { definition, rev }]) => {
    const prop = definitionIdOk(world, "prop", id) ? usable(definition) : undefined;
    return prop ? [[id, { definition: prop, rev }] as const] : [];
  });
  return new Map(rows);
}

export function installBundledProps() {
  for (const world of ["scifi", "fantasy"] as const) {
    const rows = bundledProps(world);
    if (rows.size) install(world, rows);
  }
}

export async function loadSharedProps(world: WorldId, init?: RequestInit) {
  if (!sharedConfigured) return;
  const version = (loads.get(world) ?? 0) + 1;
  loads.set(world, version);
  const definitions = await loadDefinitions(world, "prop", readSharedProp, init, undefined, knownRevision(world));
  if (init?.signal?.aborted || loads.get(world) !== version) return;
  install(world, mergeDefinitionHeads(installed.get(world), definitions));
}

// Just these props (asset ids of one world), by their own folders: what a map references, for a guest.
// Adds to what is installed; the other props of the store stay unknown.
export async function loadSharedPropsById(world: WorldId, ids: ReadonlySet<string>, init?: RequestInit) {
  if (!sharedConfigured || !ids.size) return;
  const definitions = await loadDefinitions(world, "prop", readSharedProp, init, ids, knownRevision(world));
  if (init?.signal?.aborted) return;
  install(world, mergeDefinitionHeads(installed.get(world), definitions));
}

subscribeAssetRetirements(() => {
  for (const [world, entries] of installed) install(world, entries);
});

export async function publishProp(draft: PropDraft) {
  const definition = readDefinition(draft.definition);
  if (!definition?.name?.trim()) throw new Error(t("assetManager.propDraft.needName"));
  if (!sharedToken()) throw new Error(t("assetManager.err.signInFirst"));
  definition.name = definition.name.trim();
  if (definition.kind === "prism" && definition.textureB && !propTextures(draft.world).has(definition.textureB)) {
    throw new Error(t("assetManager.propDraft.needTextureB"));
  }
  if (definition.kind === "billboard") {
    const refs = propAttachmentAssetRefs(definition.attachments);
    const textures = refs.some(ref => ref.kind === "texture") ? propTextures(draft.world) : undefined;
    for (const { kind, id } of refs) {
      const available = kind === "texture"
        ? textures?.has(id) || (isSharedTextureId(id) && assetInWorld(id, draft.world) && isTextureSetId(id))
        : Object.hasOwn(ITEM_TYPES, id);
      if (!available) throw new Error(t("assetManager.attachments.missingRef", { id }));
    }
  }
  if (definition.kind === "model") {
    if (!definition.model) throw new Error(t("assetManager.propDraft.needModel"));
  } else if (definition.texture === propTextureId(draft.id)) {
    await draftsReady;
    const texture = draftById(definition.texture);
    if (texture) {
      if (!texture.maps.diffuse.blob) throw new Error(t("assetManager.required"));
      const published = await publishTextureRevision({ ...texture, name: definition.name }, (d, theirs) =>
        window.confirm(t("assetManager.conflict", { name: definition.name!, theirs, mine: d.baseRev })));
      if (!published) return;
      patchSharedTexture(published);
      await discardDraft(texture.uuid);
    } else {
      if (!isTextureSetId(definition.texture)) await loadSharedTexturesById([definition.texture]);
      if (!isTextureSetId(definition.texture)) throw new Error(t("assetManager.propDraft.needTexture"));
    }
  } else if (!propTextures(draft.world).has(definition.texture)) {
    throw new Error(t("assetManager.propDraft.needTexture"));
  }
  // (each revision carries its own copy of the model, also when only the definition changed)
  const files = definition.kind === "model"
    ? [{ name: MODEL_FILE, blob: new Blob([await readModelBytes(definition.model!)], { type: MODEL_MIME }) }] : [];
  const base = await publishDefinition(draft.world, "prop", draft.id,
    definition.kind === "model" ? { ...definition, model: MODEL_FILE } : definition, files);
  loads.set(draft.world, (loads.get(draft.world) ?? 0) + 1);
  install(draft.world, mergeDefinitionHeads(installed.get(draft.world), new Map([[draft.id, {
    definition: definition.kind === "model" ? { ...definition, model: base + MODEL_FILE } : definition,
    rev: definitionRevisionOf(base),
  }]])));
  await discardPropDraft(draft.id);
}
