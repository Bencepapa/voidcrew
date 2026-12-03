import { assetIsRetired, subscribeAssetRetirements } from "../editor/assetRetirements";
import { commonRepoBuiltin, repoShops as bundled } from "./commonRepo";
// The shops a game knows. Sources, a later one replacing an earlier one with the same id:
// (a) the json files bundled in src/shops (the id is the file's "id", else its name without the extension;
//     `npm run pull:shared` also writes the published shops there),
// (b) the shops the shared store has (loaded in the background by editor/sharedCommon.ts),
// (c) the local drafts of the Shops category of the Asset Manager (IndexedDB, see editor/shopDrafts.ts), so an
//     edit can be tried in the game at once.
import { useSyncExternalStore } from "react";
import { getShopDrafts, subscribeShopDrafts } from "../editor/shopDrafts";
import { shopFromDraft } from "../editor/shopEdit";
import type { ShopDef } from "./shop";

let shared: ReadonlyMap<string, ShopDef> = new Map();
const draftShops = () => new Map(getShopDrafts().map(d => [d.id, shopFromDraft(d)] as const));
let drafts: ReadonlyMap<string, ShopDef> = draftShops();
let shops = new Map([...bundled, ...shared, ...drafts]);
const listeners = new Set<() => void>();
let idList: readonly string[] | null = null;

function rebuild() {
  shops = new Map([...getBundledShops(), ...getSharedShops(), ...drafts]);
  idList = null;
  for (const l of listeners) l();
}

/** Replaces the shared layer (what the store has now). */
export function setSharedShops(next: ReadonlyMap<string, ShopDef>) {
  shared = next;
  rebuild();
}
subscribeShopDrafts(() => { drafts = draftShops(); rebuild(); });
export const subscribeShops = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };

/** The shop as it is defined (its starting stock); undefined if there is none with this id. */
export const getShopDef = (id: string): ShopDef | undefined => shops.get(id);
export const getShopIds = (): ReadonlySet<string> => new Set(shops.keys());

/** The layers one by one (the editor shows where a shop comes from; a later layer replaces an earlier one in the game). */
export const getBundledShops = (): ReadonlyMap<string, ShopDef> => new Map([...bundled].filter(([id]) => commonRepoBuiltin("shop", id) || !assetIsRetired({ kind: "shop", id })));
export const getSharedShops = (): ReadonlyMap<string, ShopDef> => new Map([...shared].filter(([id]) => !assetIsRetired({ kind: "shop", id })));

subscribeAssetRetirements(rebuild);

/** The known shop ids, sorted (the editor's selectors; re-rendered when a layer changes). */
export function useShopIds(): readonly string[] {
  return useSyncExternalStore(subscribeShops, () => (idList ??= [...shops.keys()].sort()));
}
