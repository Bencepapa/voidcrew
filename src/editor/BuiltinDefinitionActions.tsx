import { useState, useSyncExternalStore } from "react";
import { ACTOR_FILE_ROLES, actorGridAllowsZones, readActorAppearance } from "../game/builtinActorAppearance";
import { builtinMediaBaseline } from "../game/builtinMediaState";
import type { BuiltinDefinitionKind } from "../game/builtinDefinitionIndex";
import { applyPropAppearance, readPropAppearance } from "../game/builtinPropAppearance";
import { PROP_TYPES } from "../game/props";
import { t } from "../i18n";
import { BuiltinDraftBar, builtinStatus } from "./BuiltinDraftBar";
import {
  builtinActorDraft, builtinActorRepo, builtinDefinitionVersion, builtinPropDraft, discardBuiltinDefinitionDraft,
  newBuiltinActorDraft, newBuiltinPropDraft, saveBuiltinDefinitionDraft, subscribeBuiltinDefinitions, type DefinitionDraft,
} from "./builtinDefinitionState";
import { publishBuiltinMedia } from "./builtinMediaPublish";
import { builtinUpload } from "./sharedBuiltinIndex";
import { sharedConfigured, sharedToken } from "./sharedAuth";
import { errorText, SignInPopover } from "./TexturePanel";

export const useBuiltinDefinitions = () => useSyncExternalStore(subscribeBuiltinDefinitions, builtinDefinitionVersion);
const button = "rounded border border-neutral-700 bg-neutral-800 px-2 py-1 text-xs disabled:opacity-50";

async function describe(draft: DefinitionDraft) {
  const appearance = draft.kind === "props" ? readPropAppearance(draft.appearance) : readActorAppearance(draft.appearance);
  if (!appearance || (draft.kind === "props" &&
      (!applyPropAppearance(PROP_TYPES[draft.id], draft.appearance) || draft.appearance.name !== undefined && !draft.appearance.name.trim()))) {
    throw new Error(t("assetManager.builtin.invalidDefinition"));
  }
  if (draft.kind === "props") return { fields: { appearance }, files: [] };
  const repo = builtinActorRepo(draft.id);
  const { layout } = draft.appearance;
  if (!actorGridAllowsZones(repo, layout)) throw new Error(t("assetManager.builtin.actorZones"));
  const checkGrid = !!draft.replacements.diffuse || layout.cols !== repo.cols || layout.rows !== repo.rows;
  const roles = ACTOR_FILE_ROLES.filter(role => draft.sources[role] || draft.replacements[role]);
  const files = await Promise.all(roles.map(async role => {
    let blob = draft.replacements[role];
    if (!blob) {
      const response = await fetch(draft.sources[role]!);
      if (!response.ok) throw new Error(t("assetManager.npcSheet.loadError"));
      blob = await response.blob();
    }
    if (role === "diffuse" && checkGrid) {
      const image = await createImageBitmap(blob);
      const fits = image.width % layout.cols === 0 && image.height % layout.rows === 0;
      image.close();
      if (!fits) throw new Error(t("assetManager.npcSheet.invalid"));
    }
    return builtinUpload(role, blob, "png", "image/png");
  }));
  return { fields: { appearance }, files };
}

export async function publishDefinitionDraft(draft: DefinitionDraft, name: string) {
  if (!await publishBuiltinMedia(draft.kind, draft.id, name, draft, () => describe(draft))) return false;
  await discardBuiltinDefinitionDraft(draft.kind, draft.id);
  return true;
}

export function BuiltinDefinitionActions({ kind, id, name, valid = true, onBusy }: {
  kind: BuiltinDefinitionKind; id: string; name: string; valid?: boolean; onBusy?: (busy: boolean) => void;
}) {
  useBuiltinDefinitions();
  const draft = kind === "props" ? builtinPropDraft(id) : builtinActorDraft(id);
  const { entry, canRestore } = builtinMediaBaseline(kind, id, "");
  const [busy, setBusy] = useState(false);
  const [signIn, setSignIn] = useState(false);
  const [error, setError] = useState("");
  const act = async (action: () => Promise<unknown>) => {
    setBusy(true);
    onBusy?.(true);
    setError("");
    try { await action(); }
    catch (reason) { setError(errorText(reason)); }
    finally { setBusy(false); onBusy?.(false); }
  };
  const publish = () => {
    if (!draft) return;
    if (!sharedConfigured) { setError(t("assetManager.notConfigured")); return; }
    if (!sharedToken()) { setSignIn(true); return; }
    void act(() => publishDefinitionDraft(draft, name));
  };
  return <div className="space-y-2 text-xs">
    <div className="flex flex-wrap items-center gap-2">
      <span>{builtinStatus(entry?.rev)}</span>
      {canRestore && !draft && <button type="button" className={button} disabled={busy}
        onClick={() => void act(() => saveBuiltinDefinitionDraft(kind === "props" ? newBuiltinPropDraft(id, true) : newBuiltinActorDraft(id, true)))}>
        {t("assetManager.builtin.restore")}
      </button>}
    </div>
    {draft && <BuiltinDraftBar restore={draft.restore} disabled={!draft.restore && !valid}
      busy={busy || signIn} onPublish={publish} onDiscard={() => void act(() => discardBuiltinDefinitionDraft(kind, id))}/>}
    {error && <p role="alert" className="text-red-300">{error}</p>}
    {signIn && <SignInPopover className="fixed left-1/2 top-24 z-50 -translate-x-1/2"
      onDone={() => { setSignIn(false); publish(); }} onCancel={() => setSignIn(false)} onError={setError}/>}
  </div>;
}
