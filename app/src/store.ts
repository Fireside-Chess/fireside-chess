// Saved games in IndexedDB (PRD "Game storage"). One store, keyed by game id.
import type { GameRecord } from './record.ts';

const db = new Promise<IDBDatabase>((res, rej) => {
  const r = indexedDB.open('fireside', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('games', { keyPath: 'id' });
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
// Resolves once the transaction has committed, so a saved game is really on disk.
async function tx<R>(mode: IDBTransactionMode, job: (s: IDBObjectStore) => IDBRequest<R>): Promise<R> {
  const t = (await db).transaction('games', mode), r = job(t.objectStore('games'));
  return new Promise((res, rej) => { t.oncomplete = () => res(r.result); t.onerror = t.onabort = () => rej(t.error); });
}
let persisted = false;
export function putGame(g: GameRecord) {
  if (!persisted) { persisted = true; navigator.storage?.persist?.(); } // ask once that the browser not clear it
  return tx('readwrite', (s) => s.put(g));
}
export const getGame = (id: string) => tx<GameRecord | undefined>('readonly', (s) => s.get(id));
export const allGames = () => tx<GameRecord[]>('readonly', (s) => s.getAll());
