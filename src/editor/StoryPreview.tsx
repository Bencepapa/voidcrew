import { useMemo, useState } from "react";
import type { Value } from "../game/story/expr";
import { setVar, type VarOwner } from "../game/story/state";
import type { DialogueView, Effect, StepResult } from "../game/story/storyEngine";
import type { StoryBundle, StoryFile } from "../game/story/storyParse";
import type { SceneBeat } from "../game/story/storyScene";
import { createStoryPreview, previewInitialState, type RollMode } from "../game/story/storyPreview";
import { crewOf } from "../game/crew";
import type { WorldId } from "../game/worlds";
import { StoryScenePlayer } from "./StoryScenePlayer";
import { STORY_STATS, type StoryStat } from "../game/story/storyCrew";
import { t } from "../i18n";
import { storyDiagnosticText } from "./StoryProblems";

const field = "min-w-0 rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-xs text-neutral-100";
const button = "rounded border border-neutral-700 bg-neutral-800 px-2 py-1 text-left hover:bg-neutral-700 disabled:opacity-40";

// a scene's beats as the author wrote them
const sceneText = (beat: SceneBeat): string => beat.k === "line" ? `${beat.speaker ? `${beat.speaker}${beat.mood ? ` (${beat.mood})` : ""}: ` : ""}${beat.text}`
  : beat.k === "black" ? `@black ${beat.on ? "on" : "off"} ${beat.ms / 1000}`
  : beat.k === "sfx" ? `@sfx ${beat.id}` : beat.k === "camera" ? `@camera ${beat.pose ? "…" : "game"} ${beat.ms / 1000}`
  : beat.k === "notice" ? `@party ${beat.action} ${beat.who}` : beat.k === "walk" ? `@move ${beat.cells}` : beat.k === "place" ? `@place ${beat.at.x} ${beat.at.y} ${beat.at.facing}` : beat.k === "clear" ? "@clear" : beat.k === "image" ? `@image ${beat.src ?? "off"} ${beat.ms / 1000}` : beat.k === "hide" ? `@${beat.on ? "hide" : "show"} ${beat.target}`
  : beat.k === "glass" ? `@glass ${beat.action} ${beat.cell.x} ${beat.cell.y} ${beat.side}`
  : beat.k === "sun" ? `@sun ${beat.amount} ${beat.ms / 1000}`
  : beat.k === "object" ? `@object ${beat.target} ${beat.ms / 1000}`
  : beat.k === "approach" ? `@${beat.away ? "leave" : "approach"} ${beat.target}`
  : beat.k === "ambient" ? `@ambient ${beat.id ?? "off"}` : `@wait ${beat.ms / 1000}`;

function effectText(effect: Effect): string {
  switch (effect.kind) {
    case "give": case "take": return `@${effect.kind} ${effect.item} ${effect.n}`;
    case "reward": return `@reward ${effect.what} ${effect.n}`;
    case "shop": return effect.shop ? t("dialogue.wouldShop", { shop: effect.shop }) : t("dialogue.wouldShopOwn");
    case "glass": return `@glass ${effect.action} ${effect.cell.x} ${effect.cell.y} ${effect.side}`;
    case "sun": return `@sun ${effect.amount} ${effect.ms / 1000}`;
    case "map": return `@map ${effect.map}`;
    case "lightning": return t("dialogue.wouldLightning");
    case "emit": return `@emit ${effect.event}${effect.arg ? ` ${effect.arg}` : ""}`;
    case "questChanged": return `@quest ${effect.id} ${effect.state}`;
    case "chapterStarted": return `@chapter ${effect.chapter}`;
    case "chapterEnded": return `@endchapter ${effect.chapter} → ${effect.next}`;
    case "chapterBlocked": return t("story.chapterBlocked", { chapter: effect.chapter });
    case "end": return "@end";
    case "storyEnded": return t("story.campaignEnded");
    case "stat": return `@stat ${effect.who} ${effect.stat} ${effect.delta >= 0 ? "+" : ""}${effect.delta}${effect.durationMs ? ` ${Math.round(effect.durationMs / 60000)}m` : ""}`;
    case "partyJoin": return `@party join ${effect.who}`;
    case "partyLeave": return `@party leave ${effect.who}`;
    case "roll": return t("story.rollDebug", { who: effect.who, stat: effect.stat, roll: effect.roll, modifier: effect.modifier, target: effect.target, result: effect.success ? t("story.rollSuccess") : t("story.rollFailure") });
    case "window": return t("story.windowOpened", { passage: `${effect.file}/${effect.passage}` });
    case "text": case "banter": return effect.text;
    case "error": return storyDiagnosticText(effect);
  }
}

export function StoryPreview({ bundle, file, world }: { bundle: StoryBundle; file: StoryFile; world: WorldId }) {
  const initial = useMemo(() => previewInitialState(bundle, file.id), [bundle, file.id]);
  const [picked, setPicked] = useState("");
  const entry = file.order.includes(picked) ? picked : file.entries[0] ?? file.order[0] ?? "";
  const [inventory, setInventory] = useState("");
  const [party, setParty] = useState("");
  const [statEdits, setStatEdits] = useState<Record<string, number | "">>({});
  const [rollMode, setRollMode] = useState<RollMode>("random");
  const [eventName, setEventName] = useState("");
  const [eventArg, setEventArg] = useState("");
  const [edits, setEdits] = useState<Record<string, { owner: VarOwner; name: string; value: Value }>>({});
  const [session, setSession] = useState<{ preview: ReturnType<typeof createStoryPreview>; entry: string }>();
  const active = session?.preview.engine.bundle === bundle && session.entry === entry ? session.preview : undefined;
  const [view, setView] = useState<DialogueView | null>(null);
  const [effects, setEffects] = useState<Effect[]>([]);
  const entryScene = useMemo(() => {
    if (!entry || active) return;
    const preview = createStoryPreview(bundle, initial, "", "");
    const scene = preview.start(file.id, entry).view?.scene;
    return scene && { scene, names: preview.engine.state.names };
  }, [bundle, initial, file.id, entry, active]);
  const scene = active ? view?.scene : entryScene?.scene;
  const names = active ? active.engine.state.names : entryScene?.names;
  const speaker = (id: string) => names?.[id] ?? crewOf(world).find(member => member.id === id)?.name ?? id.toUpperCase();
  const partyIds = useMemo(() => party.split(/[\s,]+/).filter(Boolean), [party]);
  function show(result: StepResult, restart = false) {
    setView(result.view);
    setEffects(old => (restart ? result.effects : [...old, ...result.effects]).slice(-50));
  }
  function statValue(who: string, stat: StoryStat): number | "" {
    const key = `${who}.${stat}`;
    const live = active?.stats.get(key);
    if (live !== undefined) return live;
    return statEdits[key] ?? "";
  }
  function setStat(who: string, stat: StoryStat, raw: string) {
    const value = raw === "" ? "" : Number(raw);
    setStatEdits(old => ({ ...old, [`${who}.${stat}`]: value }));
    if (value !== "" && Number.isFinite(value)) active?.setStat(who, stat, value);
  }
  function run() {
    let state = initial;
    for (const { owner, name, value } of Object.values(edits)) {
      const next = setVar(state, { name }, value, owner);
      if (next.ok) state = next.state;
    }
    const stats: Record<string, number> = {};
    for (const who of partyIds) for (const stat of STORY_STATS) {
      const value = statEdits[`${who}.${stat}`];
      if (typeof value === "number") stats[`${who}.${stat}`] = value;
    }
    const preview = createStoryPreview(bundle, state, inventory, party, { stats, roll: rollMode });
    setSession({ preview, entry });
    show(preview.start(file.id, entry), true);
  }
  function fireEvent() {
    if (!active || !eventName.trim()) return;
    show(active.fire(eventName.trim(), eventArg.trim() || undefined));
  }
  function edit(key: string, owner: VarOwner, name: string, value: Value) {
    if (active) {
      const next = setVar(active.engine.state, { name }, value, owner);
      if (next.ok) active.engine.state = next.state;
    }
    setEdits(old => ({ ...old, [key]: { owner, name, value } }));
  }
  const state = active?.engine.state ?? initial;
  const scopes: { owner: VarOwner; vars: Record<string, Value> }[] = [
    { owner: { kind: "campaign", fileId: bundle.campaign ?? "" }, vars: state.campaign },
    { owner: { kind: "chapter", fileId: state.chapter ?? "" }, vars: state.chapterVars },
    ...Object.entries(state.globals).map(([fileId, vars]) => ({ owner: { kind: "global" as const, fileId }, vars })),
  ];
  return <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-auto">
    <section className="flex flex-col gap-3 rounded border border-neutral-800 p-3 text-xs">
    <div className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1">{t("dialogue.entry")}
        <select aria-label={t("dialogue.entry")} className={field} value={entry} onChange={e => setPicked(e.target.value)}>
          {file.order.map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
      <button type="button" className={button} disabled={!entry} onClick={run}>{active ? t("dialogue.restart") : t("story.run")}</button>
    </div>
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="flex flex-col gap-1">{t("story.inventory")}
        <input className={field} value={inventory} onChange={e => setInventory(e.target.value)} placeholder="ore=3, medkit"/>
      </label>
      <label className="flex flex-col gap-1">{t("story.party")}
        <input className={field} value={party} onChange={e => setParty(e.target.value)} placeholder="balzaali, skeleton"/>
      </label>
    </div>
    {partyIds.length > 0 && <div className="flex flex-col gap-1">
      <span className="text-neutral-400">{t("story.stats")}</span>
      <div className="flex flex-wrap gap-2">
        {partyIds.map(who => STORY_STATS.map(stat => <label key={`${who}.${stat}`} className="flex items-center gap-1">
          <span className="text-neutral-400">{who} {stat}</span>
          <input aria-label={`${who} ${stat}`} type="number" min={0} className={field + " w-20"}
            value={statValue(who, stat)} onChange={e => setStat(who, stat, e.target.value)}/>
        </label>))}
      </div>
    </div>}
    <div className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1">{t("story.rollMode")}
        <select aria-label={t("story.rollMode")} className={field} value={rollMode} onChange={e => setRollMode(e.target.value as RollMode)}>
          <option value="random">{t("story.rollRandom")}</option>
          <option value="success">{t("story.rollForceSuccess")}</option>
          <option value="fail">{t("story.rollForceFail")}</option>
        </select>
      </label>
      <label className="flex flex-col gap-1">{t("story.event")}
        <input className={field} value={eventName} onChange={e => setEventName(e.target.value)} placeholder="enemy_dead"/>
      </label>
      <label className="flex flex-col gap-1">{t("story.eventArg")}
        <input className={field} value={eventArg} onChange={e => setEventArg(e.target.value)} placeholder="tyrant"/>
      </label>
      <button type="button" className={button} disabled={!active || !eventName.trim()} onClick={fireEvent}>{t("story.fireEvent")}</button>
    </div>
    {scopes.some(({ vars }) => Object.keys(vars).length) && <table className="w-full text-left">
      <thead><tr><th>{t("story.scope")}</th><th>{t("story.variable")}</th><th>{t("story.value")}</th></tr></thead>
      <tbody>{scopes.flatMap(({ owner, vars }) => Object.entries(vars).map(([name, base]) => {
        const key = JSON.stringify([owner.kind, owner.fileId, name]);
        const value = active ? base : edits[key]?.value ?? base;
        const scope = owner.kind === "global" ? owner.fileId : owner.kind;
        const label = `${scope}.${name}`;
        return <tr key={key} className="border-t border-neutral-800">
          <td>{scope}</td><td>{name}</td>
          <td>{typeof value === "boolean"
            ? <input aria-label={label} type="checkbox" checked={value} onChange={e => edit(key, owner, name, e.target.checked)}/>
            : <input aria-label={label} className={field + " w-full"} type={typeof value === "number" ? "number" : "text"} value={value}
                onChange={e => {
                  if (typeof value === "string") edit(key, owner, name, e.target.value);
                  else if (Number.isFinite(e.target.valueAsNumber)) edit(key, owner, name, e.target.valueAsNumber);
                }}/>}</td>
        </tr>;
      }))}</tbody>
    </table>}
    {active && view && <div className="flex flex-col gap-2 border-t border-neutral-800 pt-2">
      <span className="text-neutral-400">{view.file} / {view.passage}</span>
      <p className="whitespace-pre-wrap text-sm text-neutral-100">{view.scene ? view.scene.map(sceneText).join("\n") : view.text}</p>
      {!view.ended && view.choices.map((choice, index) => <button key={index} type="button" className={button} onClick={() => show(active.choose(index))}>{choice.label}</button>)}
      {view.ended && <p className="text-neutral-400">{t("dialogue.ended")}</p>}
      {effects.length > 0 && <ul className="text-yellow-300">{effects.map((effect, index) => <li key={index}>{effectText(effect)}</li>)}</ul>}
    </div>}
    </section>
    {!!scene?.length && <StoryScenePlayer beats={scene} name={speaker}/>}
  </div>;
}
