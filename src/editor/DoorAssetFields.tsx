import { PublishSlot } from "./publishSlot";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_SETTINGS, GameViewport } from "../components/GameViewport";
import { DOOR_MOTIONS, type DoorType } from "../game/doorTypes";
import { DoorModelFields } from "./DoorModelFields";
import { parseMap } from "../game/mapFormat";
import type { ReliefMode } from "../game/renderLook";
import { activeWorld, type WorldId } from "../game/worlds";
import { t } from "../i18n";
import { NumberField } from "./NumberField";
import { DoorSoundFields } from "./DoorSoundFields";
import { BUTTON, idle, KindChoice } from "./inspector/parts";
import { dropDraftModel } from "./propModelStore";
import { TexturePicker, textureOptions } from "./TexturePicker";
import { sharedConfigured, useSharedAuth } from "./sharedAuth";
import { doorTextureOptions, doorType, frameHasOpening, getDoorDrafts, publishDoor, saveDoorDraft, type DoorDraft } from "./sharedDoorTypes";
import { errorText, SignInPopover } from "./TexturePanel";
import { isEditable } from "./textureLibrary";

const field = "block w-full min-w-0 rounded border border-neutral-600 bg-neutral-900 px-2 py-1";
const front = { x: 2, y: 3 };
const rear = { x: 2, y: 1 };
const noDoorsOpen = new Set<string>();
const sampleDoorOpen = new Set(["2,2"]);
const sceneLayout = ["WWWWW", "W...W", "WWDWW", "W...W", "WWWWW"];

export function DoorAssemblyPreview({ door, world, reliefMode, reliefDepth, wallDetail }: {
  door: DoorType; world: WorldId; reliefMode: ReliefMode; reliefDepth: number; wallDetail: number;
}) {
  const [open, setOpen] = useState(false);
  const [back, setBack] = useState(false);
  const map = useMemo(() => ({
    ...parseMap("asset-door-preview", {
      name: "", deck: 0, layout: sceneLayout, start: { x: 2, y: 3, facing: "N" },
      ...(world === "fantasy" ? { textures: { wall: "fantasywall1", floor: "fantasyfloor1", ceiling: "fantasywall1" } } : {}),
      doors: [{ x: 2, y: 2, kind: "standard", facing: "S" }],
    }), world,
  }), [world]);
  const { leaf, frame, motion, hinge, swingTo, angle, model, modelYaw, openingWidth, openingHeight } = door;
  const preview = useMemo(() => ({ name: "", leaf, frame, motion, hinge, swingTo, angle, model, modelYaw, openingWidth, openingHeight }),
    [leaf, frame, motion, hinge, swingTo, angle, model, modelYaw, openingWidth, openingHeight]);
  const settings = useMemo(() => ({
    ...DEFAULT_SETTINGS, wallProfile: "flat" as const, reliefMode, reliefDepth, wallDetail,
    normalMaps: 1 as const, particleQuality: 0, fisheye: 0, pixelRatioCap: 1, decalsEnabled: false, headlamp: true,
  }), [reliefMode, reliefDepth, wallDetail]);
  return <div className="flex min-h-0 flex-1 flex-col gap-2">
    <div className="flex flex-wrap items-center gap-2">
      <span>{t("assetManager.doorType.assembly")}</span>
      <button type="button" className={`${BUTTON} ${idle}`} onClick={() => setOpen(value => !value)}>
        {t(open ? "assetManager.doorType.shut" : "assetManager.doorType.open")}
      </button>
      <button type="button" className={`${BUTTON} ${idle}`} aria-pressed={back} onClick={() => setBack(value => !value)}>
        {t("assetManager.doorType.reverseView")}
      </button>
    </div>
    <div className="relative min-h-64 flex-1 overflow-hidden rounded border border-neutral-800">
      <GameViewport map={map} doorPreview={preview} pos={back ? rear : front} dir={back ? "S" : "N"} elevation={0}
        openDoors={open ? sampleDoorOpen : noDoorsOpen} settings={settings}/>
    </div>
  </div>;
}

// (a door type owns no texture: its leaf's and frame's maps are edited in the Textures category, which this opens)
const OpenTexture = ({ id }: { id: string }) => isEditable(id) ? <button type="button" className="self-start text-xs underline"
  onClick={() => window.dispatchEvent(new CustomEvent("voidcrew:open-asset", { detail: { sample: "material", id } }))}>{t("assetManager.openTexture")}</button> : null;

const Step = ({ n, title, hint, children }: { n: number; title: string; hint?: string; children: ReactNode }) =>
  <section className="flex min-w-0 flex-col gap-2 border-t border-neutral-700 pt-2">
    <h3 className="font-semibold">{n}. {title}</h3>
    {hint && <p className="text-xs text-neutral-400">{hint}</p>}
    {children}
  </section>;

export function DoorAssetFields({ asset, editable, onError, onPlace }: {
  asset: DoorDraft; editable: boolean; onError: (message: string) => void; onPlace: () => void;
}) {
  const auth = useSharedAuth();
  const [busy, setBusy] = useState(false);
  const [signIn, setSignIn] = useState(false);
  const { definition, world, id } = asset;
  const textures = doorTextureOptions(world);
  // (the textures made for doors first: most of the others have no doorway)
  const isDoor = ([, { kind }]: typeof textures[number]) => [kind].flat().includes("door");
  const ids = [...textures.filter(isDoor), ...textures.filter(row => !isDoor(row))].map(([id]) => id);
  const { model, frame } = definition;
  // (a new draft is on no map until it is published)
  const published = !!doorType(id);
  // the frame's kind picked before its file is there
  const [wantsModel, setWantsModel] = useState(false);
  const framedByModel = !!model || wantsModel;
  const [frameOpen, setFrameOpen] = useState<boolean>();
  useEffect(() => {
    setFrameOpen(undefined);
    if (framedByModel) return;
    let gone = false;
    frameHasOpening(frame).then(open => { if (!gone) setFrameOpen(open); }).catch(() => {});
    return () => { gone = true; };
  }, [frame, framedByModel]);

  function edit(patch: Partial<DoorType>) {
    const latest = getDoorDrafts().find(draft => draft.id === id);
    if (!latest || busy || !editable) return;
    try { saveDoorDraft({ ...latest, definition: { ...latest.definition, ...patch } }); }
    catch (error) { onError(errorText(error)); }
  }

  async function publish() {
    const latest = getDoorDrafts().find(draft => draft.id === id);
    if (!latest || busy) return;
    setBusy(true);
    try { await publishDoor(latest); }
    catch (error) { onError(errorText(error)); }
    finally { setBusy(false); }
  }

  return <div className="flex flex-col gap-2 text-sm">
    <p className="text-xs text-neutral-300">{t("assetManager.doorType.intro")}</p>
    {!editable && <>
      <p className="text-xs text-neutral-300">{t("assetManager.doorType.editPublishedHint")}</p>
      <button type="button" className={`${BUTTON} ${idle} self-start`} onClick={() => {
        if (getDoorDrafts().some(draft => draft.id === id)) return;
        try { saveDoorDraft({ ...asset, definition: { ...definition } }); }
        catch (error) { onError(errorText(error)); }
      }}>{t("assetManager.doorType.editPublished")}</button>
    </>}
    <fieldset disabled={!editable || busy} className="flex min-w-0 flex-col gap-2">
      <Step n={1} title={t("assetManager.image.name")}>
        <input aria-label={t("assetManager.image.name")} className={field} value={definition.name} maxLength={100} placeholder={t("assetManager.doorType.namePlaceholder")} onChange={e => edit({ name: e.target.value })}/>
      </Step>
      <Step n={2} title={t("assetManager.doorType.stepFrame")} hint={t("assetManager.doorType.stepFrameHint")}>
        <KindChoice title={t("assetManager.doorType.stepFrame")} value={framedByModel ? "model" : "texture"} options={[
          { value: "texture", label: t("assetManager.doorType.frameTexture") }, { value: "model", label: t("assetManager.doorType.frameModel") },
        ]} onChange={kind => {
          if (kind === "model" || !model) return setWantsModel(kind === "model");
          if (!window.confirm(t("assetManager.doorType.dropModel"))) return;
          setWantsModel(false);
          void dropDraftModel(model);
          edit({ model: undefined, modelYaw: undefined, openingWidth: undefined, openingHeight: undefined });
        }}/>
        {framedByModel ? <DoorModelFields door={definition} world={world} edit={edit} readOnly={!editable || busy} onError={onError}/> : <>
        <TexturePicker value={definition.frame} options={textureOptions(ids)} onChange={frame => edit({ frame })}/>
        <OpenTexture id={definition.frame}/>
          {frameOpen === false && <p role="status" className="text-xs text-yellow-300">{t("assetManager.doorType.frameNoOpening")}</p>}
        </>}
      </Step>
      <Step n={3} title={t("assetManager.doorType.stepLeaf")} hint={t("assetManager.doorType.stepLeafHint")}>
        <TexturePicker value={definition.leaf} options={textureOptions(ids)} onChange={leaf => edit({ leaf })}/>
        <OpenTexture id={definition.leaf}/>
      </Step>
      <Step n={4} title={t("assetManager.doorType.motion")}>
      <label>
        <select aria-label={t("assetManager.doorType.motion")} className={field} value={definition.motion} onChange={e => edit({ motion: DOOR_MOTIONS[e.target.selectedIndex] })}>
          {DOOR_MOTIONS.map(motion => <option key={motion} value={motion}>{t(`assetManager.doorType.${motion}`)}</option>)}
        </select>
      </label>
      {definition.motion === "split" && <p className="text-xs text-neutral-400">{t("assetManager.doorType.splitHint")}</p>}
      {definition.motion === "swing" && <>
        <label>{t("assetManager.doorType.hinge")}
          <select className={field} value={definition.hinge} onChange={e => edit({ hinge: e.target.value === "right" ? "right" : "left" })}>
            <option value="left">{t("assetManager.doorType.left")}</option>
            <option value="right">{t("assetManager.doorType.right")}</option>
          </select>
        </label>
        <label>{t("assetManager.doorType.swingTo")}
          <select className={field} value={definition.swingTo} onChange={e => edit({ swingTo: e.target.value === "back" ? "back" : "front" })}>
            <option value="front">{t("assetManager.doorType.front")}</option>
            <option value="back">{t("assetManager.doorType.back")}</option>
          </select>
        </label>
        <NumberField label={t("assetManager.doorType.angle")} value={definition.angle} min={45} max={140} step={5} unit="°" defaultValue={90}
          onChange={angle => edit({ angle })}/>
      </>}
      </Step>
      <details>
        <summary className="cursor-pointer">{t("assetManager.doorType.sounds")}</summary>
        <DoorSoundFields sounds={definition.sounds} world={world} onChange={sounds => edit({ sounds })}/>
      </details>
    </fieldset>
    {editable && <div className="flex flex-wrap gap-1">
      <PublishSlot><button type="button" className={`${BUTTON} ${idle}`} disabled={busy || !definition.name.trim()} onClick={() => {
        if (!sharedConfigured) onError(t("assetManager.notConfigured"));
        else if (!auth.token) setSignIn(true);
        else void publish();
      }}>{t("assetManager.image.publish")}</button></PublishSlot>

    </div>}
    <Step n={5} title={t("assetManager.doorType.stepPlace")} hint={t(!published ? "assetManager.doorType.placeDraftHint" : world !== activeWorld() ? "assetManager.doorType.placeOtherWorld" : editable ? "assetManager.doorType.placeDraftOnMap" : "assetManager.doorType.placeHint")}>
      {published && world === activeWorld() && <button type="button" className={`${BUTTON} ${idle} self-start`} onClick={() => {
        window.dispatchEvent(new CustomEvent("voidcrew:place-door", { detail: id }));
        onPlace();
      }}>{t("assetManager.doorType.place")}</button>}
    </Step>
    <p className="text-xs text-neutral-400">{t(editable ? busy ? "assetManager.image.working" : "assetManager.image.statusDraft" : "assetManager.image.statusPublished")}</p>
    {signIn && <SignInPopover className="fixed left-1/2 top-24 z-30 -translate-x-1/2"
      onDone={() => { setSignIn(false); void publish(); }} onCancel={() => setSignIn(false)} onError={onError}/>}
  </div>;
}
