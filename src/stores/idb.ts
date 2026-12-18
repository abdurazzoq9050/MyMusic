/**
 * The app's IndexedDB: one key-value store for anything too big for localStorage.
 * `act` may make several requests; they share a transaction, and the last one is the result.
 */
export function idb<T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('razzmuzz', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('files')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('files', mode)
      const request = act(tx.objectStore('files'))
      tx.oncomplete = () => { db.close(); resolve(request.result) }
      tx.onabort = () => { db.close(); reject(tx.error ?? request.error) }
    }
  })
}
