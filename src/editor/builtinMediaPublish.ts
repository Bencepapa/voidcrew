import { builtinMediaBaseline, type BuiltinMediaDraft } from "../game/builtinMediaState";
import { publishBuiltinAsset, type BuiltinPublication } from "../game/publishBuiltinTexture";
import { t } from "../i18n";
import { publishToBuiltinIndex } from "./sharedBuiltinIndex";

type Kind = Parameters<typeof builtinMediaBaseline>[0];

export async function publishBuiltinMedia(
  kind: Kind, id: string, name: string, draft: BuiltinMediaDraft,
  describe: () => Promise<BuiltinPublication>,
) {
  const { repo } = builtinMediaBaseline(kind, id, "");
  const changed = repo.hash !== draft.baseHash || repo.changedAt !== draft.baseChangedAt;
  const { inspectLocalMediaUsage } = await import("./assetUsage");
  const maps = await inspectLocalMediaUsage(id);
  const usage = maps.length ? t("assetManager.builtin.mediaMaps", { maps: maps.join("\n") }) : t("assetManager.builtin.mediaNoMaps");
  const action = t(draft.restore ? "assetManager.builtin.confirmRestore" : "assetManager.builtin.confirmPublish", { name });
  if (!window.confirm([action, usage, changed && t("assetManager.builtin.repoChanged")].filter(Boolean).join("\n\n"))) return false;
  const publication = draft.restore ? undefined : await describe();
  const ask = (theirs: number) => window.confirm(t("assetManager.conflict", { name, mine: draft.baseRev, theirs }));
  return !!await publishToBuiltinIndex((store, index) =>
    publishBuiltinAsset(store, index, kind, id, draft.baseRev, publication, ask, () => new Date().toISOString()));
}
