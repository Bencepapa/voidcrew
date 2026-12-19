import { useState } from "react";
import { inspectGlb, MODEL_MAX_TEXTURE, type ModelProblem } from "../game/propModel";
import { t } from "../i18n";
import type { EditableProp } from "../game/props";
import { searchAnchor } from "../search/searchAnchor";
import { materialTextures, parseModel, readModelBytes } from "../render/viewport/propModelAsset";
import { dropDraftModel, saveDraftModel } from "./propModelStore";
import { NumberField } from "./NumberField";
import { errorText } from "./TexturePanel";

type Model = Extract<EditableProp, { kind: "model" }>;

const round = (value: number) => Math.max(0.05, Math.min(8, Math.round(value * 100) / 100));

/** The GLB of a model prop: the file, and which way it faces. */
export function PropModelFields({ definition, edit, readOnly, onError }: {
  definition: Model;
  edit: (patch: Partial<Model>) => void;
  readOnly?: boolean;
  onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState("");
  const fail = (problem: ModelProblem) => onError(t(`assetManager.propModel.${problem}`));

  async function choose(file: File) {
    setBusy(true);
    onError("");
    try {
      const data = await file.arrayBuffer();
      const checked = inspectGlb(data);
      if ("problem" in checked) return fail(checked.problem);
      const scene = await parseModel(data);
      const three = await import("three");
      let tooLarge = false;
      scene.traverse((object) => {
        const material = (object as InstanceType<typeof three.Mesh>).material;
        for (const entry of Array.isArray(material) ? material : material ? [material] : []) {
          for (const texture of materialTextures(entry)) {
            const image = texture.image as { width?: number; height?: number } | undefined;
            if (Math.max(image?.width ?? 0, image?.height ?? 0) > MODEL_MAX_TEXTURE) tooLarge = true;
          }
        }
      });
      if (tooLarge) return fail("textureSize");
      // (the box takes the model's proportions at the height already set)
      const bounds = new three.Box3().setFromObject(scene).getSize(new three.Vector3());
      const height = definition.size[1];
      const size: Model["size"] = bounds.y > 0
        ? [round(bounds.x * height / bounds.y), height, round(bounds.z * height / bounds.y)] : definition.size;
      const old = definition.model;
      edit({ model: await saveDraftModel(data), size });
      if (old) void dropDraftModel(old);
      setInfo(t("assetManager.propModel.info", {
        triangles: checked.info.triangles, materials: checked.info.materials, kb: Math.ceil(checked.info.bytes / 1024),
      }));
    } catch (error) {
      onError(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    try {
      const url = URL.createObjectURL(new Blob([await readModelBytes(definition.model ?? "")], { type: "model/gltf-binary" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `${definition.name || "prop"}.glb`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (error) { onError(errorText(error)); }
  }

  return <>
    <label {...searchAnchor("assetManager.prop.model")}>{t("assetManager.propModel.file")}
      <input type="file" accept=".glb,model/gltf-binary" disabled={readOnly || busy} className="w-full text-xs" onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void choose(file);
      }}/>
    </label>
    <p className="text-xs text-neutral-400">{busy ? t("assetManager.image.working")
      : info || t(definition.model ? "assetManager.propModel.ready" : "assetManager.propModel.limits")}</p>
    {definition.model && <button type="button" className="self-start text-xs underline" onClick={() => void download()}>{t("assetManager.propModel.download")}</button>}
    <NumberField disabled={readOnly} anchor={searchAnchor("assetManager.prop.yaw")} label={t("assetManager.propModel.yaw")} value={definition.yaw ?? 0}
      min={0} max={359} step={15} defaultValue={0} onChange={yaw => edit({ yaw })}/>
  </>;
}
