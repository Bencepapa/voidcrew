import { RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MAPS } from "../game/map";
import { parseMap } from "../game/mapFormat";
import { bundledMaps } from "../game/sharedBuiltins";
import type { GameMap } from "../game/types";
import { WORLDS } from "../game/worlds";
import { t } from "../i18n";
import { searchAnchor } from "../search/searchAnchor";
import { ConfirmDialog, Dialog, DIALOG_BUTTON, DIALOG_INPUT } from "./Dialog";
import { MapManagerList } from "./MapManagerList";
import { mapDeletion, type MapDeletion } from "./mapManagerDeletion";
import { checkMapPublication } from "./mapAssetPublication";
import type { MapAssetIssue } from "./mapAssetState";
import { MAP_TITLE_SEPARATOR, mapManagerRows, type MapManagerRow } from "./mapManagerRows";
import { deleteMapFromDisk, hasUnsavedEdits, isBundledMap, mapFile, mapIds, markSaved, placesOf, renameMap } from "./mapStore";
import { currentMapTombstones } from "./mapTombstoneStore";
import { updateMapUrl } from "./mapUrl";
import { SharedHttpError, SharedLoginForm, sharedConfigured, sharedToken, useSharedAuth } from "./sharedAuth";
import { refreshSharedMapHeads, setSharedMapHeads, sharedMapHeads, useSharedMapHeads, type SharedMapHead } from "./sharedMapHeads";
import { newerMapRevision } from "./sharedMapRevisions";
import { cachedMapTombstones, cacheMapTombstones, changeSharedMapDeletion, refreshMapTombstones } from "./sharedMapTombstones";
import { forgetSharedOrigin, loadSharedMap, loadedSharedOrigin, publishSharedMap, readSharedMapFile, rememberSharedOrigin } from "./sharedMaps";
import { registerMap } from "./textureLibrary";

type Save = { id: string; copy?: boolean };
export interface MapManagerRequest { save?: Save; search?: string }
type Question = { forMap: string; row: MapManagerRow } | { forMap: string; latest: SharedMapHead };

// Each newer revision is offered once per page load.
const offered = new Set<string>();

export function MapManager({ map, request, onClose, onOpenMap, onReplaceMap, onChanged, onDiskSave, onSaveAs, onError }: {
  map: GameMap;
  request: MapManagerRequest | null;
  onClose: () => void;
  onOpenMap: (map: GameMap) => void;
  onReplaceMap: (map: GameMap) => void;
  onChanged: () => void;
  onDiskSave: () => void;
  onSaveAs: (shared: boolean) => void;
  onError: (error: string) => void;
}) {
  const { world } = map;
  const auth = useSharedAuth();
  const heads = useSharedMapHeads(world);
  const [filter, setFilter] = useState("");
  const [showDeleted, setShowDeleted] = useState(false);
  const [tombstones, setTombstones] = useState(() => cachedMapTombstones(world));
  const [deletionAvailable, setDeletionAvailable] = useState<boolean>();
  const [deletion, setDeletion] = useState<{ row: MapManagerRow; action: MapDeletion }>();
  const [loginOpen, setLoginOpen] = useState(false);
  const [pendingSave, setPendingSave] = useState<Save>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [blocked, setBlocked] = useState<{ save: Save; issues: MapAssetIssue[] }>();
  const [question, setQuestion] = useState<Question>();
  const [conflict, setConflict] = useState<{ mine: number; theirs: number; resolve: (confirmed: boolean) => void }>();
  const running = useRef(false);
  const handledSave = useRef<Save | undefined>(undefined);
  const initialRefresh = useRef<AbortController | undefined>(undefined);
  const isOpen = request !== null;
  const title = t("mapManager.title", { world: t(`mapDialog.world.${world}`) });
  const origin = loadedSharedOrigin(world, map.id);
  const revision = origin?.revision ?? bundledMaps[world]?.[map.id] ?? 0;
  const deletedMaps = currentMapTombstones(tombstones, heads);
  const latest = new Map(heads.filter(head => !deletedMaps.has(head.id)).map(head => [head.id, head]));
  const currentHead = latest.get(origin?.id ?? map.id);

  // The Assets window uses this to warn about removing resources from the open map.
  useEffect(() => { registerMap(map); return () => registerMap(undefined); }, [map]);
  useEffect(() => () => conflict?.resolve(false), [conflict]);

  useEffect(() => {
    if (!auth.token || busy || deletion || question?.forMap === map.id || !currentHead
      || newerMapRevision(revision, currentHead.revision) === undefined) return;
    const key = `${world}/${currentHead.id}/${currentHead.revision}`;
    if (offered.has(key)) return;
    offered.add(key);
    setQuestion({ forMap: map.id, latest: currentHead });
  }, [auth.token, busy, currentHead, deletion, map.id, question, revision, world]);

  async function refresh(signal?: AbortSignal) {
    const init = { cache: "no-store", signal } as const;
    const results = await Promise.allSettled([
      refreshSharedMapHeads(world, init),
      refreshMapTombstones(world, init).then(rows => {
        if (signal?.aborted) return;
        if (rows) setTombstones(rows);
        setDeletionAvailable(rows !== undefined);
      }),
    ]);
    for (const result of results) if (result.status === "rejected") throw result.reason;
  }
  useEffect(() => {
    if (!isOpen || !sharedConfigured) return;
    const controller = new AbortController();
    initialRefresh.current = controller;
    void refresh(controller.signal).catch(error => {
      if (!controller.signal.aborted && !running.current) setMessage(String(error));
    });
    return () => { controller.abort(); initialRefresh.current = undefined; };
  }, [isOpen, world]);

  useEffect(() => {
    if (!request) {
      setLoginOpen(false);
      setPendingSave(undefined);
      setBlocked(undefined);
      setMessage("");
      setFilter("");
      setShowDeleted(false);
      setDeletion(undefined);
      return;
    }
    if (request.search === "mapManager.restore") {
      setFilter("");
      setShowDeleted(true);
    }
    if (request.search === "mapManager.openRow" || request.search === "mapManager.rename"
      || request.search === "mapManager.group" || request.search === "mapManager.delete") {
      setFilter("");
      setShowDeleted(false);
    }
    if (!request.save || request.save === handledSave.current) return;
    handledSave.current = request.save;
    startSave(request.save);
  }, [request]);

  async function run(work: () => Promise<void>): Promise<boolean> {
    if (running.current) return false;
    initialRefresh.current?.abort();
    running.current = true;
    setBusy(true);
    setMessage("");
    try {
      await work();
      return true;
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      if (isOpen) setMessage(text);
      else onError(text);
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  function close() {
    if (!running.current) onClose();
  }

  async function recordPublication(head: SharedMapHead) {
    const known = sharedMapHeads(world);
    if ((known.find(other => other.id === head.id)?.revision ?? 0) <= head.revision) {
      setSharedMapHeads(world, [...known.filter(other => other.id !== head.id), head]);
    }
    // The write already succeeded. Refresh the server's author and date independently.
    await refresh().catch(() => undefined);
    setMessage(t("editorShell.shared.savedVersion", { n: head.revision }));
    onChanged();
  }

  async function publish(save: Save, withAssets = false) {
    const body = mapFile(save.id);
    if (!body) throw new Error(t("editorShell.shared.mapFileUnavailable"));
    const previous = save.copy ? undefined : loadedSharedOrigin(world, save.id);
    const id = previous?.id ?? (save.copy ? "copy-" + crypto.randomUUID() : save.id);
    if (deletedMaps.has(id)) throw new Error(t("mapManager.deletedSave"));
    const parsed = parseMap(save.id, body);
    const issues = await checkMapPublication(parsed, withAssets);
    setBlocked(issues.length ? { save, issues } : undefined);
    if (issues.length) return;
    const title = parsed.hasPlace ? `${parsed.place}${MAP_TITLE_SEPARATOR}${parsed.name}` : parsed.name;
    const head = await publishSharedMap(world, id, title, body, previous?.revision ?? (save.copy ? 0 : bundledMaps[world]?.[id] ?? 0),
      save.copy ? undefined : (mine, theirs) => new Promise(resolve => setConflict({ mine, theirs, resolve })));
    rememberSharedOrigin(world, save.id, head);
    if (save.id === map.id) updateMapUrl(parsed);
    if (mapFile(save.id) === body) markSaved(save.id);
    await recordPublication(head);
  }

  function startSave(save: Save) {
    if (!sharedConfigured) {
      setMessage(t("mapManager.offline"));
      return;
    }
    if (!sharedToken()) {
      setPendingSave(save);
      setLoginOpen(true);
      return;
    }
    void run(() => publish(save));
  }

  async function rename(row: MapManagerRow, place: string, name: string) {
    if (row.source === "shared" && !sharedToken()) {
      setLoginOpen(true);
      return false;
    }
    return run(() => renameRow(row, place, name));
  }

  async function renameRow(row: MapManagerRow, place: string, name: string) {
    if (row.source !== "shared" || !row.head) {
      if (!row.localId) return;
      const result = renameMap(row.localId, place, name);
      if ("error" in result) throw new Error(result.error);
      if (row.localId === map.id) onReplaceMap(result.map);
      onChanged();
      setMessage(t("mapDialog.renamed", { place, name }));
      return;
    }
    const from = row.head;
    const body = await readSharedMapFile(world, from);
    let head: SharedMapHead;
    try {
      head = await publishSharedMap(world, from.id, `${place}${MAP_TITLE_SEPARATOR}${name}`, { ...body, place, name }, from.revision);
    } catch (error) {
      if (!(error instanceof SharedHttpError) || error.status !== 409) throw error;
      await refresh().catch(() => undefined);
      throw new Error(t("mapManager.renameConflict"));
    }
    for (const id of mapIds(world)) {
      const loaded = loadedSharedOrigin(world, id);
      if (loaded?.id !== from.id || loaded.revision !== from.revision || hasUnsavedEdits(id)) continue;
      const renamed = renameMap(id, place, name);
      if ("error" in renamed) continue;
      rememberSharedOrigin(world, id, head);
      markSaved(id);
      if (id === map.id) onReplaceMap(renamed.map);
    }
    await recordPublication(head);
  }

  function openRow(row: MapManagerRow) {
    if (running.current) return;
    if (row.active) return close();
    if (hasUnsavedEdits(map.id)) setQuestion({ forMap: map.id, row });
    else void run(() => loadRow(row));
  }

  async function loadRow(row: MapManagerRow) {
    const next = row.localId ? MAPS[row.localId] : row.head && await loadSharedMap(world, row.head);
    if (!next) return;
    onOpenMap(next);
    onClose();
  }

  async function applyDeletion(action: MapDeletion) {
    if (action.kind === "disk") {
      const replacement = action.id === map.id
        ? [WORLDS[world].startMap, ...mapIds(world)].find(id => id !== action.id && Object.hasOwn(MAPS, id)
            && !deletedMaps.has(loadedSharedOrigin(world, id)?.id ?? id))
        : undefined;
      if (action.id === map.id && !replacement) throw new Error(t("mapManager.deleteDiskLast"));
      await deleteMapFromDisk(action.id);
      forgetSharedOrigin(world, action.id);
      if (replacement) onOpenMap(MAPS[replacement]);
      setMessage(t("mapManager.diskDeleted"));
    } else {
      const deleted = action.kind === "delete";
      let head: SharedMapHead;
      try {
        head = await changeSharedMapDeletion(world, action.head, deleted);
      } catch (error) {
        if (!(error instanceof SharedHttpError) || error.status !== 409) throw error;
        await refresh().catch(() => undefined);
        throw new Error(t("mapManager.deletionConflict"));
      }
      const next = tombstones.filter(row => row.id !== head.id);
      if (deleted) next.push(head);
      setTombstones(next);
      cacheMapTombstones(world, next);
      const known = sharedMapHeads(world);
      const heads = known.filter(row => row.id !== head.id);
      if (!deleted) heads.push(head);
      setSharedMapHeads(world, heads);
      await refresh().catch(() => undefined);
      setMessage(t(deleted ? "mapManager.mapDeleted" : "mapManager.mapRestored"));
    }
    onChanged();
  }

  const activeQuestion = question?.forMap === map.id ? question : undefined;
  const locals = isOpen && !showDeleted ? mapIds(world).map(id => {
    const local = MAPS[id];
    const origin = loadedSharedOrigin(world, id);
    return { id, place: local.hasPlace ? local.place : "", name: local.name, bundled: isBundledMap(id),
      origin, revision: origin?.revision ?? bundledMaps[world]?.[id] ?? 0, dirty: hasUnsavedEdits(id) };
  }) : [];
  const rows = isOpen ? mapManagerRows(locals, showDeleted ? [...deletedMaps.values()] : heads, map.id,
    t("mapDialog.noPlace"), t("mapDialog.sharedPlace"), showDeleted ? undefined : new Set(deletedMaps.keys())) : [];
  const confirmAnchors = {
    close: searchAnchor("mapManager.confirmClose"),
    yes: searchAnchor("mapManager.confirmYes"),
    no: searchAnchor("mapManager.confirmNo"),
  };
  const issues = blocked?.save.id === map.id ? blocked.issues : undefined;
  const copy = request?.save?.id === map.id && request.save.copy && !origin;
  return <>
    {isOpen && <Dialog title={title} onClose={close} width="52rem" searchScope="mapManager" closeAnchor={searchAnchor("mapManager.close")}>
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <input {...searchAnchor("mapManager.filter")} type="search" className={`${DIALOG_INPUT} min-w-32 flex-1`} value={filter}
            aria-label={t("mapManager.filter")} placeholder={t("mapManager.filter")} onChange={e => setFilter(e.target.value)} />
          <button {...searchAnchor("mapManager.refresh")} type="button" className={DIALOG_BUTTON} disabled={!sharedConfigured}
            title={t("mapManager.refresh")} aria-label={t("mapManager.refresh")}
            onClick={() => void run(async () => { await refresh(); })}><RefreshCw size={15} aria-hidden="true" /></button>
          <button {...searchAnchor("mapManager.deleted")} type="button" className={DIALOG_BUTTON} disabled={!sharedConfigured}
            aria-pressed={showDeleted} onClick={() => { setShowDeleted(!showDeleted); setFilter(""); }}>
            {t("mapManager.deleted")}
          </button>
          {auth.token && <span className="text-xs text-neutral-300">{auth.signedInName}</span>}
          {auth.token
            ? <button {...searchAnchor("mapManager.account")} type="button" className={DIALOG_BUTTON}
              onClick={() => { auth.signOut(); setBlocked(undefined); }}>{t("editorShell.shared.signOut")}</button>
            : <button {...searchAnchor("mapManager.account")} type="button" className={DIALOG_BUTTON} aria-expanded={loginOpen}
              disabled={!sharedConfigured} onClick={() => { setLoginOpen(!loginOpen); setPendingSave(undefined); }}>
              {t("editorShell.shared.logIn")}
            </button>}
        </div>
        {sharedConfigured && !auth.token && loginOpen && <SharedLoginForm auth={auth} anchors={{
          email: searchAnchor("mapManager.email"), password: searchAnchor("mapManager.password"),
          remember: searchAnchor("mapManager.remember"), submit: searchAnchor("mapManager.signInSubmit"),
        }} onSubmit={() => void run(async () => {
          await auth.signIn();
          setLoginOpen(false);
          setPendingSave(undefined);
          if (pendingSave) await publish(pendingSave);
          else await refresh();
        })} />}
        {showDeleted && deletionAvailable === false
          ? <p className="py-2 text-neutral-300">{t("mapManager.deleteUnavailable")}</p>
          : <MapManagerList key={String(showDeleted)} rows={rows} filter={filter} places={placesOf(world)}
            deleted={showDeleted} onOpen={openRow} onRename={rename} actionFor={row => {
              const action = mapDeletion(row, latest, showDeleted, import.meta.env.DEV);
              if (!action || (action.kind !== "disk" && deletionAvailable === undefined)) return;
              return {
                disabled: action.kind === "disk" ? undefined : !deletionAvailable ? "mapManager.deleteUnavailable"
                  : !auth.token ? "mapManager.deleteSignIn" : undefined,
                run: () => { setQuestion(undefined); setDeletion({ row, action }); },
              };
            }} />}
        <footer className="flex flex-wrap items-center gap-2 border-t border-neutral-700 pt-3">
          <button {...searchAnchor("mapManager.save")} type="button" className={DIALOG_BUTTON}
            disabled={!sharedConfigured && !import.meta.env.DEV} title={t(sharedConfigured ? "editorShell.shared.saveShared" : "mapManager.saveDisk")}
            onClick={() => sharedConfigured ? startSave({ id: map.id, copy }) : onDiskSave()}>
            {t("editorBar.save", { v1: "" })}
          </button>
          <button {...searchAnchor("mapManager.saveAs")} type="button" className={DIALOG_BUTTON}
            title={t(sharedConfigured ? "mapManager.copyShared" : "mapManager.copyLocal")}
            onClick={() => { close(); onSaveAs(sharedConfigured); }}>{t("editorBar.saveAs")}</button>
        </footer>
        {issues && <div>
          <ul aria-live="polite" className="list-disc space-y-1 break-all pl-5 text-amber-300">
            {issues.map(({ id, kind, state }) => <li key={kind + ":" + id}>
              {t(state === "draft" ? "editorShell.shared.draftAsset" : "editorShell.shared.missingAsset", { id })}
            </li>)}
          </ul>
          {blocked && issues.every(issue => issue.state === "draft") &&
            <button {...searchAnchor("mapManager.publishWithAssets")} type="button" className={`${DIALOG_BUTTON} mt-2`}
              onClick={() => void run(() => publish(blocked.save, true))}>{t("editorShell.shared.publishWithAssets")}</button>}
        </div>}
        {(busy || message) && <output aria-live="polite" className="block break-words text-neutral-300">
          {busy ? t("editorShell.shared.working") : message}
        </output>}
      </fieldset>
    </Dialog>}
    {isOpen && deletion && <ConfirmDialog title={title} searchScope="mapConfirm" anchors={{
      ...confirmAnchors,
      yes: deletion.action.kind === "restore" ? searchAnchor("mapManager.confirmRestore") : searchAnchor("mapManager.confirmDelete"),
    }}
      message={t(deletion.action.kind === "disk" ? "mapManager.confirmDiskDelete"
        : deletion.action.kind === "restore" ? "mapManager.confirmRestore" : "mapManager.confirmDelete", { name: deletion.row.name })}
      yes={t(deletion.action.kind === "restore" ? "mapManager.restore" : "mapManager.delete")} no={t("dialog.no")}
      onNo={() => setDeletion(undefined)}
      onYes={() => {
        setDeletion(undefined);
        void run(() => applyDeletion(deletion.action));
      }} />}
    {activeQuestion && !deletion && !conflict && <ConfirmDialog title={title} searchScope="mapConfirm" anchors={confirmAnchors}
      message={"latest" in activeQuestion ? t("editorShell.shared.confirmOpenLatest", { n: activeQuestion.latest.revision }) : t("mapManager.openUnsaved")}
      yes={t("dialog.yes")} no={t("dialog.no")}
      onNo={() => setQuestion(undefined)}
      onYes={() => {
        setQuestion(undefined);
        void run(async () => {
          if ("row" in activeQuestion) await loadRow(activeQuestion.row);
          else {
            onOpenMap(await loadSharedMap(world, activeQuestion.latest));
            onClose();
          }
        });
      }} />}
    {conflict && <ConfirmDialog title={title} searchScope="mapConfirm" anchors={confirmAnchors}
      message={t("editorShell.shared.publishConflict", { mine: conflict.mine, theirs: conflict.theirs })}
      yes={t("dialog.yes")} no={t("dialog.no")}
      onYes={() => { setConflict(undefined); conflict.resolve(true); }}
      onNo={() => { setConflict(undefined); conflict.resolve(false); }} />}
  </>;
}
