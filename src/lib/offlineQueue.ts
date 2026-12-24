import { apiCall } from './api';
import { listUploadQueue, updateUploadQueueItem, type UploadQueueItem } from './db';
import type { BeritaAcaraRecord, FotoRecord, OrderRecord, Tugas, UnitMedia } from '../types';

export interface QueueSyncCallbacks {
  onFotoSynced?: (foto: FotoRecord) => void;
  onBASynced?: (res: { beritaAcara: BeritaAcaraRecord; tugas: Tugas; unitMedia?: UnitMedia[]; order?: OrderRecord | null }) => void;
  onProgress?: (current: UploadQueueItem) => void;
}

export interface QueueSyncSummary {
  sent: number;
  failed: number;
  skippedOffline: boolean;
}

let running = false;

/**
 * Mengirim antrean unggah IndexedDB secara berurutan (satu per satu).
 * Tidak memakai Background Sync API agar stabil di iOS/Safari & Android.
 * Bersifat idempoten di backend berdasarkan client_id.
 */
export async function processUploadQueue(
  onlyClientId?: string,
  callbacks?: QueueSyncCallbacks
): Promise<QueueSyncSummary> {
  if (running) return { sent: 0, failed: 0, skippedOffline: false };
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { sent: 0, failed: 0, skippedOffline: true };
  }

  running = true;
  let sent = 0;
  let failed = 0;

  try {
    const all = await listUploadQueue();
    // Urutkan kronologis agar FOTO terkirim lebih dulu sebelum BA
    const candidates = all
      .filter((i) => i.status !== 'SELESAI')
      .filter((i) => (onlyClientId ? i.client_id === onlyClientId : true))
      .sort((a, b) => {
        const order = { FOTO: 1, TTD: 2, BA: 3 };
        if (order[a.kind] !== order[b.kind]) return order[a.kind] - order[b.kind];
        return a.created_at.localeCompare(b.created_at);
      });

    for (const item of candidates) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return { sent, failed, skippedOffline: true };
      }

      const sending: UploadQueueItem = { ...item, status: 'MENGIRIM', error: undefined };
      await updateUploadQueueItem(sending);
      callbacks?.onProgress?.(sending);

      if (item.action === 'uploadFoto') {
        const res = await apiCall<FotoRecord>('uploadFoto', item.payload);
        if (res.ok && res.data) {
          await updateUploadQueueItem({
            ...item,
            status: 'SELESAI',
            synced_at: new Date().toISOString(),
            error: undefined,
          });
          callbacks?.onFotoSynced?.(res.data);
          sent++;
        } else {
          await updateUploadQueueItem({
            ...item,
            status: 'GAGAL',
            retries: item.retries + 1,
            error: res.error || 'Gagal mengunggah foto.',
          });
          failed++;
        }
      } else if (item.action === 'uploadTandaTangan') {
        const res = await apiCall('uploadTandaTangan', item.payload);
        if (res.ok) {
          await updateUploadQueueItem({
            ...item,
            status: 'SELESAI',
            synced_at: new Date().toISOString(),
            error: undefined,
          });
          sent++;
        } else {
          await updateUploadQueueItem({
            ...item,
            status: 'GAGAL',
            retries: item.retries + 1,
            error: res.error || 'Gagal mengunggah tanda tangan.',
          });
          failed++;
        }
      } else if (item.action === 'submitBeritaAcara') {
        const res = await apiCall<{ beritaAcara: BeritaAcaraRecord; tugas: Tugas; unitMedia?: UnitMedia[]; order?: OrderRecord | null }>(
          'submitBeritaAcara',
          item.payload
        );
        if (res.ok && res.data) {
          await updateUploadQueueItem({
            ...item,
            status: 'SELESAI',
            synced_at: new Date().toISOString(),
            error: undefined,
          });
          callbacks?.onBASynced?.(res.data);
          sent++;
        } else {
          await updateUploadQueueItem({
            ...item,
            status: 'GAGAL',
            retries: item.retries + 1,
            error: res.error || 'Gagal mengirim Berita Acara.',
          });
          failed++;
        }
      }
    }
  } finally {
    running = false;
  }

  return { sent, failed, skippedOffline: false };
}
