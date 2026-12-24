import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  RefreshCw,
  Trash2,
  UploadCloud,
  WifiOff,
} from 'lucide-react';
import {
  clearCompletedUploads,
  deleteUploadQueueItem,
  listUploadQueue,
  type UploadQueueItem,
} from '../../lib/db';
import { processUploadQueue } from '../../lib/offlineQueue';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { formatTanggalID } from '../../lib/utils';
import type { BeritaAcaraRecord, FotoRecord, OrderRecord, Tugas, UnitMedia } from '../../types';

interface AntreanViewProps {
  onFotoSynced: (foto: FotoRecord) => void;
  onBASynced: (res: { beritaAcara: BeritaAcaraRecord; tugas: Tugas; unitMedia?: UnitMedia[]; order?: OrderRecord | null }) => void;
  onQueueChanged: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const AntreanView: React.FC<AntreanViewProps> = ({
  onFotoSynced,
  onBASynced,
  onQueueChanged,
  onNotify,
}) => {
  const isOnline = useOnlineStatus();
  const [items, setItems] = useState<UploadQueueItem[]>([]);
  const [syncing, setSyncing] = useState(false);

  const loadItems = useCallback(async () => {
    const rows = await listUploadQueue();
    setItems(rows);
    onQueueChanged();
  }, [onQueueChanged]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  const handleSyncAll = async (onlyClientId?: string) => {
    if (!navigator.onLine) {
      onNotify('info', 'Perangkat masih offline. Pengiriman akan bisa dilakukan saat terhubung internet.');
      return;
    }
    setSyncing(true);
    try {
      const summary = await processUploadQueue(onlyClientId, {
        onFotoSynced,
        onBASynced,
        onProgress: () => void loadItems(),
      });
      await loadItems();
      if (summary.skippedOffline) {
        onNotify('info', 'Koneksi terputus di tengah pengiriman.');
      } else if (summary.failed > 0) {
        onNotify('error', `${summary.sent} terkirim, ${summary.failed} gagal. Silakan coba kirim ulang item gagal.`);
      } else if (summary.sent > 0) {
        onNotify('success', `${summary.sent} item berhasil dikirim ke server.`);
      } else {
        onNotify('info', 'Tidak ada item antrean yang menunggu dikirim.');
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleClearDone = async () => {
    await clearCompletedUploads();
    await loadItems();
    onNotify('success', 'Riwayat unggahan selesai dibersihkan dari perangkat.');
  };

  const handleDeleteItem = async (clientId: string) => {
    await deleteUploadQueueItem(clientId);
    await loadItems();
  };

  const pendingCount = items.filter((i) => i.status === 'MENUNGGU' || i.status === 'MENGIRIM').length;
  const failedCount = items.filter((i) => i.status === 'GAGAL').length;
  const doneCount = items.filter((i) => i.status === 'SELESAI').length;

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Antrean Unggah Offline (IndexedDB)</h2>
          <p className="text-xs text-slate-600 mt-1 tabular-nums">
            Menunggu: <strong className="text-slate-900">{pendingCount}</strong> ·{' '}
            Gagal: <strong className={failedCount > 0 ? 'text-red-700' : 'text-slate-900'}>{failedCount}</strong> ·{' '}
            Selesai: <strong className="text-emerald-700">{doneCount}</strong>
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Item dikirim satu per satu secara idempoten (berdasarkan client_id) agar tidak pernah ganda di Drive atau Sheets.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          {doneCount > 0 && (
            <button
              type="button"
              onClick={() => void handleClearDone()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[42px]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Bersihkan Selesai
            </button>
          )}
          <button
            type="button"
            disabled={syncing || !isOnline || pendingCount + failedCount === 0}
            onClick={() => void handleSyncAll()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#005EA8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B3A6E] disabled:opacity-50 min-h-[42px]"
          >
            <UploadCloud className={`h-4 w-4 ${syncing ? 'animate-pulse' : ''}`} aria-hidden="true" />
            {syncing ? 'Mengirim...' : 'Kirim Semua Antrean'}
          </button>
        </div>
      </div>

      {!isOnline && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-center gap-2">
          <WifiOff className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>Perangkat sedang offline. Foto dan Berita Acara tetap aman tersimpan di penyimpanan perangkat.</span>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
        {items.map((item) => {
          const isFailed = item.status === 'GAGAL';
          const isDone = item.status === 'SELESAI';
          const isSending = item.status === 'MENGIRIM';
          return (
            <div key={item.client_id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="mt-0.5 shrink-0">
                  {isDone ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  ) : isFailed ? (
                    <AlertCircle className="h-4 w-4 text-red-600" aria-hidden="true" />
                  ) : isSending ? (
                    <RefreshCw className="h-4 w-4 text-[#005EA8] animate-spin" aria-hidden="true" />
                  ) : (
                    <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">{item.filename}</p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {item.kind} · {item.size_kb} KB · {formatTanggalID(item.created_at, true)}
                    {item.retries > 0 ? ` · ${item.retries}× percobaan` : ''}
                  </p>
                  <p className={`text-xs font-medium mt-0.5 ${
                    isDone ? 'text-emerald-700' : isFailed ? 'text-red-700' : isSending ? 'text-[#005EA8]' : 'text-amber-800'
                  }`}>
                    {isDone
                      ? `Terkirim${item.synced_at ? ` · ${formatTanggalID(item.synced_at, true)}` : ''}`
                      : isFailed
                        ? `Gagal: ${item.error || 'Perlu dikirim ulang'}`
                        : isSending
                          ? 'Sedang mengirim...'
                          : 'Menunggu dikirim'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!isDone && (
                  <button
                    type="button"
                    disabled={syncing || !isOnline}
                    onClick={() => void handleSyncAll(item.client_id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 min-h-[38px]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Kirim Ulang
                  </button>
                )}
                {(isFailed || isDone) && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteItem(item.client_id)}
                    className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 min-h-[38px]"
                    aria-label="Hapus item antrean"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {items.length === 0 && (
          <div className="p-10 text-center text-sm text-slate-500">
            Antrean unggah kosong. Foto dan Berita Acara yang diambil saat offline akan muncul di sini.
          </div>
        )}
      </div>
    </div>
  );
};
