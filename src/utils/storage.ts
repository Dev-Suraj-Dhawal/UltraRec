import type { ExportFormat, Recording } from './recorder';

const DB_NAME = 'ultrarec_studio_db';
const DB_VERSION = 1;
const STORE_NAME = 'recordings';

interface StoredRecording {
  id: string;
  blob: Blob;
  name: string;
  duration: number;
  size: number;
  timestamp: number;
  format: ExportFormat;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not supported'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadSavedRecordings(): Promise<Recording[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (Array.isArray(req.result) ? req.result : [])
          .filter((row): row is StoredRecording =>
            Boolean(
              row &&
              typeof row.id === 'string' &&
              typeof row.name === 'string' &&
              row.blob instanceof Blob &&
              typeof row.timestamp === 'number'
            )
          )
          .sort((a, b) => b.timestamp - a.timestamp);
        resolve(
          rows.map(row => ({
            ...row,
            url: URL.createObjectURL(row.blob),
          }))
        );
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveRecordingToDb(rec: Recording): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const item: StoredRecording = {
        id: rec.id,
        blob: rec.blob,
        name: rec.name,
        duration: rec.duration,
        size: rec.size,
        timestamp: rec.timestamp,
        format: rec.format,
      };
      const req = store.put(item);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore storage quota or private mode errors
  }
}

export async function updateRecordingNameInDb(id: string, name: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const row = getReq.result as StoredRecording | undefined;
        if (!row) {
          resolve();
          return;
        }
        row.name = name;
        const putReq = store.put(row);
        putReq.onsuccess = () => resolve();
        putReq.onerror = () => reject(putReq.error);
      };
      getReq.onerror = () => reject(getReq.error);
    });
  } catch {
    // Ignore storage errors
  }
}

export async function deleteRecordingFromDb(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore storage errors
  }
}

export async function clearAllRecordingsInDb(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore storage errors
  }
}
