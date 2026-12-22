import { useEffect, useState } from "react";
import { DOOR_OPENING, type DoorType } from "../game/doorTypes";
import { PROP_TYPES } from "../game/props";
import { assetInWorld, type WorldId } from "../game/worlds";
import { t } from "../i18n";
import { checkModelFile } from "./checkModelFile";
import { fitDoorModel, frameFromModel } from "./doorModelFit";
import { BUTTON, idle } from "./inspector/parts";
import { NumberField } from "./NumberField";
import { dropDraftModel, saveDraftModel } from "./propModelStore";
import { usePropDrafts } from "./sharedProps";
import { errorText } from "./TexturePanel";

/** The GLB that stands in for a door type's relief frame: a new file or a 3D prop's, its turn, and its doorway. */
export function DoorModelFields({ door, world, edit, readOnly, onError }: {
  door: DoorType;
  world: WorldId;
  edit: (patch: Partial<DoorType>) => void;
  readOnly?: boolean;
  onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<boolean>();
  const drafts = usePropDrafts();
  const { model, modelYaw = 0 } = door;

  // whether the model as it stands now has a doorway at all
  useEffect(() => {
    setFound(undefined);
    if (!model) return;
    let gone = false;
    fitDoorModel(model, [modelYaw]).then(fit => { if (!gone) setFound(fit.found); }).catch(() => {});
    return () => { gone = true; };
  }, [model, modelYaw]);

  const models = new Map(Object.entries(PROP_TYPES).flatMap(([id, type]) =>
    type.kind === "model" && type.model && assetInWorld(id, world) ? [[id, { name: (type as { name?: string }).name || id, model: type.model }]] : []));
  for (const { id, world: own, definition } of drafts) {
    if (own === world && definition.kind === "model" && definition.model) models.set(id, { name: definition.name || t("assetManager.untitled"), model: definition.model });
  }

  async function take(make: () => Promise<Partial<DoorType> | undefined>) {
    setBusy(true);
    onError("");
    try {
      const patch = await make();
      if (!patch) return;
      edit(patch);
      if (model) void dropDraftModel(model);
    } catch (error) {
      onError(errorText(error));
    } finally {
      setBusy(false);
    }
  }
  const choose = (file: File) => take(async () => {
    const data = await file.arrayBuffer();
    const checked = await checkModelFile(data);
    if (checked.problem !== undefined) return void onError(t(`assetManager.propModel.${checked.problem}`));
    const next = await saveDraftModel(data);
    return { model: next, ...(await fitDoorModel(next)).fit };
  });
  async function measure() {
    if (!model) return;
    try {
      const measured = await fitDoorModel(model, [modelYaw]);
      setFound(measured.found);
      if (measured.found) edit(measured.fit);
    } catch (error) { onError(errorText(error)); }
  }

  return <>
    <label>{t(model ? "assetManager.doorType.modelReplace" : "assetManager.doorType.modelUpload")}
      <input type="file" accept=".glb,model/gltf-binary" disabled={readOnly || busy} className="w-full text-xs" onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void choose(file);
      }}/>
    </label>
    {models.size > 0 && <label>{t("assetManager.doorType.modelFromProp")}
      <select className="block w-full min-w-0 rounded border border-neutral-600 bg-neutral-900 px-2 py-1" value="" disabled={readOnly || busy} onChange={event => {
        const source = models.get(event.target.value);
        if (source) void take(() => frameFromModel(source.model));
      }}>
        <option value="">{t("assetManager.doorType.modelPick")}</option>
        {[...models].map(([id, { name }]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>}
    <p className="text-xs text-neutral-400">{t(busy ? "assetManager.image.working" : "assetManager.doorType.modelHint")}</p>
    {model && <>
      <p role="status" className={`text-xs ${found === false ? "text-yellow-300" : "text-neutral-400"}`}>
        {found === undefined ? "" : t(found ? "assetManager.doorType.openingFound" : "assetManager.doorType.openingMissing")}</p>
      <NumberField label={t("assetManager.doorType.modelYaw")} value={modelYaw} min={0} max={270} step={90} defaultValue={0} unit="°"
        onChange={yaw => edit({ modelYaw: yaw || undefined })}/>
      <NumberField label={t("assetManager.doorType.openingWidth")} value={door.openingWidth ?? DOOR_OPENING.width}
        min={DOOR_OPENING.min} max={DOOR_OPENING.max} step={0.01} defaultValue={DOOR_OPENING.width} onChange={openingWidth => edit({ openingWidth })}/>
      <NumberField label={t("assetManager.doorType.openingHeight")} value={door.openingHeight ?? DOOR_OPENING.height}
        min={DOOR_OPENING.min} max={DOOR_OPENING.max} step={0.01} defaultValue={DOOR_OPENING.height} onChange={openingHeight => edit({ openingHeight })}/>
      <button type="button" className={`${BUTTON} ${idle} self-start`} disabled={readOnly || busy || found === false} onClick={() => void measure()}>{t("assetManager.doorType.measureOpening")}</button>
    </>}
  </>;
}
