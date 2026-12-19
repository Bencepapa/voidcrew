// The GLB files of unpublished model props: kept in this browser (IndexedDB),
// as a draft's definition only names them ("draft:<key>").

import { setDraftModelSource } from "../render/viewport/propModelAsset";

const STORE = "models";
// (without IndexedDB - a private window that forbids it - they last as long as the page)
const memory = new Map<string, ArrayBuffer>();

function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("voidcrew-prop-models", 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(STORE, mode);
      const request = action(tx.objectStore(STORE));
      tx.oncomplete = () => { db.close(); resolve(request.result); };
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}

/** Keeps a new file and returns the ref a draft's definition names it by. */
export async function saveDraftModel(data: ArrayBuffer): Promise<string> {
  const ref = `draft:${crypto.randomUUID()}`;
  memory.set(ref, data);
  await run("readwrite", (store) => store.put(data, ref)).catch((error) => console.warn("[prop model] not saved:", error));
  return ref;
}

export async function loadDraftModel(ref: string): Promise<ArrayBuffer | undefined> {
  return memory.get(ref) ?? run<ArrayBuffer | undefined>("readonly", (store) => store.get(ref)).catch(() => undefined);
}

export async function dropDraftModel(ref: string) {
  if (!ref.startsWith("draft:")) return;
  memory.delete(ref);
  await run("readwrite", (store) => store.delete(ref)).catch(() => undefined);
}

setDraftModelSource(loadDraftModel);
