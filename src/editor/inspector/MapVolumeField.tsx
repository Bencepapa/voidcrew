import { DEFAULT_EFFECTS_VOLUME, DEFAULT_MUSIC_VOLUME, MAP_AUDIO_LIMITS } from "../../game/mapAudio";
import { t } from "../../i18n";
import { searchAnchor } from "../../search/searchAnchor";
import type { EditorBarProps } from "../EditorBar";
import { OptionalNumber } from "./parts";

type Props = Pick<EditorBarProps, "mapLook" | "onMapLook"> & { bus: "effectsVolume" | "musicVolume" };

export function MapVolumeField({ bus, mapLook, onMapLook }: Props) {
  const effects = bus === "effectsVolume";
  const anchor = effects ? searchAnchor("setting.audio.effectsVolume") : searchAnchor("setting.audio.musicVolume");
  return <div {...anchor} tabIndex={-1}>
    <OptionalNumber
      label={t(effects ? "inspector.audioEffectsVolume" : "inspector.audioMusicVolume")}
      title={t(effects ? "inspector.audioEffectsVolumeHint" : "inspector.audioMusicVolumeHint")}
      value={mapLook.audio?.[bus]}
      {...MAP_AUDIO_LIMITS}
      step={0.05}
      defaultValue={effects ? DEFAULT_EFFECTS_VOLUME : DEFAULT_MUSIC_VOLUME}
      onChange={value => {
        const audio = { ...mapLook.audio, [bus]: value };
        if (value === undefined) delete audio[bus];
        onMapLook({ audio: Object.keys(audio).length ? audio : undefined }, bus);
      }}
    />
  </div>;
}
