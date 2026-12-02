import { defaultFootstep, footstepSounds } from "../audio/footsteps";
import type { WorldId } from "../game/worlds";
import { t } from "../i18n";
import { useSharedSounds } from "./sharedSounds";

// A floor texture's footstep override: the world's default first, then the world's floor footstep sounds.
export function FootstepTextureField({ world, value, onChange }: {
  world: WorldId;
  value?: string;
  onChange: (id: string | undefined) => void;
}) {
  const sounds = useSharedSounds();
  const fallback = defaultFootstep(sounds, world);
  const options = footstepSounds(sounds, world, "floor");
  const known = !value || options.some(sound => sound.id === value);
  return <label className="my-1 grid gap-1 text-sm">{t("assetManager.footstep")}
    <select className="rounded border border-neutral-700 bg-neutral-900 px-2 py-1"
      value={known ? value ?? "" : ""} onChange={event => onChange(event.target.value || undefined)}>
      <option value="">{t("assetManager.footstepDefault", { name: fallback?.name ?? t("assetManager.footstepNone") })}</option>
      {options.map(sound => <option key={sound.id} value={sound.id}>{sound.name}</option>)}
    </select>
    <span className="text-xs text-neutral-400">{t("assetManager.footstepHint")}</span>
  </label>;
}
