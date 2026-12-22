import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";
import { t } from "../i18n";
import { attachmentKey, initialAttachment, pick, tickAttachments, type AttachmentEntry, type AttachmentRecord } from "./attachmentState";
import { gameClock } from "./clock";
import { ITEM_TYPES } from "./items";
import { itemName } from "./itemRules";
import { clearLevelKeys } from "./levelRestart";
import { attachmentContext } from "./mapEnvironment";
import { floorHeight } from "./mapGeometry";
import { clickPickup, inPickupReach } from "./pickupMode";
import { PROP_TYPES } from "./props";
import type { GameMap, Vec2 } from "./types";

interface AttachmentEnv {
  // the ones of a saved game (read once, at the start)
  saved?: readonly [string, AttachmentRecord][];
  active: boolean;
  scope: string;
  loadRevision: number;
  levelRevision: number;
  mapRef: RefObject<GameMap>;
  fullMapRef: RefObject<GameMap>;
  posRef: RefObject<Vec2>;
  elevationRef: RefObject<number>;
  readFlags: () => ReadonlySet<string>;
  busy: () => boolean;
  pushLog: (text: string, kind: "warn" | "success") => void;
  onPickup: (item: string, count: number) => void;
}

const viewKey = (index: number, id: string) => `${index}:${id}`;
const MAX_LOAD_TICKS = 50;

export function useAttachments(env: AttachmentEnv) {
  const { active, scope, loadRevision, levelRevision } = env;
  const envRef = useRef(env);
  envRef.current = env;
  const records = useRef(new Map<string, AttachmentRecord>(env.saved)).current;
  const entries = useRef(new Map<string, AttachmentEntry>()).current;
  const keys = useRef(new Map<string, string>()).current;
  const attachmentPresenceRef = useRef<ReadonlySet<string>>(new Set());
  const loaded = useRef<{ scope: string; loadRevision: number; levelRevision: number } | null>(null);

  useLayoutEffect(() => {
    keys.clear();
    entries.clear();
    const present = new Set<string>();
    attachmentPresenceRef.current = present;
    if (!active) return;

    const { mapRef, fullMapRef, readFlags } = envRef.current;
    const map = mapRef.current;
    const fullIndices = new Map((fullMapRef.current.props ?? []).map((spec, index) => [spec, index]));
    map.props?.forEach((spec, index) => {
      const fullIndex = fullIndices.get(spec);
      const type = PROP_TYPES[spec.prop];
      if (fullIndex === undefined || type?.kind !== "billboard") return;
      for (const att of type.attachments ?? []) {
        const key = attachmentKey(scope, spec.uid ?? fullIndex, att.id);
        keys.set(viewKey(index, att.id), key);
        entries.set(key, { att, chanceMul: spec.chanceMul });
      }
    });

    const now = gameClock.now();
    const ctx = attachmentContext(map, readFlags());
    const previous = loaded.current;
    if (previous?.scope !== scope || previous.loadRevision !== loadRevision || previous.levelRevision !== levelRevision) {
      // Only a level load can advance existing regrowth schedules.
      const due = new Map(entries);
      for (let step = 0; step < MAX_LOAD_TICKS; step++) {
        for (const [key, { att }] of due) {
          const record = records.get(key);
          if (!record || record.present || record.nextAt === undefined || record.nextAt > now || att.pickup === null) {
            due.delete(key);
          }
        }
        if (!due.size) break;
        tickAttachments({ entries: due, records }, now, ctx);
      }
      loaded.current = { scope, loadRevision, levelRevision };
    }

    for (const [view, key] of keys) {
      const record = records.get(key) ?? initialAttachment(key, entries.get(key)!, now, ctx);
      records.set(key, record);
      if (record.present) present.add(view);
    }
  }, [active, scope, loadRevision, levelRevision, entries, keys, records]);

  const clearAttachments = useCallback((level?: string) => {
    if (level === undefined) {
      records.clear();
    } else {
      const keep = clearLevelKeys(new Set(records.keys()), level);
      for (const key of records.keys()) if (!keep.has(key)) records.delete(key);
    }
    loaded.current = null;
  }, [records]);

  const pickUpAttachment = useCallback((index: number, id: string) => {
    const e = envRef.current;
    const view = viewKey(index, id);
    const key = keys.get(view);
    if (!e.active || key === undefined || !records.get(key)?.present) return;
    const map = e.mapRef.current;
    const spec = map.props?.[index];
    const type = spec && PROP_TYPES[spec.prop];
    const att = entries.get(key)?.att;
    if (!spec || type?.kind !== "billboard" || !att?.pickup || !Object.hasOwn(ITEM_TYPES, att.pickup)) return;

    // the level the prop stands on (not the attachment's height on it): what the party must reach
    const height = floorHeight(map, spec.cell.x, spec.cell.y) + (spec.elevation ?? 0);
    const outcome = clickPickup({
      taken: false,
      busy: e.busy(),
      reach: inPickupReach(e.posRef.current, e.elevationRef.current, spec.cell, height),
    });
    if (outcome === "far") e.pushLog(t("pickup.tooFar"), "warn");
    if (outcome !== "take" || !pick({ records, entries }, key, gameClock.now())) return;

    const present = new Set(attachmentPresenceRef.current);
    present.delete(view);
    attachmentPresenceRef.current = present;
    const count = att.count ?? 1;
    e.pushLog(t("emitter.rewardItems", { items: `${count} × ${itemName(att.pickup)}` }), "success");
    e.onPickup(att.pickup, count);
  }, [entries, keys, records]);

  const saveAttachments = useCallback(() => [...records], [records]);

  return { attachmentPresenceRef, pickUpAttachment, clearAttachments, saveAttachments };
}
