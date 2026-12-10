// An uploaded NPC in the Asset Manager's side panel: its normal map (the NPC editor's choices) and, while it has
// unpublished changes, Publish and Discard without opening the NPC editor.
import { useState } from "react";
import { ACTOR_TYPES } from "../game/actors";
import type { WorldId } from "../game/worlds";
import { t } from "../i18n";
import { searchAnchor } from "../search/searchAnchor";
import { ChannelCards, useBlobUrl } from "./ChannelControls";
import type { ChannelEditor } from "./channelEditor";
import { MAX_PNG_BYTES } from "./imageTools";
import { PublishSlot } from "./publishSlot";
import { sharedConfigured, sharedToken, useSharedAuth } from "./sharedAuth";
import { actorDiffuse, discardActorDraft, importActorSheet, publishActor, reviseActor, setActorDraftFields, type ActorDraft } from "./sharedActors";
import { errorText, SignInPopover } from "./TexturePanel";

const button = "rounded border border-neutral-700 bg-neutral-800 px-2 py-1 text-xs disabled:opacity-50";

export function ActorDraftActions({ id, world, draft, onError, onNotice }: {
  id: string; world: WorldId; draft?: ActorDraft; onError: (message: string) => void; onNotice: (message: string) => void;
}) {
  useSharedAuth();
  const [busy, setBusy] = useState(false);
  const [signIn, setSignIn] = useState(false);
  const draftNormal = useBlobUrl(draft?.normal);
  const normalUrl = draft ? draftNormal : ACTOR_TYPES[id]?.sheetFiles?.normal;
  const hasSheet = draft ? !!draft.diffuse : !!ACTOR_TYPES[id]?.sheetFiles;
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    try { await action(); }
    catch (error) { onError(errorText(error)); }
    finally { setBusy(false); }
  }
  const setNormal = (normal: Blob | null) => setActorDraftFields(id, world, { normal });
  const editor: ChannelEditor = {
    view: { pixelArt: false, transparency: draft?.transparency ?? { source: "alpha", colorKey: "#ff00ff" },
      slot: key => key === "diffuse" ? { mode: "uploaded", has: hasSheet } : { mode: normalUrl ? "uploaded" : "none", has: !!normalUrl } },
    busy, aiDepth: false, channels: ["normal"], accept: "image/png,image/webp",
    modes: () => ["uploaded", "none"],
    chooseFile: (_key, file) => run(async () => {
      const { png, width, height } = await importActorSheet(file);
      const current = await reviseActor(id, world);
      if (width !== current.width || height !== current.height) throw new Error(t("assetManager.npcSheet.normalSize"));
      await setNormal(png);
    }),
    setMode: (_key, mode, open) => {
      if (mode === "uploaded") { if (!normalUrl) open?.(); }
      else void run(() => setNormal(null));
    },
    remove: () => run(() => setNormal(null)),
    diffuseBlob: async () => actorDiffuse(await reviseActor(id, world)),
    applyAiMaps: async (_depth, normal) => {
      if (normal && normal.size > MAX_PNG_BYTES) throw new Error(t("assetManager.npcSheet.fileError"));
      if (normal) await setNormal(normal);
    },
    onError,
  };
  const publish = () => {
    if (!draft) return;
    if (!sharedConfigured) { onError(t("assetManager.notConfigured")); return; }
    if (!sharedToken()) { setSignIn(true); return; }
    void run(async () => {
      const { webpRefused } = await publishActor(draft);
      onNotice(t(webpRefused ? "assetManager.npcSheet.webpRefused" : "assetManager.npcSheet.published"));
    });
  };
  return <div className="flex flex-col gap-2 text-xs" {...searchAnchor("assetManager.npc.publish")}>
    {draft && <div className="flex flex-wrap items-center gap-2 rounded border border-yellow-700 bg-yellow-950/40 p-2 text-yellow-200">
      <span>{t("assetManager.image.statusDraft")}</span>
      <PublishSlot><button type="button" className={button} disabled={busy} onClick={publish}>{t("assetManager.publish")}</button></PublishSlot>
      <button type="button" className={button} disabled={busy} onClick={() => {
        if (window.confirm(t("assetManager.pending.confirmDiscard", { name: draft.name || ACTOR_TYPES[id]?.name || id }))) void run(() => discardActorDraft(id));
      }}>{t("assetManager.discard")}</button>
    </div>}
    <fieldset disabled={busy} className="min-w-0">
      <ChannelCards editor={editor} channels={["normal"]} urls={{ normal: normalUrl }}/>
    </fieldset>
    {signIn && <SignInPopover className="fixed left-1/2 top-24 z-50 -translate-x-1/2"
      onDone={() => { setSignIn(false); publish(); }} onCancel={() => setSignIn(false)} onError={onError}/>}
  </div>;
}
