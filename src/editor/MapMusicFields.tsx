import { useEffect, useRef, useState } from "react";
import { Music2 } from "lucide-react";
import { t } from "../i18n";
import type { MapMusic } from "../game/mapMusic";
import type { WorldId } from "../game/worlds";
import { MAP_MUSIC_LIMITS } from "../game/mapMusic";
import { DEFAULT_MUSIC_VOLUME } from "../game/mapAudio";
import { SAMPLE_IDS, isSampleId, sampleSource } from "../audio/samples";
import { getMusicSettings } from "../audio/mapMusic";
import { createMusicOutput } from "../audio/musicOutput";
import { useSharedSounds } from "./sharedSounds";
import { searchAnchor } from "../search/searchAnchor";

// The map settings' "Music" row: one uploaded (shared) sound as the map's background music, or none. Music-category
// sounds come first; a built-in sample is listed too because a hand-written map may already use one. The preview plays
// the chosen sound with the listener's own music volume (the map's volume on top), without touching the map.
export function MapMusicFields({ value, world, onChange, mapVolume = DEFAULT_MUSIC_VOLUME }: {
  value?: MapMusic;
  mapVolume?: number;
  world: WorldId;
  onChange: (music: MapMusic | undefined) => void;
}) {
  const shared = useSharedSounds();
  const preview = useRef<ReturnType<typeof createMusicOutput> | null>(null);
  const [playing, setPlaying] = useState(false);
  const source = value ? sampleSource(value.sound, import.meta.env.BASE_URL) : undefined;

  const stopPreview = () => {
    preview.current?.dispose();
    preview.current = null;
    setPlaying(false);
  };
  useEffect(() => {
    preview.current?.dispose();
    preview.current = null;
    setPlaying(false);
    return () => {
      preview.current?.dispose();
      preview.current = null;
    };
  }, [value?.sound, source?.url]);

  const sharedOptions = shared
    .filter(sound => !isSampleId(sound.id) && (sound.id === value?.sound || (sound.world === world && sound.category !== "footstep")))
    .sort((a, b) => Number(b.category === "music") - Number(a.category === "music") || a.name.localeCompare(b.name));
  const known = isSampleId(value?.sound) || sharedOptions.some((sound) => sound.id === value?.sound);

  const choose = (sound: string) => {
    stopPreview();
    if (!sound) return onChange(undefined);
    onChange({
      sound,
      volume: value?.volume ?? MAP_MUSIC_LIMITS.volume.default,
      loop: value?.loop ?? true,
    });
  };
  const togglePreview = () => {
    if (playing) return stopPreview();
    if (!value || !source) return;
    const output = createMusicOutput(source.url);
    output.setVolume(value.volume * mapVolume * getMusicSettings().volume);
    output.audio.onended = stopPreview;
    preview.current = output;
    void output.play().then(() => {
      if (preview.current === output) setPlaying(true);
    }).catch(() => {
      if (preview.current === output) stopPreview();
    });
  };

  return <div {...searchAnchor("setting.map.music")} tabIndex={-1} className="flex min-w-0 flex-col gap-1">
    <label className="flex min-w-0 items-center gap-1" title={t("sound.mapMusicHint")}>
      <Music2 size={14} className="shrink-0" />
      {t("sound.mapMusic")}
      <select
        aria-label={t("sound.mapMusic")}
        value={value?.sound ?? ""}
        onChange={(event) => choose(event.target.value)}
        className="min-w-0 flex-1 bg-neutral-800 border border-neutral-700 px-1"
      >
        <option value="">{t("sound.musicNone")}</option>
        {value?.sound && !known && <option value={value.sound}>{t("sound.musicMissing", { id: value.sound })}</option>}
        {sharedOptions.length > 0 && <optgroup label={t("sound.musicUploaded")}>
          {sharedOptions.map((sound) => <option key={sound.id} value={sound.id}>
            {sound.name}{sound.category === "music" ? "" : ` · ${t(`sound.assets.category.${sound.category}`)}`}
          </option>)}
        </optgroup>}
        <optgroup label={t("sound.musicBuiltIn")}>
          {SAMPLE_IDS.map((id) => <option key={id} value={id}>{shared.find(sound => sound.id === id)?.name ?? t(`sound.sample.${id}`)}</option>)}
        </optgroup>
      </select>
    </label>
    {value && <>
      <label className="flex items-center gap-1">
        {t("sound.musicTrackVolume")}
        <input
          type="range"
          {...searchAnchor("setting.map.musicTrackVolume")}
          min={MAP_MUSIC_LIMITS.volume.min}
          max={MAP_MUSIC_LIMITS.volume.max}
          step={0.05}
          value={value.volume}
          onChange={(event) => onChange({ ...value, volume: Number(event.target.value) })}
          className="min-w-0 flex-1"
        />
        <span className="w-9 text-right tabular-nums">{Math.round(value.volume * 100)}%</span>
      </label>
      <label className="flex items-center gap-1" title={t("sound.musicLoopHint")}>
        <input type="checkbox" checked={value.loop} onChange={(event) => onChange({ ...value, loop: event.target.checked })} />
        {t("sound.musicLoop")}
      </label>
      <button
        type="button"
        className="rounded border border-neutral-700 bg-neutral-800 px-2 py-1 disabled:opacity-50"
        disabled={!source}
        onClick={togglePreview}
      >
        {playing ? t("sound.musicStopPreview") : t("sound.musicPreview")}
      </button>
    </>}
  </div>;
}
