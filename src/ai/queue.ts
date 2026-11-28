/**
 * OFFLINE QUEUE: inputs that need the cloud (a voice note, or an AI checklist on a device without the model) can be
 * saved ON THIS DEVICE (IndexedDB) with the status "Waiting for connection". Never synced, never sent automatically:
 * when the connection returns the user is asked again before anything is sent. Cleared on request.
 */
export interface QueuedItem {
  id: string;
  kind: "audio" | "text";
  label: string;
  createdAt: number;
  /** Audio blob, or the notice text. */
  payload: Blob | string;
  mime: string;
}

const DB = "accessbridge-edge";
const STORE = "waiting";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = run(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export async function enqueue(item: Omit<QueuedItem, "id" | "createdAt">): Promise<QueuedItem> {
  const full: QueuedItem = { ...item, id: crypto.randomUUID(), createdAt: Date.now() };
  await tx("readwrite", (s) => s.put(full));
  return full;
}

export const listQueued = () => tx<QueuedItem[]>("readonly", (s) => s.getAll() as IDBRequest<QueuedItem[]>);
export const removeQueued = (id: string) => tx("readwrite", (s) => s.delete(id));
export const clearQueue = () => tx("readwrite", (s) => s.clear());
