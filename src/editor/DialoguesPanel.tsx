import { BuiltinDraftBar, builtinStatus } from "./BuiltinDraftBar";
import { confirmCommonBuiltin } from "./commonBuiltinDraft";
import { commonBaseline, commonRepoBuiltin, repoDialogues } from "../game/commonRepo";
import { PublishSlot } from "./publishSlot";
import { toned } from "./groupTones";
import { AssetDeleteControls } from "./AssetDeleteControls";
import { useDialogueLibraries } from "../game/dialogueCatalog";
import { bundledDialogueRevisions } from "../game/sharedBuiltins";
import { assetIsRetired } from "./assetRetirements";
// The "Dialogues" category of the Asset Manager: local Twee libraries, a problems list and a test window.
import { useEffect, useMemo, useState } from "react";
import { t } from "../i18n";
import { choose, parseTwee, startDialogue, type DialogueState } from "../game/dialogue";
import { getShopIds } from "../game/shopCatalog";
import { storyItemWarnings, storyRevisionWarnings } from "../game/story/storyAuthorChecks";
import { buildStoryFromSources } from "../game/story/storyBundle";
import type { StoryProblem } from "../game/story/storyParse";
import { isStoryTwee, mergeStorySources } from "../game/story/storySources";
import { knownCrew } from "../game/party";
import { WORLDS, type WorldId } from "../game/worlds";
import { repoStorySource, storyBaseSources, useStorySources } from "../story/load";
import { sharedConfigured, sharedToken } from "./sharedAuth";
import { getSharedDialogueSources, publishDialogue } from "./sharedCommon";
import { type DialogueDraft, dialogueDraftKey, dialogueSlug, deleteDialogueDraft, getDialogueDrafts, saveDialogueDraft, useDialogueDrafts } from "./dialogueDrafts";
import { storyMapItems } from "./storyMapItems";
import { StoryPreview } from "./StoryPreview";
import { SceneEditor } from "./SceneEditor";
import { StoryProblems, storyProblemLine } from "./StoryProblems";

const button = "rounded-sm border border-neutral-700 bg-neutral-800 px-2 py-1 text-left text-neutral-200 hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-40";
const field = "min-w-0 rounded-sm border border-neutral-700 bg-neutral-900 px-1 py-0.5 text-xs text-neutral-200";

export function DialoguesPanel({ world, onError, onNotice }: { world: WorldId; onError: (text: string) => void; onNotice: (text: string) => void }) {
  const drafts = useDialogueDrafts();
  const stories = useStorySources(world);
  const libraries = useDialogueLibraries();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const [passage, setPassage] = useState("");
  const [pasteId, setPasteId] = useState("pasted");
  const [pasteText, setPasteText] = useState("");
  const [entry, setEntry] = useState("");
  const [state, setState] = useState<DialogueState>();
  const [checked, setChecked] = useState<{ built: typeof stories.built; problems: StoryProblem[] }>();
  const [publishProblems, setPublishProblems] = useState<{ built: typeof stories.built; problems: StoryProblem[] }>();
  const [publishing, setPublishing] = useState(false);
  const [sceneEditor, setSceneEditor] = useState(false);

  const term = query.trim().toLocaleLowerCase();
  const sharedLibraries = new Map(getSharedDialogueSources().map(source => [source.id, source]));
  const sharedStories = new Map(stories.published.map(source => [source.id, source]));
  const rowOf = (id: string, name: string, world?: WorldId, draft?: DialogueDraft) => ({
    id, name, key: dialogueDraftKey(id, world), world, draft,
  });
  const rowsByKey = new Map([
    ...libraries.map(source => rowOf(source.id, source.title)),
    ...stories.sources.map(source => rowOf(source.id, sharedStories.get(source.id)?.name ?? stories.built?.bundle.files[source.id]?.title ?? source.id, world)),
    ...drafts.filter(draft => !draft.world || draft.world === world).map(draft => rowOf(draft.id, draft.name, draft.world, draft)),
  ].map(row => [row.key, row]));
  const rows = [...rowsByKey.values()].sort((a, b) => a.key.localeCompare(b.key));
  const shown = rows.filter(d => !term || `${d.name} ${d.id}`.toLocaleLowerCase().includes(term));
  const row = shown.find(d => d.key === selected) ?? shown[0];
  const draft = row?.draft;
  const kind = row?.world ? "story" : "dialogue";
  const builtin = !!row && commonRepoBuiltin(kind, row.id, row.world);
  const remote = row && (row.world ? sharedStories.get(row.id) : sharedLibraries.get(row.id));
  const repoEntry = row && commonBaseline(kind, row.id, row.world)?.entry;

  async function saveDraft(next: DialogueDraft) {
    try { await saveDialogueDraft(next); onError(""); }
    catch (error) { onError(error instanceof Error ? error.message : String(error)); }
  }
  function editBuiltin(restore = false) {
    if (!row) return;
    const repo = row.world ? repoStorySource(row.world, row.id)?.twee : repoDialogues.get(row.id);
    const twee = restore ? repo : remote?.twee ?? repo;
    if (twee === undefined) return;
    const updated = Date.now();
    const name = restore ? parseTwee(twee, row.id).dialogue.title : row.name;
    return saveDraft({ id: row.id, world: row.world, name, twee, updated, builtin: { hash: repoEntry?.hash, startedAt: updated, restore } });
  }

  const story = row?.world ? stories.built?.bundle.files[row.id] : undefined;
  const parsed = useMemo(() => draft && !draft.world ? parseTwee(draft.twee, draft.id, getShopIds()) : undefined, [draft]);
  const dialogue = parsed?.dialogue ?? (!row?.world ? libraries.find(library => library.id === row?.id) : undefined);

  // a new library (or a replaced one) restarts the test
  useEffect(() => {
    const first = dialogue?.entries.find(e => e in dialogue.passages) ?? "";
    setEntry(first);
    setState(first && dialogue ? startDialogue(dialogue, first) : undefined);
    setPassage("");
  }, [dialogue]);

  function run(from: string) {
    if (!dialogue || !(from in dialogue.passages)) return;
    setEntry(from);
    setState(startDialogue(dialogue, from));
  }
  const current = dialogue && state ? dialogue.passages[state.passage] : undefined;
  function pick(index: number) {
    if (dialogue && state) setState(choose(dialogue, state, index));
  }
  // keys 1-9 pick a choice (not while typing in a field)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (e.ctrlKey || e.metaKey || e.altKey || !/^[1-9]$/.test(e.key)) return;
      if (!dialogue || !state || state.ended) return;
      const next = choose(dialogue, state, +e.key - 1);
      if (next !== state) { e.preventDefault(); setState(next); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [dialogue, state]);

  async function importText(id: string, twee: string, fileName?: string) {
    const target = isStoryTwee(twee) ? world : undefined;
    if (drafts.some(d => d.id === id && d.world === target) && !window.confirm(t("dialogue.confirmReplace", { id }))) return;
    const { dialogue: d } = parseTwee(twee, id);
    const name = d.title && d.title !== id ? d.title : fileName?.replace(/\.[^./\\]+$/, "") || id;
    try {
      const kind = target ? "story" : "dialogue";
      const updated = Date.now();
      const entry = commonBaseline(kind, id, target)?.entry;
      await saveDialogueDraft({ id, name, twee, updated, world: target,
        ...(commonRepoBuiltin(kind, id, target) && { builtin: { hash: entry?.hash, startedAt: updated } }),
      });
      setSelected(dialogueDraftKey(id, target));
      setQuery("");
      onError("");
    } catch (error) { onError(error instanceof Error ? error.message : String(error)); }
  }
  async function chooseFile(file: File | undefined) {
    if (!file) return;
    let text: string;
    try { text = await file.text(); } catch { onError(t("dialogue.readError")); return; }
    await importText(dialogueSlug(file.name), text, file.name);
  }
  function checkStories() {
    const built = stories.built;
    setPublishProblems(undefined);
    setChecked({ built, problems: built ? [...built.problems, ...storyItemWarnings(built.bundle, storyMapItems(world))] : [] });
  }

  async function publish() {
    if (!draft) return;
    if (!sharedConfigured) { onError(t("assetManager.sharedNotConfigured")); return; }
    if (!sharedToken()) { onError(t("assetManager.err.signInFirst")); return; }
    if (builtin && !!draft.world !== isStoryTwee(draft.twee)) { onError(t("dialogue.builtinDialect")); return; }
    if (builtin && !await confirmCommonBuiltin(draft.name, draft, repoEntry)) return;
    setPublishing(true);
    try {
      const rev = await publishDialogue(draft.id, draft.name, draft.twee, draft.world ? {
        world: draft.world,
        check(shared, previous) {
          const base = storyBaseSources(world, shared);
          const draftsToCheck = getDialogueDrafts().filter(file => file.world === world);
          const built = buildStoryFromSources(mergeStorySources(base, draftsToCheck, [draft]), { crew: knownCrew(world) });
          const prior = previous ?? repoStorySource(world, draft.id);
          const warnings = prior ? storyRevisionWarnings({ ...prior, id: draft.id }, draft.twee) : [];
          const problems = [...built.problems, ...storyItemWarnings(built.bundle, storyMapItems(world)), ...warnings];
          setPublishProblems({ built: stories.built, problems });
          if (problems.some(problem => problem.severity === "error")) {
            onError(t("story.publishBlocked"));
            return false;
          }
          const needsDrafts = buildStoryFromSources(mergeStorySources(base, [draft]), { crew: knownCrew(world) }).problems.some(problem => problem.severity === "error");
          const messages = problems.filter(problem => problem.file === draft.id).map(storyProblemLine);
          if (needsDrafts) messages.unshift(t("story.publishDependencies"));
          return messages.length === 0 || window.confirm(`${t("story.confirmPublish")}\n\n${messages.join("\n")}`);
        },
      } : undefined);
      if (rev === undefined) return;
      if (builtin && getDialogueDrafts().some(file => dialogueDraftKey(file.id, file.world) === row.key)) await deleteDialogueDraft(draft.id, draft.world);
      onError("");
      onNotice(t("dialogue.published", { id: draft.id, rev }));
    } catch (error) { onError(error instanceof Error ? error.message : String(error)); }
    finally { setPublishing(false); }
  }

  const sceneTwee = story ? draft?.twee ?? stories.sources.find(source => source.id === story.id)?.twee : undefined;
  function saveSceneSource(twee: string) {
    if (!row?.world) return;
    const updated = Date.now();
    const base = draft ?? { id: row.id, world: row.world, name: row.name, twee, updated };
    void saveDraft({ ...base, twee, updated,
      ...(builtin && { builtin: draft?.builtin ?? { hash: repoEntry?.hash, startedAt: draft?.updated ?? updated } }) });
  }

  const selectedPassage = dialogue && passage ? dialogue.passages[passage] : undefined;
  const commandText = (c: string) => {
    if (c.startsWith("shop: ")) return `shop: ${c.slice(6)} (${t("dialogue.wouldShop", { shop: c.slice(6) })})`;
    if (c === "shop") return `shop (${t("dialogue.wouldShopOwn")})`;
    return c;
  };

  return <div className="flex min-h-0 flex-1 gap-2">
    <aside className="flex w-64 shrink-0 flex-col gap-1 overflow-hidden border-r border-neutral-800 pr-2">
      <strong className="text-sm">{t("assetManager.dialogues")}</strong>
      <div className="flex items-center gap-1">
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={t("assetManager.searchAssets")} aria-label={t("assetManager.searchAssets")}
          className="min-w-0 flex-1 rounded-sm border border-neutral-700 bg-neutral-900 px-2 py-1 text-xs text-neutral-100"/>
        <label className={button + " shrink-0 cursor-pointer"} title={t("dialogue.import")}>+ {t("assetManager.new")}
          <input type="file" accept=".twee,.tw,.txt,text/plain" className="sr-only" onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; void chooseFile(f); }}/>
        </label>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-auto">
        {shown.map(d => <button key={d.key} type="button" aria-pressed={row?.key === d.key} onClick={() => setSelected(d.key)}
          className={"flex w-full items-center gap-2 rounded-sm border px-1 py-1 text-left text-xs " + (row?.key === d.key ? "border-amber-400 bg-amber-400/10 text-amber-100" : "border-transparent text-neutral-200 hover:bg-neutral-900")}>
          <span className="min-w-0 flex-1 truncate">{d.name}</span>
          {d.world && <span className="shrink-0 text-neutral-400">
            {t(stories.built?.bundle.files[d.id]?.harlowe ? "story.harloweLabel" : "story.label")}
          </span>}
          <span className="shrink-0 text-neutral-500">{d.id}</span>
          {d.draft && <span role="img" aria-label={t("assetManager.draftTitle")} title={t("assetManager.draftTitle")} className="h-2 w-2 shrink-0 rounded-full bg-yellow-400"/>}
        </button>)}
        {!shown.length && <p className="p-2 text-xs text-neutral-500">{drafts.length ? t("assetManager.noAssets") : t("dialogue.none")}</p>}
      </div>
    </aside>

    <main className="flex min-w-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <strong>{row?.name ?? t("dialogue.test")}</strong>
        {builtin && <span className="text-xs text-neutral-400">{builtinStatus(remote?.rev)}</span>}
        {dialogue && <>
          <label className="flex items-center gap-1 text-[11px] text-neutral-400">{t("dialogue.entry")}
            <select className={field} value={entry} onChange={e => run(e.target.value)} disabled={!dialogue.entries.length}>
              {dialogue.entries.filter(e => e in dialogue.passages).map(e => <option key={e} value={e}>{e}</option>)}
            </select>
          </label>
          <button type="button" className={button} disabled={!entry} onClick={() => run(entry)}>{t("dialogue.restart")}</button>
        </>}
      </div>
      {story && stories.built ? <StoryPreview key={row?.key} bundle={stories.built.bundle} file={story} world={world}/>
        : !dialogue ? <p className="text-xs text-neutral-500">{t("dialogue.selectOne")}</p>
        : !current || !state ? <p className="text-xs text-neutral-500">{t("dialogue.noEntryToTest")}</p>
        : <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-auto rounded-sm border border-neutral-800 p-3">
          <div className="text-[11px] text-neutral-500">{current.name}</div>
          <p className="whitespace-pre-wrap text-sm text-neutral-100">{current.text || <span className="text-neutral-500">…</span>}</p>
          {state.log.length > 0 && <div className="flex flex-col gap-0.5 text-[11px] text-yellow-300">
            {state.log.map((c, i) => <span key={i}>{t("dialogue.commandLog", { command: commandText(c) })}</span>)}
          </div>}
          {state.ended ? <p className="text-xs text-neutral-400">{t("dialogue.ended")}</p>
            : <div className="flex flex-col gap-1">
              {current.choices.map((c, i) => <button key={i} type="button" className={button} disabled={!(c.to in dialogue.passages)} onClick={() => pick(i)}>
                {i < 9 && <span className="mr-2 text-neutral-500">{i + 1}</span>}{c.label}
              </button>)}
              {!current.choices.length && <p className="text-xs text-neutral-500">{t("dialogue.noChoices")}</p>}
            </div>}
        </div>}
    </main>

    <aside className="flex w-72 shrink-0 flex-col gap-2 overflow-auto border-l border-neutral-800 pl-2">
      <strong className="text-sm">{t("assetManager.properties")}</strong>
      <button type="button" className={button} onClick={checkStories}>{t("story.checkAll", { world: WORLDS[world].name })}</button>
      {story && <div className="text-xs text-neutral-400">{story.id} · {WORLDS[world].name}</div>}
      {story && sceneTwee !== undefined && <button type="button" className={button} onClick={() => setSceneEditor(true)}>{t("story.editor.open")}</button>}
      {sceneEditor && story && row?.world && sceneTwee !== undefined && <SceneEditor key={row.key} world={row.world} fileId={story.id}
        sources={stories.sources} twee={sceneTwee} readOnly={publishing || !!draft?.builtin?.restore}
        onSave={saveSceneSource} onClose={() => setSceneEditor(false)}/>}
      {builtin && !draft && <div className="flex flex-wrap gap-2">
        <button type="button" className={button} onClick={() => void editBuiltin()}>{t("dialogue.editSource")}</button>
        {remote?.rev && <button type="button" className={button} onClick={() => void editBuiltin(true)}>{t("assetManager.builtin.restore")}</button>}
      </div>}
      {builtin && draft && <>
        <BuiltinDraftBar restore={draft.builtin?.restore} busy={publishing}
          disabled={!sharedConfigured || !draft.twee.trim()} onPublish={() => void publish()}
          onDiscard={() => void deleteDialogueDraft(draft.id, draft.world).catch(error => onError(String(error)))}/>
        {!draft.builtin?.restore && <textarea className={field + " min-h-40 font-mono"} aria-label={t("dialogue.editSource")}
          value={draft.twee} spellCheck={false} disabled={publishing} onChange={event => {
            const twee = event.target.value;
            void saveDraft({ ...draft, twee, updated: Date.now(), builtin: draft.builtin ?? { startedAt: draft.updated } });
          }}/>}
      </>}
      {!builtin && story && draft && <PublishSlot><button type="button" className={button} disabled={!sharedConfigured || publishing}
        onClick={() => void publish()}>{t("dialogue.publish")}</button></PublishSlot>}
      {publishProblems && publishProblems.built === stories.built ? <StoryProblems problems={publishProblems.problems}/>
        : checked && checked.built === stories.built ? <StoryProblems problems={checked.problems}/>
        : story && stories.built && <StoryProblems problems={stories.built.problems}/>}
      {draft && dialogue && parsed && <>
        <div className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 text-xs">
          <span className="text-neutral-400">{t("dialogue.name")}</span><span className="truncate" title={draft.name}>{draft.name}</span>
          <span className="text-neutral-400">{t("dialogue.id")}</span><span className="truncate">{draft.id}</span>
          <span className="text-neutral-400">{t("dialogue.entries")}</span>
          <span>{dialogue.entries.length ? dialogue.entries.join(", ") : t("dialogue.noEntries")}</span>
        </div>
        {!builtin && !story && <PublishSlot>
          <button type="button" className={button} title={t("dialogue.publishHint")} disabled={!sharedConfigured || publishing}
            onClick={() => void publish()}>{t("dialogue.publish")}</button>
        </PublishSlot>}
        <details open {...toned("gold")} className="tone-boxed p-2">
          <summary className="cursor-pointer font-semibold">{t("dialogue.problems")} ({parsed.problems.length})</summary>
          {parsed.problems.length ? <ul className="mt-1 flex flex-col gap-1 text-xs">
            {parsed.problems.map((p, i) => <li key={i}>
              <button type="button" className={"w-full text-left hover:underline " + (p.severity === "error" ? "text-red-300" : "text-yellow-300")}
                disabled={!p.passage || !(p.passage in dialogue.passages)} onClick={() => p.passage && setPassage(p.passage)}>
                {p.severity === "error" ? "✖" : "▲"} {p.message}
              </button>
            </li>)}
          </ul> : <p className="mt-1 text-xs text-emerald-300">{t("dialogue.noProblems")}</p>}
        </details>
        <details open {...toned("teal")} className="tone-boxed p-2">
          <summary className="cursor-pointer font-semibold">{t("dialogue.passages", { n: Object.keys(dialogue.passages).length })}</summary>
          <div className="mt-1 flex flex-col gap-0.5">
            {Object.values(dialogue.passages).map(p => <button key={p.name} type="button" aria-pressed={passage === p.name} onClick={() => setPassage(p.name)}
              className={"rounded-sm border px-1 py-0.5 text-left text-xs " + (passage === p.name ? "border-amber-400 bg-amber-400/10 text-amber-100" : "border-transparent text-neutral-200 hover:bg-neutral-900")}>
              <span className="block truncate">{p.name}</span>
              <span className="block truncate text-[11px] text-neutral-500">{p.tags.length ? p.tags.join(" ") + " · " : ""}{t("dialogue.choicesCount", { n: p.choices.length })}</span>
            </button>)}
          </div>
          {selectedPassage && <div className="mt-2 flex flex-col gap-1 border-t border-neutral-800 pt-2 text-xs">
            <strong>{selectedPassage.name}</strong>
            <p className="whitespace-pre-wrap text-neutral-300">{selectedPassage.text}</p>
            {selectedPassage.commands.length > 0 && <p className="text-yellow-300">{selectedPassage.commands.map(c => c.kind === "end" ? "@end" : c.kind === "shop" ? "@shop" + (c.shop ? " " + c.shop : "") : c.raw).join(" · ")}</p>}
            <button type="button" className={button + " self-start"} onClick={() => run(selectedPassage.name)}>{t("dialogue.testHere")}</button>
          </div>}
        </details>
      </>}
      <details {...toned("olive")} className="tone-boxed p-2">
        <summary className="cursor-pointer font-semibold">{t("dialogue.paste")}</summary>
        <div className="mt-1 flex flex-col gap-1">
          <p className="text-[11px] text-neutral-400">{t("dialogue.pasteHint")}</p>
          <label className="flex items-center gap-1 text-[11px] text-neutral-400">{t("dialogue.id")}
            <input className={field + " flex-1"} value={pasteId} onChange={e => setPasteId(e.target.value)}/>
          </label>
          <textarea className={field + " h-32 font-mono"} value={pasteText} onChange={e => setPasteText(e.target.value)} spellCheck={false}/>
          <button type="button" className={button + " self-start"} disabled={!pasteText.trim()} onClick={() => void importText(dialogueSlug(pasteId), pasteText).then(() => setPasteText(""))}>{t("dialogue.importPasted")}</button>
        </div>
      </details>
      {row && !builtin && <AssetDeleteControls key={row.key} target={{ kind: row.world ? "story" : "dialogue", world: row.world, id: row.id }}
        name={row.name} removeDraft={draft ? () => deleteDialogueDraft(draft.id, draft.world) : undefined}
        published={row.world ? stories.published.some(source => source.id === row.id) : sharedLibraries.has(row.id) || Object.hasOwn(bundledDialogueRevisions, row.id) && !assetIsRetired({ kind: "dialogue", id: row.id })}
        disabled={publishing} onError={onError} onNotice={onNotice}/>}
    </aside>
  </div>;
}
