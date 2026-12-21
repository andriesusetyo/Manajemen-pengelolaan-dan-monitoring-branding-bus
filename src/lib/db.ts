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
  owner_id?: string;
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
  owner_id?: string;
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
      owner_id?: string;
      data: Partial<Omit<BootstrapData, 'user' | 'pengguna'>>;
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

const CACHE_KEY_LEGACY = 'bootstrap';
const CACHE_KEY_MASTER = 'meta_master';
const CACHE_KEY_OPERASIONAL = 'meta_operasional';
const CACHE_KEY_TAYANG = 'meta_tayang';

function pickMasterSlice(data: BootstrapData): Partial<Omit<BootstrapData, 'user' | 'pengguna'>> {
  return {
    master: data.master,
    setelan: data.setelan,
    petugasList: data.petugasList || [],
    lastUploadDate: data.lastUploadDate || '',
    hasLegacyRawData: Boolean(data.hasLegacyRawData),
  };
}

function pickOperasionalSlice(data: BootstrapData): Partial<Omit<BootstrapData, 'user' | 'pengguna'>> {
  return {
    orders: data.orders,
    barisOrders: data.barisOrders,
    unitMedia: data.unitMedia,
    tugas: data.tugas || [],
    riwayatJadwal: data.riwayatJadwal || [],
    kunjunganGagal: data.kunjunganGagal || [],
    foto: data.foto || [],
    beritaAcara: data.beritaAcara || [],
  };
}

function pickTayangSlice(data: BootstrapData): Partial<Omit<BootstrapData, 'user' | 'pengguna'>> {
  return {
    unggahanTayang: data.unggahanTayang || [],
    // Baris mentah Dispatch/Realisasi tidak disimpan ke cache lokal agar tetap ringan
    dataDispatch: [],
    dataRealisasi: [],
    tayangHarian: data.tayangHarian || [],
    perpanjangan: data.perpanjangan || [],
    keputusanStop: data.keputusanStop || [],
    penggantian: data.penggantian || [],
  };
}

/** Simpan snapshot terpisah (master, operasional, tayang) tanpa token/PIN ke IndexedDB. */
export async function saveMasterSnapshot(data: BootstrapData): Promise<void> {
  try {
    const db = await getDB();
    const now = new Date().toISOString();
    const ownerId = data.user?.id || '';
    const tx = db.transaction('masterCache', 'readwrite');
    await Promise.all([
      tx.store.put({
        key: CACHE_KEY_MASTER,
        updated_at: now,
        owner_id: ownerId,
        data: pickMasterSlice(data),
      }),
      tx.store.put({
        key: CACHE_KEY_OPERASIONAL,
        updated_at: now,
        owner_id: ownerId,
        data: pickOperasionalSlice(data),
      }),
      tx.store.put({
        key: CACHE_KEY_TAYANG,
        updated_at: now,
        owner_id: ownerId,
        data: pickTayangSlice(data),
      }),
      tx.store.delete(CACHE_KEY_LEGACY),
    ]);
    await tx.done;
  } catch {
    // Abaikan jika IndexedDB diblokir mode privat ketat
  }
}

/** Simpan hanya bagian master/setelan (tidak menulis ulang operasional & tayang). */
export async function saveMasterOnly(data: BootstrapData): Promise<void> {
  try {
    const db = await getDB();
    await db.put('masterCache', {
      key: CACHE_KEY_MASTER,
      updated_at: new Date().toISOString(),
      owner_id: data.user?.id || '',
      data: pickMasterSlice(data),
    });
  } catch {
    // ignore
  }
}

/** Simpan hanya bagian operasional (order, unitMedia, tugas, foto, BA). */
export async function saveOperasionalSnapshot(data: BootstrapData): Promise<void> {
  try {
    const db = await getDB();
    await db.put('masterCache', {
      key: CACHE_KEY_OPERASIONAL,
      updated_at: new Date().toISOString(),
      owner_id: data.user?.id || '',
      data: pickOperasionalSlice(data),
    });
  } catch {
    // ignore
  }
}

/** Simpan bagian tayang (dan metadata tanggal unggah terakhir bila berubah). */
export async function saveTayangSnapshot(
  data: BootstrapData,
  alsoUpdateMeta = false
): Promise<void> {
  try {
    const db = await getDB();
    const now = new Date().toISOString();
    const ownerId = data.user?.id || '';
    const tx = db.transaction('masterCache', 'readwrite');
    const ops: Promise<unknown>[] = [
      tx.store.put({
        key: CACHE_KEY_TAYANG,
        updated_at: now,
        owner_id: ownerId,
        data: pickTayangSlice(data),
      }),
    ];
    if (alsoUpdateMeta) {
      ops.push(
        tx.store.put({
          key: CACHE_KEY_MASTER,
          updated_at: now,
          owner_id: ownerId,
          data: pickMasterSlice(data),
        })
      );
    }
    await Promise.all(ops);
    await tx.done;
  } catch {
    // ignore
  }
}

export async function loadMasterSnapshot(expectedUserId?: string): Promise<{
  updated_at: string;
  data: Omit<BootstrapData, 'user' | 'pengguna'>;
} | null> {
  try {
    const db = await getDB();
    const [mRow, oRow, tRow] = await Promise.all([
      db.get('masterCache', CACHE_KEY_MASTER),
      db.get('masterCache', CACHE_KEY_OPERASIONAL),
      db.get('masterCache', CACHE_KEY_TAYANG),
    ]);

    if (mRow && oRow) {
      // Cegah kebocoran cache antar akun di perangkat bersama
      if (expectedUserId && mRow.owner_id && mRow.owner_id !== expectedUserId) {
        return null;
      }
      if (expectedUserId && oRow.owner_id && oRow.owner_id !== expectedUserId) {
        return null;
      }
      const mData = mRow.data;
      const oData = oRow.data;
      const tData =
        tRow && (!expectedUserId || !tRow.owner_id || tRow.owner_id === expectedUserId)
          ? tRow.data
          : {};
      if (!mData.master || !mData.setelan || !oData.orders || !oData.barisOrders || !oData.unitMedia) {
        return null;
      }
      const latestTs = [mRow.updated_at, oRow.updated_at, tRow?.updated_at || '']
        .filter(Boolean)
        .sort()
        .pop() || mRow.updated_at;
      return {
        updated_at: latestTs,
        data: {
          master: mData.master,
          setelan: mData.setelan,
          petugasList: mData.petugasList || [],
          lastUploadDate: mData.lastUploadDate || '',
          hasLegacyRawData: Boolean(mData.hasLegacyRawData),
          orders: oData.orders,
          barisOrders: oData.barisOrders,
          unitMedia: oData.unitMedia,
          tugas: oData.tugas || [],
          riwayatJadwal: oData.riwayatJadwal || [],
          kunjunganGagal: oData.kunjunganGagal || [],
          foto: oData.foto || [],
          beritaAcara: oData.beritaAcara || [],
          unggahanTayang: tData.unggahanTayang || [],
          dataDispatch: [],
          dataRealisasi: [],
          tayangHarian: tData.tayangHarian || [],
          perpanjangan: tData.perpanjangan || [],
          keputusanStop: tData.keputusanStop || [],
          penggantian: tData.penggantian || [],
        },
      };
    }

    // Fallback migrasi dari kunci lama 'bootstrap' bila ada
    const legacy = await db.get('masterCache', CACHE_KEY_LEGACY);
    if (!legacy) return null;
    if (expectedUserId && legacy.owner_id && legacy.owner_id !== expectedUserId) {
      return null;
    }
    const ld = legacy.data;
    if (!ld.master || !ld.setelan || !ld.orders || !ld.barisOrders || !ld.unitMedia) {
      return null;
    }
    return {
      updated_at: legacy.updated_at,
      data: {
        master: ld.master,
        setelan: ld.setelan,
        orders: ld.orders,
        barisOrders: ld.barisOrders,
        unitMedia: ld.unitMedia,
        tugas: ld.tugas || [],
        riwayatJadwal: ld.riwayatJadwal || [],
        kunjunganGagal: ld.kunjunganGagal || [],
        foto: ld.foto || [],
        beritaAcara: ld.beritaAcara || [],
        unggahanTayang: ld.unggahanTayang || [],
        dataDispatch: [],
        dataRealisasi: [],
        hasLegacyRawData: Boolean(
          ld.hasLegacyRawData ??
            ((ld.dataDispatch || []).length > 0 || (ld.dataRealisasi || []).length > 0)
        ),
        tayangHarian: ld.tayangHarian || [],
        perpanjangan: ld.perpanjangan || [],
        keputusanStop: ld.keputusanStop || [],
        penggantian: ld.penggantian || [],
        petugasList: ld.petugasList || [],
        lastUploadDate: ld.lastUploadDate || '',
      },
    };
  } catch {
    return null;
  }
}

// ==================== DRAFT & LOCAL PHOTOS ====================

function getCurrentStoredUserId(): string {
  try {
    const raw = localStorage.getItem('tj_branding_session_user');
    if (!raw) return '';
    const parsed = JSON.parse(raw) as { id?: string };
    return parsed?.id || '';
  } catch {
    return '';
  }
}

export async function saveFieldDraft(draft: FieldDraft): Promise<void> {
  try {
    const db = await getDB();
    const ownerId = draft.owner_id || getCurrentStoredUserId();
    await db.put('fieldDrafts', ownerId ? { ...draft, owner_id: ownerId } : draft);
  } catch {
    // ignore storage errors
  }
}

export async function loadFieldDraft(tugasId: string): Promise<FieldDraft | null> {
  try {
    const db = await getDB();
    const draft = (await db.get('fieldDrafts', tugasId)) || null;
    if (!draft) return null;
    const currentId = getCurrentStoredUserId();
    if (currentId && draft.owner_id && draft.owner_id !== currentId) {
      return null;
    }
    return draft;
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
    const ownerId = item.owner_id || getCurrentStoredUserId();
    await db.put('localPhotos', ownerId ? { ...item, owner_id: ownerId } : item);
  } catch {
    // ignore
  }
}

export async function getLocalPhotosByTugas(tugasId: string): Promise<LocalPhotoItem[]> {
  try {
    const db = await getDB();
    const all = await db.getAll('localPhotos');
    const currentId = getCurrentStoredUserId();
    return all
      .filter((p) => {
        if (p.tugas_id !== tugasId) return false;
        if (currentId && p.owner_id && p.owner_id !== currentId) return false;
        return true;
      })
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
