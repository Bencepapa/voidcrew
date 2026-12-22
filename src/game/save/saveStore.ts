// The saves, kept in this browser in a database of their own (a save is too big for localStorage).
import { parseSave, type SaveGame } from "./saveFormat";

const STORE = "saves";
let opened: Promise<IDBDatabase> | undefined;
const open = () => opened ??= new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open("voidcrew-saves", 1);
  request.onupgradeneeded = () => { request.result.createObjectStore(STORE, { keyPath: "id" }); };
  request.onsuccess = () => {
    const db = request.result;
    db.onversionchange = () => { db.close(); opened = undefined; };
    resolve(db);
  };
  request.onerror = () => { opened = undefined; reject(request.error); };
});

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = work(tx.objectStore(STORE));
    // (a write counts when the transaction commits: that is where a full storage shows)
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = tx.onerror = () => reject(tx.error ?? request.error);
  });
}

export const saveStore = {
  /** Newest first. */
  all: async (): Promise<SaveGame[]> =>
    (await run<unknown[]>("readonly", store => store.getAll())).flatMap(value => parseSave(value) ?? []).sort((a, b) => b.at - a.at),
  put: (save: SaveGame) => run("readwrite", store => store.put(save)),
  remove: (id: string) => run("readwrite", store => store.delete(id)),
};
