import { isSampleId, SAMPLE_IDS } from "../audio/samples";
import { DOOR_SOUND_KINDS, readDoorSounds, type DoorSounds } from "../game/doorSounds";
import type { WorldId } from "../game/worlds";
import { t } from "../i18n";
import { useSharedSounds } from "./sharedSounds";

export function DoorSoundFields({ sounds, defaults, world, onChange }: {
  sounds?: DoorSounds;
  defaults?: DoorSounds;
  world: WorldId;
  onChange: (sounds: DoorSounds | undefined) => void;
}) {
  const catalog = useSharedSounds();
  const sampleName = (id: string) => catalog.find(sound => sound.id === id)?.name
    ?? (isSampleId(id) ? t(`sound.sample.${id}`) : t("sound.sampleUnknown", { id }));

  return DOOR_SOUND_KINDS.map(kind => {
    const value = sounds?.[kind] ?? "";
    const shared = catalog.filter(sound => !isSampleId(sound.id) && (sound.world === world || sound.id === value));
    const inherited = defaults?.[kind];
    return <label key={kind} className="flex min-w-0 flex-col gap-1">
      {t(`editorBar.doorSound.${kind}`)}
      <select className="w-full min-w-0 rounded border border-neutral-600 bg-neutral-900 px-2 py-1"
        value={value}
        onChange={event => onChange(readDoorSounds({ ...sounds, [kind]: event.target.value }))}>
        <option value="">{inherited
          ? t("editorBar.doorSound.inherit", { sample: sampleName(inherited) })
          : t("editorBar.default")}</option>
        {value && !isSampleId(value) && !shared.some(sound => sound.id === value) &&
          <option value={value}>{sampleName(value)}</option>}
        {SAMPLE_IDS.map(id => <option key={id} value={id}>{sampleName(id)}</option>)}
        {shared.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>;
  });
}
