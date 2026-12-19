import { getSupabase } from '../auth/supabaseClient';

export type LibraryStorage = 'device' | 'cloud';
export interface LibraryBook {
  id: string;
  title: string;
  author: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  storage: LibraryStorage;
  progress: number;
  isFinished: boolean;
  /** Global books are internet-referenced: plot point outsourcing for them is grounded in live web sources. */
  isGlobal: boolean;
  note: string;
  createdAt: string;
  updatedAt: string;
  storagePath?: string;
}

const DB_NAME = 'folio_reader_library_v1';
const STORE_NAME = 'books';
const BUCKET = 'folio-library';
const STORAGE_PREFERENCE_KEY = 'folio_library_storage_preference_v1';

/** The remembered destination for newly added source books. Existing books never move when this changes. */
export function getPreferredLibraryStorage(): LibraryStorage {
  try {
    return localStorage.getItem(STORAGE_PREFERENCE_KEY) === 'cloud' ? 'cloud' : 'device';
  } catch {
    return 'device';
  }
}

export function setPreferredLibraryStorage(storage: LibraryStorage): void {
  try {
    localStorage.setItem(STORAGE_PREFERENCE_KEY, storage);
  } catch {
    // Keep the current in-memory choice even when browser storage is unavailable.
  }
}

type LocalRecord = LibraryBook & { blob: Blob };

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open the device library.'));
  });
}

async function localRequest<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode);
    const request = action(tx.objectStore(STORE_NAME));
    request.onsuccess = () => resolve(request.result as T);
    request.onerror = () => reject(request.error || new Error('Device library operation failed.'));
    tx.oncomplete = () => db.close();
    tx.onerror = () => { db.close(); reject(tx.error || new Error('Device library transaction failed.')); };
  });
}

function rowToBook(row: any): LibraryBook {
  return {
    id: row.id,
    title: row.title,
    author: row.author || 'Unknown author',
    fileName: row.file_name,
    fileType: row.file_type,
    fileSize: Number(row.file_size || 0),
    storage: 'cloud',
    progress: Number(row.progress || 0),
    isFinished: Boolean(row.is_finished),
    isGlobal: Boolean(row.is_global),
    note: row.note || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    storagePath: row.storage_path,
  };
}

export async function listDeviceBooks(): Promise<LibraryBook[]> {
  const records = await localRequest<LocalRecord[]>('readonly', (store) => store.getAll());
  return records.map(({ blob: _blob, ...book }) => book).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getDeviceBookBlob(id: string): Promise<Blob> {
  const row = await localRequest<LocalRecord | undefined>('readonly', (store) => store.get(id));
  if (!row) throw new Error('This book is no longer in your device library.');
  return row.blob;
}

export async function saveDeviceBook(book: LibraryBook, blob: Blob): Promise<void> {
  await localRequest<IDBValidKey>('readwrite', (store) => store.put({ ...book, storage: 'device', blob }));
}

export async function deleteDeviceBook(id: string): Promise<void> {
  await localRequest<undefined>('readwrite', (store) => store.delete(id));
}

export async function listCloudBooks(): Promise<LibraryBook[]> {
  const { data, error } = await getSupabase().from('library_books').select('*').order('updated_at', { ascending: false });
  if (error) throw error;
  return (data || []).map(rowToBook);
}

export async function getCloudBookBlob(book: LibraryBook): Promise<Blob> {
  if (!book.storagePath) throw new Error('This cloud book is missing its private storage path.');
  const { data, error } = await getSupabase().storage.from(BUCKET).download(book.storagePath);
  if (error || !data) throw error || new Error('Could not download this book from your private library.');
  return data;
}

export async function saveCloudBook(book: LibraryBook, blob: Blob, ownerId: string): Promise<void> {
  const client = getSupabase();
  const storagePath = `${ownerId}/${book.id}/${encodeURIComponent(book.fileName)}`;
  const { error: uploadError } = await client.storage.from(BUCKET).upload(storagePath, blob, {
    contentType: book.fileType || 'application/octet-stream',
    upsert: false,
  });
  if (uploadError) throw uploadError;
  const { error: rowError } = await client.from('library_books').insert({
    id: book.id,
    owner_id: ownerId,
    title: book.title,
    author: book.author,
    file_name: book.fileName,
    file_type: book.fileType,
    file_size: book.fileSize,
    storage_path: storagePath,
    progress: book.progress,
    is_finished: book.isFinished,
    is_global: book.isGlobal ?? false,
    note: book.note,
  });
  if (rowError) {
    await client.storage.from(BUCKET).remove([storagePath]);
    throw rowError;
  }
}

export async function updateCloudBook(book: LibraryBook): Promise<void> {
  const { error } = await getSupabase().from('library_books').update({
    title: book.title,
    author: book.author,
    progress: book.progress,
    is_finished: book.isFinished,
    is_global: book.isGlobal ?? false,
    note: book.note,
    updated_at: new Date().toISOString(),
  }).eq('id', book.id);
  if (error) throw error;
}

export async function deleteCloudBook(book: LibraryBook): Promise<void> {
  const client = getSupabase();
  const { error } = await client.from('library_books').delete().eq('id', book.id);
  if (error) throw error;
  if (book.storagePath) {
    const { error: storageError } = await client.storage.from(BUCKET).remove([book.storagePath]);
    if (storageError) throw storageError;
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
