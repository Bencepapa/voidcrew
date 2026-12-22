// The small stores that run on the game clock (effects, spells, the light spell, the story's dusk): into a save and back.
import { gameClock } from "../clock";
import { activeSpellLightAt, startLightSpell } from "../lightSourceStore";
import { coolSpell, spellCooldowns } from "../spellStore";
import { addEffect, effectsOf } from "../statusEffects";
import { stageMoves, stageSun } from "../story/sceneStage";
import { bootSave } from "./boot";
import type { RunSave } from "./saveFormat";

export function saveTimers(crew: readonly string[]): Pick<RunSave, "effects" | "spells" | "light" | "dusk"> {
  const light = activeSpellLightAt();
  return {
    effects: Object.fromEntries(crew.flatMap(id => effectsOf(id).length ? [[id, [...effectsOf(id)]]] : [])),
    spells: { ...spellCooldowns() },
    ...(light ? { light } : {}),
    dusk: stageSun(performance.now()),
  };
}

// (once, as the page starts)
if (bootSave) {
  const { effects, spells, light, dusk } = bootSave.run;
  const now = gameClock.now();
  for (const [id, list] of Object.entries(effects)) for (const { kind, until, power } of list) addEffect(id, kind, now, until - now, power);
  for (const [id, { at, ms }] of Object.entries(spells)) coolSpell(id, at - ms, ms);
  if (light) startLightSpell(light.spellId, now - (light.durationMs - light.remainingMs), light.durationMs);
  if (dusk) stageMoves([{ k: "sun", amount: dusk, ms: 0 }], performance.now());
}
