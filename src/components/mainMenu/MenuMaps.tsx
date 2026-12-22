// The menu's list of maps (editors only): the newest of each, straight into the game.
import { useEffect, useState } from "react";
import { MAPS } from "../../game/map";
import type { GameMap } from "../../game/types";
import type { WorldId } from "../../game/worlds";
import { t } from "../../i18n";
import { localMapRows } from "../../editor/localMapRows";
import { groupMapManagerRows, mapManagerRows, type MapManagerRow } from "../../editor/mapManagerRows";
import { currentMapTombstones } from "../../editor/mapTombstoneStore";
import { sharedConfigured } from "../../editor/sharedAuth";
import { refreshSharedMapHeads, useSharedMapHeads } from "../../editor/sharedMapHeads";
import { cachedMapTombstones } from "../../editor/sharedMapTombstones";
import { loadSharedMap } from "../../editor/sharedMaps";

export function MenuMaps({ world, onOpen }: { world: WorldId; onOpen: (map: GameMap) => void }) {
  const heads = useSharedMapHeads(world);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!sharedConfigured) return;
    const controller = new AbortController();
    refreshSharedMapHeads(world, { cache: "no-store", signal: controller.signal })
      .catch(reason => { if (!controller.signal.aborted) setError(String(reason)); });
    return () => controller.abort();
  }, [world]);

  const rows = mapManagerRows(localMapRows(world), heads, "", t("mapDialog.noPlace"), t("mapDialog.sharedPlace"),
    new Set(currentMapTombstones(cachedMapTombstones(world), heads).keys()));
  const open = async (row: MapManagerRow) => {
    setBusy(true);
    setError("");
    try {
      const map = row.localId ? MAPS[row.localId] : row.head && await loadSharedMap(world, row.head);
      if (map) onOpen(map);
    } catch (reason) {
      setError(String(reason));
    }
    setBusy(false);
  };
  return (
    <div className="main-menu-page main-menu-maps">
      <input type="search" value={query} placeholder={t("menu.mapsFilter")} aria-label={t("menu.mapsFilter")} onChange={event => setQuery(event.target.value)} />
      {error && <p role="alert">{error}</p>}
      {groupMapManagerRows(rows, query).map(([place, group]) => (
        <div key={place}>
          <h3>{place}</h3>
          {group.map(row => (
            <button key={row.key} type="button" disabled={busy} onClick={() => void open(row)}>
              {row.name}{row.source === "local" && row.dirty ? ` (${t("menu.mapDraft")})` : ""}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
