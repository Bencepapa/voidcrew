import { useContext } from "react";
import { HORIZON_BAND_FIELDS, readHorizonBand, type HorizonBand } from "../../game/horizonBand";
import type { WorldId } from "../../game/worlds";
import { t, type Key } from "../../i18n";
import { useSharedImages } from "../../render/sharedImages";
import { NumberField } from "../NumberField";
import { TexturePicker } from "../TexturePicker";
import { CommitContext, KindChoice } from "./parts";

interface Props {
  world: WorldId;
  value?: HorizonBand;
  onChange: (value: HorizonBand | undefined, merge?: string) => void;
}

export function HorizonBandFields({ world, value, onChange }: Props) {
  const commit = useContext(CommitContext);
  const band = readHorizonBand(value);
  const images = useSharedImages().filter((image) => image.world === world && (image.type === "sky" || image.type === "portrait"));
  const options = [
    { value: "", label: t("editorBar.horizonBandNone") },
    ...images.map(({ id, name, url }) => ({ value: id, label: name, image: url })),
  ];
  const number = (key: keyof typeof HORIZON_BAND_FIELDS, label: Key) => band && (
    <NumberField
      {...HORIZON_BAND_FIELDS[key]}
      label={t(label)}
      value={band[key]}
      step={1}
      unit={key === "repeats" ? undefined : "°"}
      onChange={(v) => onChange({ ...band, [key]: v }, key)}
      onCommit={commit}
    />
  );
  return <div className="flex flex-col gap-1">
    <TexturePicker
      label={t("editorBar.horizonBand")}
      title={t("editorBar.horizonBandImageHint")}
      value={band?.image ?? ""}
      options={options}
      onChange={(image) => onChange(image ? { ...band, image } : undefined)}
    />
    {band && <>
      <KindChoice
        label={t("editorBar.horizonBandMode")}
        value={band.mode}
        options={[
          { value: "panorama", label: t("editorBar.horizonBandPanorama") },
          { value: "tiled", label: t("editorBar.horizonBandTiled") },
        ]}
        onChange={(mode) => onChange({ ...band, mode: mode === "tiled" ? "tiled" : "panorama" })}
      />
      {number("height", "editorBar.horizonBandHeight")}
      {number("offset", "editorBar.horizonBandOffset")}
      {band.mode === "tiled" ? number("repeats", "editorBar.horizonBandRepeats") : number("rotation", "editorBar.horizonBandRotation")}
      <p className="text-neutral-400">{t(band.mode === "tiled" ? "editorBar.horizonBandTileHint" : "editorBar.horizonBandPanoramaHint")}</p>
    </>}
  </div>;
}
