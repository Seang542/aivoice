import type { TtsRequest } from "@/lib/voices"

/** Generated clips, saved in the browser (IndexedDB) so they survive a reload. */
export type StoredClip = {
  id: string
  createdAt: number
  label: string
  request: TtsRequest
  blob: Blob
  /** How many requests the clip was generated in. */
  parts?: number
}

const DB = "aivoice"
const STORE = "clips"

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function loadClips(): Promise<StoredClip[]> {
  const all = await run<StoredClip[]>("readonly", (s) => s.getAll())
  return all.sort((a, b) => b.createdAt - a.createdAt)
}

export const saveClip = (clip: StoredClip) => run("readwrite", (s) => s.put(clip))
export const deleteClip = (id: string) => run("readwrite", (s) => s.delete(id))
export const clearClips = () => run("readwrite", (s) => s.clear())
