import { useContext } from "react";
import { t } from "../../i18n";
import { NumberField } from "../NumberField";
import { EDITOR_ROTATION_SHIFT_STEP } from "../rotationStep";
import { CommitContext } from "./parts";

export function RotationField({ value, onChange }: { value: number; onChange: (value: number | undefined) => void }) {
  const commit = useContext(CommitContext);
  return <NumberField label={t("editorBar.turn")} title={t("editorShell.scRotationField")}
    value={value} min={0} max={359} step={1} shiftStep={EDITOR_ROTATION_SHIFT_STEP}
    defaultValue={0} unit="°" slider onChange={angle => onChange(angle || undefined)} onCommit={commit} />;
}
