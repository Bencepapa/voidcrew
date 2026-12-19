import { useState } from "react";
import type { DoorType } from "../game/doorTypes";
import { t } from "../i18n";
import { checkModelFile } from "./checkModelFile";
import { dropDraftModel, saveDraftModel } from "./propModelStore";
import { errorText } from "./TexturePanel";

/** The GLB that stands in for a door type's relief frame. */
export function DoorModelFields({ door, edit, readOnly, onError }: {
  door: DoorType;
  edit: (patch: Partial<DoorType>) => void;
  readOnly?: boolean;
  onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);

  async function choose(file: File) {
    setBusy(true);
    onError("");
    try {
      const data = await file.arrayBuffer();
      const checked = await checkModelFile(data);
      if (checked.problem !== undefined) return onError(t(`assetManager.propModel.${checked.problem}`));
      const old = door.model;
      edit({ model: await saveDraftModel(data) });
      if (old) void dropDraftModel(old);
    } catch (error) {
      onError(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return <>
    <label>{t("assetManager.doorType.model")}
      <input type="file" accept=".glb,model/gltf-binary" disabled={readOnly || busy} className="w-full text-xs" onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void choose(file);
      }}/>
    </label>
    <p className="text-xs text-neutral-400">{busy ? t("assetManager.image.working")
      : t(door.model ? "assetManager.propModel.ready" : "assetManager.propModel.limits")}</p>
    {door.model && <button type="button" className="self-start text-xs underline" disabled={readOnly || busy} onClick={() => {
      void dropDraftModel(door.model!);
      edit({ model: undefined, openingWidth: undefined, openingHeight: undefined });
    }}>{t("assetManager.doorType.removeModel")}</button>}
  </>;
}
