import { PublishSlot } from "./publishSlot";
import { toned } from "./groupTones";
import { useState, type RefObject } from "react";
import { PerchFields } from "./PerchFields";
import type { ModelPerchPreview } from "./modelPerchPreview";
import { DEFAULT_PROP_SHADOW } from "../game/propShadow";
import type { AttachmentContext } from "../game/mapEnvironment";
import { reshapePropPerches } from "../game/perches";
import { t } from "../i18n";
import type { EditableProp } from "../game/props";
import { searchAnchor } from "../search/searchAnchor";
import { NumberField } from "./NumberField";
import { PrismPropFields } from "./PrismPropFields";
import { PropModelFields } from "./PropModelFields";
import { createDoorFromModel } from "./doorModelFit";
import { PropAttachmentFields } from "./PropAttachmentFields";
import { sharedConfigured, useSharedAuth } from "./sharedAuth";
import { attachPropTexture, getPropDrafts, PROP_SHAPES, propTextureId, propTextures, publishProp, savePropDraft, type PropDraft } from "./sharedProps";
import { errorText, SignInPopover } from "./TexturePanel";
import { BUTTON, idle } from "./inspector/parts";

const sizeAnchors = {
  width: searchAnchor("assetManager.prop.width"),
  height: searchAnchor("assetManager.prop.height"),
  depth: searchAnchor("assetManager.prop.depth"),
};
const field = "w-full min-w-0 rounded border border-neutral-600 bg-neutral-900 px-2 py-1";

export function PropAssetFields({ draft, ownedReady, mapsBusy, onPublishing, onError, readOnly, attachmentContext, diffuse, modelPreview }: {
  draft: PropDraft;
  ownedReady: boolean;
  mapsBusy: boolean;
  readOnly?: boolean;
  attachmentContext: AttachmentContext;
  diffuse?: string;
  modelPreview?: RefObject<ModelPerchPreview | null>;
  onPublishing: (busy: boolean) => void;
  onError: (message: string) => void;
}) {
  const { definition } = draft;
  const auth = useSharedAuth();
  const [busy, setBusy] = useState(false);
  const [signIn, setSignIn] = useState(false);
  const textures = propTextures(draft.world);
  const own = propTextureId(draft.id);
  const usesOwnTexture = definition.texture === own;
  const current = () => getPropDrafts().find(row => row.id === draft.id);

  function edit(patch: Partial<EditableProp>) {
    const latest = current();
    if (!latest || busy) return;
    try { savePropDraft({ ...latest, definition: { ...latest.definition, ...patch } }); }
    catch (error) { onError(errorText(error)); }
  }

  async function publish() {
    const latest = current();
    if (!latest || busy) return;
    setBusy(true);
    onPublishing(true);
    onError("");
    try { await publishProp(latest); }
    catch (error) { onError(errorText(error)); }
    finally { setBusy(false); onPublishing(false); }
  }

  async function makeDoor(model: string) {
    setBusy(true);
    onError("");
    try {
      const id = await createDoorFromModel(draft.world, definition.name ?? "", model);
      window.dispatchEvent(new CustomEvent("voidcrew:open-asset", { detail: { sample: "door", id } }));
    } catch (error) { onError(errorText(error)); }
    finally { setBusy(false); }
  }

  async function useOwnTexture() {
    setBusy(true);
    onError("");
    try { await attachPropTexture(draft); }
    catch (error) { onError(errorText(error)); }
    finally { setBusy(false); }
  }

  function startPublish() {
    if (!sharedConfigured) { onError(t("assetManager.notConfigured")); return; }
    if (!auth.token) { setSignIn(true); return; }
    void publish();
  }

  return <details open {...toned("gold")} className="tone-boxed p-2">
    <summary className="cursor-pointer font-semibold">{t("assetManager.propDraft.fields")}</summary>
    <fieldset disabled={readOnly || busy || mapsBusy} className="mt-2 flex min-w-0 flex-col gap-2">
      <label>{t("assetManager.image.name")}
        <input {...searchAnchor("assetManager.prop.name")} className={field} value={definition.name ?? ""} maxLength={100} onChange={event => edit({ name: event.target.value })}/>
      </label>
      <label>{t("assetManager.propDraft.shape")}
        <select {...searchAnchor("assetManager.prop.shape")} className={field} value={definition.kind} onChange={event => {
          const kind = PROP_SHAPES[event.target.selectedIndex];
          const [width, height] = definition.size;
          const perches = (kind === "billboard") === (definition.kind === "billboard") ? definition.perches
            : reshapePropPerches(definition.perches, kind === "billboard" ? "billboard" : "model", width, height);
          edit({ kind, perches, ...(kind === "prism" ? { size: [width, height, width] } : {}),
            ...(kind === "model" || definition.kind === "model" ? { texture: "" } : {}) });
        }}>
          {PROP_SHAPES.map(kind => <option key={kind} value={kind}>{t(`assetManager.propDraft.${kind}`)}</option>)}
        </select>
      </label>
      {definition.kind === "model" && <PropModelFields definition={definition} edit={edit} readOnly={readOnly} onError={onError}/>}
      {definition.kind !== "model" && <label>{t("assetManager.propDraft.texture")}
        <select {...searchAnchor("assetManager.prop.texture")} className={field} value={definition.texture} onChange={event => {
          if (event.target.value === own) void useOwnTexture();
          else edit({ texture: event.target.value });
        }}>
          <option value="">{t("assetManager.propDraft.pickTexture")}</option>
          <option value={own}>{t("assetManager.propDraft.ownTexture")}</option>
          {definition.texture && !usesOwnTexture && !textures.has(definition.texture) && <option value={definition.texture}>{definition.texture}</option>}
          {[...textures].map(([id, texture]) => <option key={id} value={id}>{texture.label}</option>)}
        </select>
      </label>}
      {definition.kind === "prism" && <PrismPropFields definition={definition} textures={textures} edit={edit} field={field} readOnly={readOnly}/>}
      {(["width", "height", "depth"] as const).map((axis, index) =>
        <NumberField key={axis} disabled={readOnly} anchor={sizeAnchors[axis]} value={definition.size[index]} min={axis === "depth" ? .01 : .05} max={8} step={.01}
          label={t(`assetManager.propDraft.${axis}`)} onChange={value => {
            const size: EditableProp["size"] = [...definition.size];
            size[index] = value;
            edit({ size });
          }}/>)}
      <p className="text-xs text-neutral-400">{t("assetManager.propDraft.footprintHint")}</p>
      <NumberField disabled={readOnly} anchor={searchAnchor("assetManager.prop.elevation")} label={t("assetManager.propDraft.elevation")} value={definition.elevation ?? 0} min={0} max={8} step={.05}
        defaultValue={0} onChange={elevation => edit({ elevation })}/>
      <NumberField disabled={readOnly} anchor={searchAnchor("assetManager.prop.shadow")} label={t("assetManager.propDraft.shadow")} value={definition.shadow ?? DEFAULT_PROP_SHADOW} min={0} max={1} step={.05}
        defaultValue={DEFAULT_PROP_SHADOW} onChange={shadow => edit({ shadow })}/>
      {definition.kind !== "billboard" && definition.kind !== "prism" && definition.kind !== "model" && <NumberField disabled={readOnly} anchor={searchAnchor("assetManager.prop.relief")} label={t("assetManager.reliefDepth")} value={definition.relief ?? 1}
        min={0} max={3} step={.05} defaultValue={1} onChange={relief => edit({ relief })}/>}
      <label><input {...searchAnchor("assetManager.prop.noShadow")} type="checkbox" checked={definition.noShadow ?? false} onChange={event => edit({ noShadow: event.target.checked || undefined })}/> {t("assetManager.propDraft.noShadow")}</label>
      <label><input {...searchAnchor("assetManager.prop.wall")} type="checkbox" checked={definition.wall ?? false} onChange={event => edit({ wall: event.target.checked })}/> {t("assetManager.propDraft.wall")}</label>
      <label><input {...searchAnchor("assetManager.prop.blocks")} type="checkbox" checked={definition.blocks ?? false} onChange={event => edit({ blocks: event.target.checked })}/> {t("assetManager.propDraft.blocks")}</label>
      {!readOnly && <div className="flex flex-wrap gap-1">
        <PublishSlot><button type="button" className={`${BUTTON} ${idle}`} disabled={busy || mapsBusy || !definition.name?.trim() || !(definition.kind === "model" ? definition.model : usesOwnTexture ? ownedReady : textures.has(definition.texture))}
          onClick={startPublish}>{t("assetManager.image.publish")}</button></PublishSlot>

      </div>}
    </fieldset>
    {definition.kind === "model" && definition.model && <div className="mt-2 flex flex-col gap-1">
      <button type="button" {...searchAnchor("assetManager.prop.doorFrame")} className={`${BUTTON} ${idle} self-start`} disabled={busy} onClick={() => void makeDoor(definition.model!)}>{t("assetManager.doorType.fromProp")}</button>
      <p className="text-xs text-neutral-400">{t("assetManager.doorType.fromPropHint")}</p>
    </div>}
    {definition.kind === "billboard" && <PropAttachmentFields attachments={definition.attachments} world={draft.world}
      texture={definition.texture} image={diffuse} context={attachmentContext} disabled={readOnly || busy || mapsBusy}
      onChange={attachments => edit({ attachments })}/>}
    <PerchFields key={definition.kind === "billboard" ? "billboard" : "model"} source={definition.kind === "billboard" ? "billboard" : "model"}
      perches={definition.perches} image={diffuse} modelPreview={modelPreview} disabled={readOnly || busy || mapsBusy}
      onChange={perches => edit({ perches })}/>
    {!readOnly && <p className="mt-1 text-xs text-yellow-300">{t(busy ? "assetManager.image.working" : "assetManager.image.statusDraft")}</p>}
    {signIn && <SignInPopover className="fixed left-1/2 top-24 z-30 -translate-x-1/2"
      onDone={() => { setSignIn(false); void publish(); }} onCancel={() => setSignIn(false)} onError={onError}/>}
  </details>;
}
