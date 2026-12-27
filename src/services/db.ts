/** The browser's own database, where the library and covers are kept on this device. */
import type { Library } from "../model/types";
import { emptyLibrary } from "../model/library";

const STORES = ["artists", "albums", "covers", "photos", "kv"] as const;
type Store = (typeof STORES)[number];

let opening: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("juracd", 1);
    req.onupgradeneeded = () => {
      for (const s of STORES) req.result.createObjectStore(s);
    };
    req.onsuccess = () => {
      const db = req.result;
      // iPhones can drop the connection while the app is in the background: open afresh next time.
      db.onclose = () => (opening = undefined);
      db.onversionchange = () => {
        db.close();
        opening = undefined;
      };
      resolve(db);
    };
    req.onerror = () => {
      opening = undefined;
      reject(req.error);
    };
  });
  return opening;
}

async function transact<T>(stores: Store[], mode: IDBTransactionMode, work: (t: IDBTransaction) => IDBRequest<T> | void): Promise<T | undefined> {
  let db = await open();
  let t: IDBTransaction;
  try {
    t = db.transaction(stores, mode);
  } catch {
    opening = undefined;
    db = await open();
    t = db.transaction(stores, mode);
  }
  return new Promise((resolve, reject) => {
    const req = work(t);
    t.oncomplete = () => resolve(req ? req.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export const dbGet = <T>(store: Store, key: string): Promise<T | undefined> =>
  transact(([store]), "readonly", (t) => t.objectStore(store).get(key) as IDBRequest<T>);

export const dbPut = async (store: Store, key: string, value: unknown): Promise<void> => {
  await transact([store], "readwrite", (t) => void t.objectStore(store).put(value, key));
};

export const dbDelete = async (store: Store, key: string): Promise<void> => {
  await transact([store], "readwrite", (t) => void t.objectStore(store).delete(key));
};

export async function loadLibrary(): Promise<Library> {
  const lib = emptyLibrary();
  const artists = await transact(["artists"], "readonly", (t) => t.objectStore("artists").getAll());
  const albums = await transact(["albums"], "readonly", (t) => t.objectStore("albums").getAll());
  for (const a of artists ?? []) lib.artists[a.id] = a;
  for (const a of albums ?? []) if (lib.artists[a.artist]) lib.albums[a.id] = a;
  return lib;
}

/** Write just the records that differ between two versions of the library, all or nothing. */
export async function saveChanges(before: Library, after: Library): Promise<void> {
  await transact(["artists", "albums"], "readwrite", (t) => {
    for (const s of ["artists", "albums"] as const) {
      const store = t.objectStore(s);
      for (const [id, rec] of Object.entries(after[s])) if (before[s][id] !== rec) store.put(rec, id);
      for (const id of Object.keys(before[s])) if (!(id in after[s])) store.delete(id);
    }
  });
}
