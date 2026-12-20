import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  BootstrapData,
  ChecklistKerusakanItem,
  ChecklistNoteItem,
  FotoKategori,
} from '../types';

export interface UploadQueueItem {
  client_id: string;
  tugas_id: string;
  kind: 'FOTO' | 'TTD' | 'BA';
  filename: string;
  action: 'uploadFoto' | 'uploadTandaTangan' | 'submitBeritaAcara';
  payload: Record<string, unknown>;
  size_kb: number;
  status: 'MENUNGGU' | 'MENGIRIM' | 'GAGAL' | 'SELESAI';
  created_at: string;
  synced_at?: string;
  retries: number;
  error?: string;
}

export interface LocalPhotoItem {
  client_id: string;
  tugas_id: string;
  kategori: FotoKategori;
  sisi: string;
  waktu_ambil: string;
  depo_pool: string;
  stamped_data_url: string;
  unstamped_data_url: string; // ~800px tanpa stempel untuk render vektor di PDF BA
  ukuran_kb: number;
  created_at: string;
}

export interface FieldDraft {
  tugas_id: string;
  waktu_mulai: string;
  waktu_selesai: string;
  depo_pool: string;
  checklist_kerusakan: ChecklistKerusakanItem[];
  checklist_note: ChecklistNoteItem[];
  uraian_manual?: string;
  nama_mitra: string;
  bidang_mitra: string;
  nama_k3: string;
  nik_k3: string;
  ttd_petugas: string;
  ttd_mitra: string;
  ttd_k3: string;
  ttd_locked: boolean;
  updated_at: string;
}

interface BrandingDB extends DBSchema {
  masterCache: {
    key: string;
    value: {
      key: string;
      updated_at: string;
      data: Omit<BootstrapData, 'user' | 'pengguna'>;
    };
  };
  uploadQueue: {
    key: string;
    value: UploadQueueItem;
  };
  localPhotos: {
    key: string;
    value: LocalPhotoItem;
  };
  fieldDrafts: {
    key: string;
    value: FieldDraft;
  };
}

let dbPromise: Promise<IDBPDatabase<BrandingDB>> | null = null;

function getDB() {
  if (!dbPromise) {
    dbPromise = openDB<BrandingDB>('branding-armada-tj-v1', 2, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('masterCache')) {
          db.createObjectStore('masterCache', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('uploadQueue')) {
          db.createObjectStore('uploadQueue', { keyPath: 'client_id' });
        }
        if (!db.objectStoreNames.contains('localPhotos')) {
          db.createObjectStore('localPhotos', { keyPath: 'client_id' });
        }
        if (!db.objectStoreNames.contains('fieldDrafts')) {
          db.createObjectStore('fieldDrafts', { keyPath: 'tugas_id' });
        }
      },
    });
  }
  return dbPromise;
}

/** Minta penyimpanan persisten agar IndexedDB tidak mudah dihapus oleh browser HP (terutama iOS/Safari). */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
    try {
      return await navigator.storage.persist();
    } catch {
      return false;
    }
  }
  return false;
}

/** Simpan snapshot data master & referensi (tanpa token/PIN) ke IndexedDB untuk akses offline. */
export async function saveMasterSnapshot(data: BootstrapData): Promise<void> {
  try {
    const db = await getDB();
    await db.put('masterCache', {
      key: 'bootstrap',
      updated_at: new Date().toISOString(),
      data: {
        master: data.master,
        setelan: data.setelan,
        orders: data.orders,
        barisOrders: data.barisOrders,
        unitMedia: data.unitMedia,
        tugas: data.tugas || [],
        riwayatJadwal: data.riwayatJadwal || [],
        kunjunganGagal: data.kunjunganGagal || [],
        foto: data.foto || [],
        beritaAcara: data.beritaAcara || [],
        unggahanTayang: data.unggahanTayang || [],
        dataDispatch: data.dataDispatch || [],
        dataRealisasi: data.dataRealisasi || [],
        tayangHarian: data.tayangHarian || [],
        perpanjangan: data.perpanjangan || [],
        keputusanStop: data.keputusanStop || [],
        penggantian: data.penggantian || [],
        petugasList: data.petugasList || [],
        lastUploadDate: data.lastUploadDate || '',
      },
    });
  } catch {
    // Abaikan jika IndexedDB diblokir mode privat ketat
  }
}

export async function loadMasterSnapshot(): Promise<{
  updated_at: string;
  data: Omit<BootstrapData, 'user' | 'pengguna'>;
} | null> {
  try {
    const db = await getDB();
    const row = await db.get('masterCache', 'bootstrap');
    if (!row) return null;
    return { updated_at: row.updated_at, data: row.data };
  } catch {
    return null;
  }
}

// ==================== DRAFT & LOCAL PHOTOS ====================

export async function saveFieldDraft(draft: FieldDraft): Promise<void> {
  try {
    const db = await getDB();
    await db.put('fieldDrafts', draft);
  } catch {
    // ignore storage errors
  }
}

export async function loadFieldDraft(tugasId: string): Promise<FieldDraft | null> {
  try {
    const db = await getDB();
    return (await db.get('fieldDrafts', tugasId)) || null;
  } catch {
    return null;
  }
}

export async function deleteFieldDraft(tugasId: string): Promise<void> {
  try {
    const db = await getDB();
    await db.delete('fieldDrafts', tugasId);
  } catch {
    // ignore
  }
}

export async function saveLocalPhoto(item: LocalPhotoItem): Promise<void> {
  try {
    const db = await getDB();
    await db.put('localPhotos', item);
  } catch {
    // ignore
  }
}

export async function getLocalPhotosByTugas(tugasId: string): Promise<LocalPhotoItem[]> {
  try {
    const db = await getDB();
    const all = await db.getAll('localPhotos');
    return all
      .filter((p) => p.tugas_id === tugasId)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  } catch {
    return [];
  }
}

export async function deleteLocalPhoto(clientId: string): Promise<void> {
  try {
    const db = await getDB();
    await db.delete('localPhotos', clientId);
  } catch {
    // ignore
  }
}

// ==================== UPLOAD QUEUE ====================

export async function enqueueUpload(item: UploadQueueItem): Promise<void> {
  const db = await getDB();
  await db.put('uploadQueue', item);
}

export async function listUploadQueue(): Promise<UploadQueueItem[]> {
  try {
    const db = await getDB();
    const all = await db.getAll('uploadQueue');
    return all.sort((a, b) => b.created_at.localeCompare(a.created_at));
  } catch {
    return [];
  }
}

export async function updateUploadQueueItem(item: UploadQueueItem): Promise<void> {
  const db = await getDB();
  await db.put('uploadQueue', item);
}

export async function deleteUploadQueueItem(clientId: string): Promise<void> {
  const db = await getDB();
  await db.delete('uploadQueue', clientId);
}

export async function clearCompletedUploads(): Promise<void> {
  const db = await getDB();
  const all = await db.getAll('uploadQueue');
  const tx = db.transaction('uploadQueue', 'readwrite');
  for (const item of all) {
    if (item.status === 'SELESAI') {
      await tx.store.delete(item.client_id);
    }
  }
  await tx.done;
}

export async function getPendingQueueCount(): Promise<number> {
  try {
    const db = await getDB();
    const all = await db.getAll('uploadQueue');
    return all.filter((i) => i.status !== 'SELESAI').length;
  } catch {
    return 0;
  }
}
