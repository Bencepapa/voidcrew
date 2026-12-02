import { useContext } from "react";
import type { SurfaceAlpha } from "../../game/surfaceAlpha";
import { t } from "../../i18n";
import { NumberField } from "../NumberField";
import { CommitContext } from "./parts";

export function SurfaceAlphaFields({ value, onChange }: { value: SurfaceAlpha; onChange: (patch: SurfaceAlpha) => void }) {
  const commit = useContext(CommitContext);
  return <>
    <label>
      <input type="checkbox" role="switch" checked={!!value.alphaBlend} onChange={event => {
        onChange({ alphaBlend: event.target.checked || undefined });
        commit();
      }} />
      {t("editorBar.alphaBlend")}
    </label>
    <NumberField label={t("editorBar.opacity")} value={value.opacity ?? 1} min={0} max={1} step={0.01}
      slider disabled={!value.alphaBlend} defaultValue={1} onChange={opacity => onChange({ opacity: opacity === 1 ? undefined : opacity })}
      onCommit={commit} />
  </>;
}
