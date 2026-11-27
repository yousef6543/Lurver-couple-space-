import {
  createStarterOverlayNotes,
  type OverlayNote,
} from './overlayNotesLogic';

const DB_NAME = 'syasya-yousef-overlay-notes-v1';
const STORE_NAME = 'state';
const RECORD_KEY = 'notes_list';
const FALLBACK_LS_KEY = 'ss-overlay-notes-fallback-v1';

function openNotesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function loadOverlayNotes(): Promise<OverlayNote[]> {
  try {
    const db = await openNotesDb();
    const loaded = await new Promise<OverlayNote[] | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(RECORD_KEY);
      req.onsuccess = () => {
        const val = req.result;
        resolve(Array.isArray(val) ? (val as OverlayNote[]) : null);
      };
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (loaded !== null) return loaded;
  } catch {
    // Fallback to localStorage below
  }

  try {
    const raw = localStorage.getItem(FALLBACK_LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as OverlayNote[];
    }
  } catch {
    // Ignore storage errors
  }

  const starter = createStarterOverlayNotes();
  await saveOverlayNotes(starter);
  return starter;
}

export async function saveOverlayNotes(notes: OverlayNote[]): Promise<void> {
  let savedToIdb = false;
  try {
    const db = await openNotesDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(notes, RECORD_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    db.close();
    savedToIdb = true;
  } catch {
    // Fallback below
  }

  if (!savedToIdb) {
    try {
      localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(notes));
    } catch {
      // Ignore quota exceeded on fallback
    }
  }
}

export function triggerMediaDownload(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read file.'));
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}
