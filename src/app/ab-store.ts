import type { Run } from '../contracts';
import type { AbPlace } from './ab';
import { Tape, FRAME_FLOATS } from '../modes/recorder';

type StoredRun = Omit<Run, 'log'> & { log: Pick<Tape, 'data' | 'base' | 'changes'> };
export interface SavedComparison {
  version: number;
  home: Omit<AbPlace, 'track'> & { track: string };
  a: StoredRun[];
  b: StoredRun[];
}
export function storeRun(run: Run): StoredRun {
  const { log } = run;
  if (!(log instanceof Tape)) throw new Error('Gravação incompatível');
  return { ...run, log };
}
export function restoreRun(run: StoredRun): Run {
  const { data, base, changes } = run.log;
  if (
    !(data instanceof Float32Array) ||
    !data.length ||
    data.length % FRAME_FLOATS ||
    !Array.isArray(changes)
  )
    throw new Error('Gravação inválida');
  return { ...run, log: new Tape(data, base, changes) };
}

// Uma transação por alteração. A cópia estruturada preserva os buffers sem conversão para JSON.
export function openComparison(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('porto-jacui.ab', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('comparison');
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Banco ocupado'));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}
export function readComparison(db: IDBDatabase): Promise<SavedComparison | undefined> {
  return new Promise((resolve, reject) => {
    const req = db.transaction('comparison').objectStore('comparison').get('current');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export function writeComparison(db: IDBDatabase, value: SavedComparison | null): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('comparison', 'readwrite');
    const store = tx.objectStore('comparison');
    if (value) store.put(value, 'current');
    else store.delete('current');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
