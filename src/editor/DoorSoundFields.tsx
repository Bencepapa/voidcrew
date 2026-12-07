import { isSampleId, SAMPLE_IDS } from "../audio/samples";
import { DOOR_SOUND_KINDS, type DoorSounds } from "../game/doorSounds";
import { readSoundSet, type SoundSet } from "../game/soundSet";
import { SWITCH_SOUND_KINDS, type SwitchSounds } from "../game/switchSounds";
import type { WorldId } from "../game/worlds";
import { t } from "../i18n";
import { useSharedSounds } from "./sharedSounds";

// A sound set's pickers (see game/soundSet.ts): one sample per kind, unset showing what is inherited from the type.
function SoundSetFields<K extends string>({ kinds, label, inherit, sounds, defaults, world, onChange }: {
  kinds: readonly K[];
  label: (kind: K) => string;
  inherit: (sample: string) => string;
  sounds?: SoundSet<K>;
  defaults?: SoundSet<K>;
  world: WorldId;
  onChange: (sounds: SoundSet<K> | undefined) => void;
}) {
  const catalog = useSharedSounds();
  const sampleName = (id: string) => catalog.find(sound => sound.id === id)?.name
    ?? (isSampleId(id) ? t(`sound.sample.${id}`) : t("sound.sampleUnknown", { id }));

  return kinds.map(kind => {
    const value = sounds?.[kind] ?? "";
    const shared = catalog.filter(sound => !isSampleId(sound.id) && (sound.world === world || sound.id === value));
    const inherited = defaults?.[kind];
    return <label key={kind} className="flex min-w-0 flex-col gap-1">
      {label(kind)}
      <select className="w-full min-w-0 rounded border border-neutral-600 bg-neutral-900 px-2 py-1"
        value={value}
        onChange={event => onChange(readSoundSet({ ...sounds, [kind]: event.target.value }, kinds))}>
        <option value="">{inherited ? inherit(sampleName(inherited)) : t("editorBar.default")}</option>
        {value && !isSampleId(value) && !shared.some(sound => sound.id === value) &&
          <option value={value}>{sampleName(value)}</option>}
        {SAMPLE_IDS.map(id => <option key={id} value={id}>{sampleName(id)}</option>)}
        {shared.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>;
  });
}

export function DoorSoundFields(props: {
  sounds?: DoorSounds;
  defaults?: DoorSounds;
  world: WorldId;
  onChange: (sounds: DoorSounds | undefined) => void;
}) {
  return <SoundSetFields {...props} kinds={DOOR_SOUND_KINDS}
    label={kind => t(`editorBar.doorSound.${kind}`)} inherit={sample => t("editorBar.doorSound.inherit", { sample })}/>;
}

// a lever's, button's, plate's or trap cell's on / off sounds (game/switchSounds.ts)
export function SwitchSoundFields(props: {
  sounds?: SwitchSounds;
  defaults?: SwitchSounds;
  world: WorldId;
  onChange: (sounds: SwitchSounds | undefined) => void;
}) {
  return <SoundSetFields {...props} kinds={SWITCH_SOUND_KINDS}
    label={kind => t(`editorBar.switchSound.${kind}`)} inherit={sample => t("editorBar.switchSound.inherit", { sample })}/>;
}
