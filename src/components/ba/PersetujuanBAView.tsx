import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type {
  BeritaAcaraRecord,
  BeritaAcaraStatus,
  BootstrapData,
  OrderRecord,
  Tugas,
  UnitMedia,
} from '../../types';
import { apiCall } from '../../lib/api';
import { todayWIB } from '../../lib/availability';
import { formatTanggalID } from '../../lib/utils';
import { URAIAN_MANUAL_ID } from '../../lib/baPdfGenerator';
import { SearchableSelect } from '../SearchableSelect';

interface PersetujuanBAViewProps {
  data: BootstrapData;
  onBAUpdated: (res: { beritaAcara: BeritaAcaraRecord; tugas: Tugas; unitMedia?: UnitMedia[]; order?: OrderRecord | null }) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const isSafeUrl = (url?: string): boolean => {
  if (!url) return false;
  const trimmed = String(url).trim().toLowerCase();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('data:application/pdf')
  );
};

const BA_STATUS_LABEL: Record<BeritaAcaraStatus, string> = {
  BA_DIKIRIM: 'Menunggu Persetujuan',
  PERLU_REVISI: 'Perlu Revisi',
  DISETUJUI: 'Disetujui',
};

export const PersetujuanBAView: React.FC<PersetujuanBAViewProps> = ({
  data,
  onBAUpdated,
  onNotify,
}) => {
  const { master, orders, barisOrders, tugas, beritaAcara, foto } = data;
  const [statusFilter, setStatusFilter] = useState<'SEMUA' | BeritaAcaraStatus>('BA_DIKIRIM');
  const [search, setSearch] = useState('');
  const [selectedBA, setSelectedBA] = useState<BeritaAcaraRecord | null>(null);

  // Modal Setujui
  const [approveTarget, setApproveTarget] = useState<BeritaAcaraRecord | null>(null);
  const [tglMulaiTayang, setTglMulaiTayang] = useState(todayWIB());

  // Modal Tolak / Minta Revisi
  const [rejectTarget, setRejectTarget] = useState<BeritaAcaraRecord | null>(null);
  const [rejectAlasan, setRejectAlasan] = useState('');
  const [rejectNote, setRejectNote] = useState('');

  const [saving, setSaving] = useState(false);

  const tugasMap = useMemo(() => new Map(tugas.map((t) => [t.id, t])), [tugas]);
  const boMap = useMemo(() => new Map(barisOrders.map((b) => [b.id, b])), [barisOrders]);
  const orderMap = useMemo(() => new Map(orders.map((o) => [o.id, o])), [orders]);
  const armadaMap = useMemo(() => new Map(master.Armada.map((a) => [a.id, a])), [master.Armada]);
  const agencyMap = useMemo(() => new Map(master.Agency.map((a) => [a.id, a.nama])), [master.Agency]);

  const alasanRevisiList = useMemo(
    () => master.AlasanPerubahan.filter((a) => a.aktif && (a.kategori === 'REVISI_BA' || a.kategori === 'LAINNYA')),
    [master.AlasanPerubahan]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return beritaAcara
      .filter((b) => b.aktif)
      .filter((b) => (statusFilter === 'SEMUA' ? true : b.status === statusFilter))
      .filter((b) => {
        if (!q) return true;
        const t = tugasMap.get(b.tugas_id);
        const bo = t ? boMap.get(t.baris_order_id) : undefined;
        const ord = bo ? orderMap.get(bo.order_id) : undefined;
        const bus = t ? armadaMap.get(t.armada_id)?.nomor_body || '' : '';
        return (
          bus.toLowerCase().includes(q) ||
          (bo?.brand || '').toLowerCase().includes(q) ||
          (ord?.no_order || '').toLowerCase().includes(q) ||
          b.nama_mitra.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }, [beritaAcara, statusFilter, search, tugasMap, boMap, orderMap, armadaMap]);

  const waitingCount = beritaAcara.filter((b) => b.aktif && b.status === 'BA_DIKIRIM').length;

  const handleApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveTarget) return;
    setSaving(true);
    const res = await apiCall<{ beritaAcara: BeritaAcaraRecord; tugas: Tugas; unitMedia?: UnitMedia[]; order?: import('../../types').OrderRecord | null }>(
      'approveBeritaAcara',
      {
        ba_id: approveTarget.id,
        tanggal_mulai_tayang: approveTarget.jenis === 'PEMASANGAN' ? tglMulaiTayang : undefined,
      }
    );
    setSaving(false);
    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal menyetujui Berita Acara.');
      return;
    }
    onBAUpdated(res.data);
    onNotify(
      'success',
      approveTarget.jenis === 'PEMASANGAN'
        ? 'BA disetujui. UnitMedia kini AKTIF & mulai menghitung tayang.'
        : 'BA pelepasan disetujui. UnitMedia telah berstatus DILEPAS.'
    );
    setApproveTarget(null);
    if (selectedBA?.id === approveTarget.id) setSelectedBA(res.data.beritaAcara);
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    if (!rejectAlasan) {
      onNotify('error', 'Wajib memilih alasan penolakan/revisi dari master alasan.');
      return;
    }
    setSaving(true);
    const res = await apiCall<{ beritaAcara: BeritaAcaraRecord; tugas: Tugas; unitMedia?: UnitMedia[]; order?: OrderRecord | null }>(
      'rejectBeritaAcara',
      {
        ba_id: rejectTarget.id,
        alasan_id: rejectAlasan,
        catatan: rejectNote,
      }
    );
    setSaving(false);
    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal menolak Berita Acara.');
      return;
    }
    onBAUpdated(res.data);
    onNotify('info', 'BA dikembalikan untuk revisi. Seluruh foto sebelumnya tetap tersimpan aman.');
    setRejectTarget(null);
    if (selectedBA?.id === rejectTarget.id) setSelectedBA(res.data.beritaAcara);
  };

  const selectedFotos = useMemo(
    () => (selectedBA ? foto.filter((f) => f.aktif && f.tugas_id === selectedBA.tugas_id) : []),
    [selectedBA, foto]
  );

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            {([
              { id: 'BA_DIKIRIM', label: `Menunggu (${waitingCount})` },
              { id: 'PERLU_REVISI', label: 'Perlu Revisi' },
              { id: 'DISETUJUI', label: 'Disetujui' },
              { id: 'SEMUA', label: 'Semua' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium min-h-[34px] whitespace-nowrap ${
                  statusFilter === tab.id ? 'bg-white text-[#0B3A6E] shadow-xs font-semibold' : 'text-slate-600'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[200px] flex-1 sm:flex-none">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor body, brand, order..."
              className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm min-h-[40px]"
            />
          </div>
        </div>
      </div>

      {/* Daftar BA */}
      <div className="rounded-xl border border-slate-200 bg-white card-accent-amber divide-y divide-slate-100">
        {filtered.map((ba) => {
          const t = tugasMap.get(ba.tugas_id);
          const bo = t ? boMap.get(t.baris_order_id) : undefined;
          const ord = bo ? orderMap.get(bo.order_id) : undefined;
          const bus = t ? armadaMap.get(t.armada_id)?.nomor_body || '-' : '-';
          const fotoCount = foto.filter((f) => f.aktif && f.tugas_id === ba.tugas_id).length;

          return (
            <div key={ba.id} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="font-mono text-sm font-bold text-slate-900">{bus}</span>
                  <span className="text-xs font-semibold text-[#0B3A6E]">{ba.jenis}</span>
                  <span className="text-xs text-slate-400">·</span>
                  <span
                    className={`text-xs font-semibold ${
                      ba.status === 'DISETUJUI'
                        ? 'text-emerald-700'
                        : ba.status === 'PERLU_REVISI'
                          ? 'text-amber-800'
                          : 'text-[#005EA8]'
                    }`}
                  >
                    {BA_STATUS_LABEL[ba.status]}
                  </span>
                </div>
                <p className="text-sm text-slate-800">
                  {bo?.brand || '-'} <span className="text-xs text-slate-500">· {ord?.no_order || '-'} · {ord ? agencyMap.get(ord.agency_id) || '-' : '-'}</span>
                </p>
                <p className="text-xs text-slate-600 tabular-nums">
                  Tgl BA: <strong className="text-slate-900">{formatTanggalID(ba.tanggal)}</strong> ·{' '}
                  Depo: {ba.depo_pool || '-'} · Mitra: {ba.nama_mitra || '-'} · {fotoCount} foto
                </p>
                {ba.status === 'PERLU_REVISI' && ba.alasan_penolakan && (
                  <p className="text-xs text-amber-800 font-medium">Alasan revisi: {ba.alasan_penolakan}</p>
                )}
                {ba.status === 'DISETUJUI' && ba.disetujui_oleh && (
                  <p className="text-xs text-emerald-700">
                    Disetujui oleh {ba.disetujui_oleh} · {formatTanggalID(ba.tanggal_persetujuan, true)}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedBA(ba)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[38px]"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Pratinjau BA
                </button>
                {ba.status === 'BA_DIKIRIM' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectTarget(ba);
                        setRejectAlasan('');
                        setRejectNote('');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 min-h-[38px]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Minta Revisi
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setApproveTarget(ba);
                        setTglMulaiTayang(ba.tanggal || todayWIB());
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#005EA8] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0B3A6E] min-h-[38px]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Setujui BA
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="p-10 text-center text-sm text-slate-500">
            <FileCheck2 className="h-7 w-7 text-slate-300 mx-auto mb-2" aria-hidden="true" />
            Belum ada Berita Acara pada filter ini.
          </div>
        )}
      </div>

      {/* Modal Pratinjau Detail & PDF BA */}
      {selectedBA && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 modal-safe-pad backdrop-blur-xs">
          <div className="w-full max-w-4xl max-h-[92vh] rounded-2xl border border-slate-200 bg-white shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Pratinjau Berita Acara — {selectedBA.jenis}
                </h3>
                <p className="text-xs text-slate-500">
                  {BA_STATUS_LABEL[selectedBA.status]} · Tgl {formatTanggalID(selectedBA.tanggal)} · Depo {selectedBA.depo_pool || '-'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBA(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* PDF Preview jika data URL tersedia (Mode Demo / cache) */}
              {selectedBA.pdf_url && selectedBA.pdf_url.startsWith('data:application/pdf') ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-700">Dokumen PDF Berita Acara (A4)</h4>
                    <a
                      href={selectedBA.pdf_url}
                      download={`BA_${selectedBA.jenis}_${selectedBA.tanggal}.pdf`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#005EA8] hover:underline"
                    >
                      <Download className="h-3.5 w-3.5" /> Unduh PDF
                    </a>
                  </div>
                  <iframe
                    src={selectedBA.pdf_url}
                    title="Pratinjau PDF BA"
                    className="w-full h-[420px] rounded-lg border border-slate-200 bg-slate-50"
                  />
                </div>
              ) : isSafeUrl(selectedBA.pdf_url) ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-center justify-between gap-3 text-sm">
                  <span className="text-slate-700">File PDF tersimpan di Google Drive.</span>
                  <a
                    href={selectedBA.pdf_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#005EA8] px-3.5 py-2 text-xs font-semibold text-white"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> Buka PDF Drive
                  </a>
                </div>
              ) : null}

              {/* Foto Terlampir */}
              <div>
                <h4 className="text-xs font-bold text-slate-700 mb-2">Foto Terlampir ({selectedFotos.length})</h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {selectedFotos.map((f) => (
                    <div key={f.id} className="rounded-lg border border-slate-200 overflow-hidden bg-white">
                      {f.url && f.url.startsWith('data:image/') ? (
                        <img src={f.url} alt={`${f.kategori} ${f.sisi}`} className="w-full h-24 object-cover" />
                      ) : isSafeUrl(f.url) ? (
                        <div className="h-24 bg-slate-100 flex items-center justify-center text-[11px] text-slate-500 p-2 text-center">
                          <a href={f.url} target="_blank" rel="noreferrer" className="text-[#005EA8] underline">
                            Lihat Foto
                          </a>
                        </div>
                      ) : (
                        <div className="h-24 bg-slate-100 flex items-center justify-center text-[11px] text-slate-400 p-2 text-center">
                          Tautan tidak tersedia
                        </div>
                      )}
                      <div className="p-1.5 text-[10px]">
                        <p className="font-bold text-slate-800 truncate">{f.kategori} · {f.sisi}</p>
                        <p className="text-slate-500">{f.ukuran_kb} KB</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Checklist Ringkasan */}
              {(() => {
                const allNotes = selectedBA.checklist_note || [];
                const uraianManualText = allNotes.find((n) => n.id === URAIAN_MANUAL_ID)?.teks?.trim() || '';
                const visibleNotes = allNotes.filter((n) => n.id !== URAIAN_MANUAL_ID);
                return (
                  <div className="space-y-4 text-xs">
                    {uraianManualText && (
                      <div className="rounded-xl border border-[#005EA8]/25 bg-[#005EA8]/[0.03] p-3.5 space-y-1">
                        <h4 className="font-bold text-[#0B3A6E]">Uraian Tambahan (Manual)</h4>
                        <p className="text-slate-700 whitespace-pre-line leading-relaxed">{uraianManualText}</p>
                      </div>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                        <h4 className="font-bold text-slate-800">Kerusakan Tercatat ({selectedBA.checklist_kerusakan?.length || 0})</h4>
                        {(!selectedBA.checklist_kerusakan || selectedBA.checklist_kerusakan.length === 0) ? (
                          <p className="text-slate-500">Tidak ada kerusakan dicatat.</p>
                        ) : (
                          <ul className="space-y-1">
                            {selectedBA.checklist_kerusakan.map((k) => (
                              <li key={k.id} className="text-slate-700">
                                <strong>{k.sisi}</strong> — {k.jenis_kerusakan} {k.keterangan ? `(${k.keterangan})` : ''}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                        <h4 className="font-bold text-slate-800">Checklist Verifikasi (NOTE)</h4>
                        {visibleNotes.length === 0 ? (
                          <p className="text-slate-500">Tidak ada poin NOTE.</p>
                        ) : (
                          <ul className="space-y-1.5">
                            {visibleNotes.map((n) => (
                              <li key={n.id} className="flex justify-between gap-2 text-slate-700">
                                <span className="min-w-0">
                                  {n.teks}
                                  {n.catatan ? <span className="text-slate-500"> ({n.catatan})</span> : null}
                                </span>
                                <strong className={`shrink-0 ${n.hasil === 'TIDAK' ? 'text-red-700' : n.hasil === 'NA' ? 'text-slate-500' : 'text-emerald-700'}`}>
                                  {n.hasil === 'NA' ? 'N/A' : n.hasil}
                                </strong>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            {selectedBA.status === 'BA_DIKIRIM' && (
              <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRejectTarget(selectedBA);
                    setRejectAlasan('');
                    setRejectNote('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 min-h-[40px]"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Minta Revisi
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setApproveTarget(selectedBA);
                    setTglMulaiTayang(selectedBA.tanggal || todayWIB());
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#005EA8] px-4 py-2 text-xs font-semibold text-white min-h-[40px]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Setujui BA
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Persetujuan */}
      {approveTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 modal-safe-pad">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Setujui Berita Acara</h3>
              <button type="button" onClick={() => setApproveTarget(null)} className="p-1 text-slate-500">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleApprove} className="p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                {approveTarget.jenis === 'PEMASANGAN'
                  ? 'Menyetujui BA akan mengubah status UnitMedia menjadi AKTIF, mengonfirmasi nomor body (TERKONFIRMASI), dan memulai perhitungan tayang.'
                  : 'Menyetujui BA pelepasan akan mengubah status UnitMedia menjadi DILEPAS.'}
              </p>
              {approveTarget.jenis === 'PEMASANGAN' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">Tanggal Mulai Tayang</label>
                  <input
                    required
                    type="date"
                    value={tglMulaiTayang}
                    onChange={(e) => setTglMulaiTayang(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setApproveTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs min-h-[38px]">
                  Batal
                </button>
                <button type="submit" disabled={saving} className="rounded-lg bg-[#005EA8] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 min-h-[38px]">
                  {saving ? 'Menyimpan...' : 'Ya, Setujui BA'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tolak / Minta Revisi (Wajib Alasan REVISI_BA) */}
      {rejectTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 modal-safe-pad">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Kembalikan BA untuk Revisi</h3>
              <button type="button" onClick={() => setRejectTarget(null)} className="p-1 text-slate-500">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleReject} className="p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Foto sebelumnya tetap tersimpan utuh di sistem dan tidak dihapus. Petugas dapat melengkapi foto/checklist lalu mengirim ulang BA.
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">Alasan Penolakan / Revisi (Wajib)</label>
                <SearchableSelect
                  required
                  value={rejectAlasan}
                  onChange={(e) => setRejectAlasan(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
                >
                  <option value="">Pilih alasan...</option>
                  {alasanRevisiList.map((a) => (
                    <option key={a.id} value={a.id}>{a.nama}</option>
                  ))}
                </SearchableSelect>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">Catatan Bebas</label>
                <textarea
                  rows={2}
                  value={rejectNote}
                  onChange={(e) => setRejectNote(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder="Contoh: Foto sisi belakang buram, mohon foto ulang"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setRejectTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs min-h-[38px]">
                  Batal
                </button>
                <button type="submit" disabled={saving || !rejectAlasan} className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50 min-h-[38px]">
                  Kembalikan untuk Revisi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
