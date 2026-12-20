import React, { useMemo, useState } from 'react';
import { Plus, Search, Upload, Pencil, Trash2, Power, X } from 'lucide-react';
import type {
  AlasanKategori,
  BarisOrder,
  MasterDataMap,
  MasterEntityName,
  MatriksMedia,
  MediaKategori,
  UnitMedia,
} from '../../types';
import { apiCall } from '../../lib/api';
import { ALASAN_KATEGORI_LABEL, MEDIA_KATEGORI_LABEL, normalizeNomorBody } from '../../lib/utils';
import { MatriksMediaEditor } from './MatriksMediaEditor';
import { MasterImportModal } from './MasterImportModal';
import { ConfirmModal } from '../ConfirmModal';

interface MasterDataViewProps {
  master: MasterDataMap;
  barisOrders: BarisOrder[];
  unitMedia: UnitMedia[];
  onReplaceEntity: (entity: MasterEntityName, rows: unknown[]) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const TABS: Array<{ id: MasterEntityName; label: string; importable?: boolean }> = [
  { id: 'Armada', label: 'Armada', importable: true },
  { id: 'Rute', label: 'Rute', importable: true },
  { id: 'Renop', label: 'Renop', importable: true },
  { id: 'JenisBus', label: 'Jenis Bus', importable: true },
  { id: 'Operator', label: 'Operator' },
  { id: 'TipeBus', label: 'Tipe Bus' },
  { id: 'Media', label: 'Media' },
  { id: 'MatriksMedia', label: 'Matriks Media' },
  { id: 'Agency', label: 'Agency' },
  { id: 'DepoPool', label: 'Depo / Pool' },
  { id: 'AlasanPerubahan', label: 'Alasan' },
  { id: 'JenisKerusakan', label: 'Kerusakan' },
  { id: 'ChecklistNote', label: 'Checklist Note' },
];

const PAGE_SIZE = 20;

export const MasterDataView: React.FC<MasterDataViewProps> = ({
  master,
  barisOrders,
  unitMedia,
  onReplaceEntity,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<MasterEntityName>('Armada');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'AKTIF' | 'NONAKTIF' | 'SEMUA'>('AKTIF');
  const [page, setPage] = useState(1);

  const [editing, setEditing] = useState<Record<string, unknown> | null>(null);
  const [saving, setSaving] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Record<string, unknown> | null>(null);

  const currentTabInfo = TABS.find((t) => t.id === activeTab)!;

  // Pemetaan cepat untuk relasi tabel
  const operatorMap = useMemo(() => new Map(master.Operator.map((o) => [o.id, o.nama])), [master.Operator]);
  const tipeMap = useMemo(() => new Map(master.TipeBus.map((t) => [t.id, t.nama])), [master.TipeBus]);
  const jenisMap = useMemo(() => new Map(master.JenisBus.map((j) => [j.id, j])), [master.JenisBus]);
  const ruteMap = useMemo(() => new Map(master.Rute.map((r) => [r.id, r])), [master.Rute]);

  const rawRows = (master[activeTab] || []) as unknown as Array<Record<string, unknown>>;

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rawRows
      .filter((r) => {
        if (statusFilter === 'AKTIF') return r.aktif === true;
        if (statusFilter === 'NONAKTIF') return r.aktif === false;
        return true;
      })
      .filter((r) => {
        if (!q) return true;
        return Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(q));
      })
      .sort((a, b) => {
        if (activeTab === 'ChecklistNote') return Number(a.urutan || 0) - Number(b.urutan || 0);
        if (activeTab === 'Rute') return String(a.kode_rute || '').localeCompare(String(b.kode_rute || ''), 'id', { numeric: true });
        if (activeTab === 'Armada') return String(a.nomor_body || '').localeCompare(String(b.nomor_body || ''));
        return String(a.nama || a.label || '').localeCompare(String(b.nama || b.label || ''));
      });
  }, [rawRows, search, statusFilter, activeTab]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const pagedRows = filteredRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openNewForm = () => {
    const defaults: Record<string, Record<string, unknown>> = {
      Operator: { nama: '' },
      TipeBus: { nama: '' },
      JenisBus: {
        label: '',
        tipe_bus_id: master.TipeBus.find((t) => t.aktif)?.id || '',
        operator_id: master.Operator.find((o) => o.aktif)?.id || '',
      },
      Armada: {
        nomor_body: '',
        jenis_bus_id: master.JenisBus.find((j) => j.aktif)?.id || '',
      },
      Rute: { kode_rute: '', nama_rute: '', layanan: 'BRT' },
      Renop: {
        rute_id: master.Rute.find((r) => r.aktif)?.id || '',
        jenis_bus_id: master.JenisBus.find((j) => j.aktif)?.id || '',
        jumlah: 1,
      },
      Media: { kategori: 'INTERIOR' as MediaKategori, nama: '', eksklusif: false },
      Agency: { nama: '', pic: '', telepon: '', alamat: '' },
      DepoPool: { nama: '' },
      AlasanPerubahan: { nama: '', kategori: 'JADWAL' as AlasanKategori },
      JenisKerusakan: { nama: '' },
      ChecklistNote: { teks: '', urutan: rawRows.length + 1 },
    };
    setEditing(defaults[activeTab] || {});
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    const res = await apiCall<Record<string, unknown>>('saveMaster', {
      entity: activeTab,
      item: editing,
    });
    setSaving(false);

    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal menyimpan data.');
      return;
    }

    const exists = rawRows.some((r) => r.id === res.data!.id);
    const nextRows = exists
      ? rawRows.map((r) => (r.id === res.data!.id ? res.data! : r))
      : [...rawRows, res.data!];
    onReplaceEntity(activeTab, nextRows);
    setEditing(null);
    onNotify('success', exists ? 'Perubahan berhasil disimpan.' : 'Data baru berhasil ditambahkan.');
  };

  const handleToggleActive = async (row: Record<string, unknown>) => {
    const nextAktif = !row.aktif;
    const res = await apiCall<Record<string, unknown>>('setMasterActive', {
      entity: activeTab,
      id: row.id,
      aktif: nextAktif,
    });
    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal mengubah status data.');
      return;
    }
    onReplaceEntity(
      activeTab,
      rawRows.map((r) => (r.id === row.id ? res.data! : r))
    );
    onNotify('success', nextAktif ? 'Data diaktifkan kembali.' : 'Data dinonaktifkan.');
  };

  const handleDeletePermanent = async (row: Record<string, unknown>) => {
    setPendingDelete(null);
    const res = await apiCall<{ deleted: string }>('deleteMasterPermanent', {
      entity: activeTab,
      id: row.id,
    });
    if (!res.ok) {
      onNotify('error', res.error || 'Data tidak dapat dihapus.');
      return;
    }
    onReplaceEntity(
      activeTab,
      rawRows.filter((r) => r.id !== row.id)
    );
    onNotify('success', 'Data berhasil dihapus permanen.');
  };

  const renderColumns = () => {
    switch (activeTab) {
      case 'Armada':
        return ['Nomor Body', 'Normalisasi', 'Jenis Bus', 'Tipe', 'Operator'];
      case 'Rute':
        return ['Kode', 'Nama Rute', 'Layanan'];
      case 'Renop':
        return ['Rute', 'Jenis Bus', 'Operator', 'Jumlah Unit'];
      case 'JenisBus':
        return ['Label Jenis Bus', 'Tipe Bus', 'Operator'];
      case 'Media':
        return ['Nama Media', 'Kategori', 'Eksklusif'];
      case 'Agency':
        return ['Nama Agency', 'PIC', 'Telepon', 'Alamat'];
      case 'AlasanPerubahan':
        return ['Alasan', 'Kategori'];
      case 'ChecklistNote':
        return ['Urutan', 'Teks Checklist'];
      default:
        return ['Nama'];
    }
  };

  const renderCells = (row: Record<string, unknown>) => {
    switch (activeTab) {
      case 'Armada': {
        const jb = jenisMap.get(String(row.jenis_bus_id));
        return (
          <>
            <td className="py-3 px-4 font-semibold text-slate-900 font-mono whitespace-nowrap">
              {String(row.nomor_body)}
            </td>
            <td className="py-3 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
              {String(row.nomor_body_norm)}
            </td>
            <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{jb?.label || '-'}</td>
            <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
              {jb ? tipeMap.get(jb.tipe_bus_id) || '-' : '-'}
            </td>
            <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
              {jb ? operatorMap.get(jb.operator_id) || '-' : '-'}
            </td>
          </>
        );
      }
      case 'Rute':
        return (
          <>
            <td className="py-3 px-4 font-mono font-semibold text-[#0B3A6E] whitespace-nowrap">
              {String(row.kode_rute)}
            </td>
            <td className="py-3 px-4 text-slate-900">{String(row.nama_rute)}</td>
            <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{String(row.layanan || '-')}</td>
          </>
        );
      case 'Renop': {
        const rt = ruteMap.get(String(row.rute_id));
        const jb = jenisMap.get(String(row.jenis_bus_id));
        return (
          <>
            <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
              <span className="font-mono text-[#0B3A6E]">{rt?.kode_rute || '?'}</span> · {rt?.nama_rute || '-'}
            </td>
            <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{jb?.label || '-'}</td>
            <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
              {jb ? operatorMap.get(jb.operator_id) || '-' : '-'}
            </td>
            <td className="py-3 px-4 font-semibold text-slate-900 tabular-nums whitespace-nowrap">
              {String(row.jumlah)} unit
            </td>
          </>
        );
      }
      case 'JenisBus':
        return (
          <>
            <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">{String(row.label)}</td>
            <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{tipeMap.get(String(row.tipe_bus_id)) || '-'}</td>
            <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{operatorMap.get(String(row.operator_id)) || '-'}</td>
          </>
        );
      case 'Media':
        return (
          <>
            <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">{String(row.nama)}</td>
            <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
              {MEDIA_KATEGORI_LABEL[String(row.kategori)] || String(row.kategori)}
            </td>
            <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
              {row.eksklusif ? 'Ya (1 brand/bus)' : 'Tidak'}
            </td>
          </>
        );
      case 'Agency':
        return (
          <>
            <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">{String(row.nama)}</td>
            <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{String(row.pic || '-')}</td>
            <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">{String(row.telepon || '-')}</td>
            <td className="py-3 px-4 text-slate-600 max-w-xs truncate">{String(row.alamat || '-')}</td>
          </>
        );
      case 'AlasanPerubahan':
        return (
          <>
            <td className="py-3 px-4 font-medium text-slate-900">{String(row.nama)}</td>
            <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
              {ALASAN_KATEGORI_LABEL[String(row.kategori)] || String(row.kategori)}
            </td>
          </>
        );
      case 'ChecklistNote':
        return (
          <>
            <td className="py-3 px-4 font-mono text-slate-500 tabular-nums w-20">{String(row.urutan)}</td>
            <td className="py-3 px-4 text-slate-900">{String(row.teks)}</td>
          </>
        );
      default:
        return <td className="py-3 px-4 font-medium text-slate-900">{String(row.nama)}</td>;
    }
  };

  return (
    <div className="space-y-5">
      {/* Tab Entitas Master (horizontal scroll nyaman di mobile) */}
      <div className="overflow-x-auto -mx-4 px-4 lg:mx-0 lg:px-0">
        <div className="inline-flex items-center gap-1 rounded-xl bg-white border border-slate-200 p-1 min-w-max">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setSearch('');
                setPage(1);
              }}
              className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap min-h-[38px] ${
                activeTab === tab.id
                  ? 'bg-[#005EA8] text-white font-semibold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Konten khusus Matriks Media */}
      {activeTab === 'MatriksMedia' ? (
        <MatriksMediaEditor
          master={master}
          onUpdated={(next: MatriksMedia[]) => onReplaceEntity('MatriksMedia', next)}
          onNotify={onNotify}
        />
      ) : (
        <div className="space-y-4">
          {/* Toolbar Pencarian, Filter, Impor, Tambah */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder={`Cari ${currentTabInfo.label.toLowerCase()}...`}
                  className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 min-h-[42px]"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as 'AKTIF' | 'NONAKTIF' | 'SEMUA');
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 min-h-[42px]"
                aria-label="Filter status data"
              >
                <option value="AKTIF">Aktif</option>
                <option value="NONAKTIF">Nonaktif</option>
                <option value="SEMUA">Semua</option>
              </select>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {currentTabInfo.importable && (
                <button
                  type="button"
                  onClick={() => setShowImport(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 min-h-[42px] whitespace-nowrap"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Impor Excel
                </button>
              )}
              <button
                type="button"
                onClick={openNewForm}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#005EA8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B3A6E] min-h-[42px] whitespace-nowrap"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Tambah {currentTabInfo.label}
              </button>
            </div>
          </div>

          {/* Tabel Data */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    {renderColumns().map((col) => (
                      <th key={col} className="py-3 px-4 whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedRows.map((row) => (
                    <tr
                      key={String(row.id)}
                      className={`hover:bg-slate-50/70 ${row.aktif ? '' : 'opacity-60'}`}
                    >
                      {renderCells(row)}
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <span className={row.aktif ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                          {row.aktif ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditing({ ...row })}
                            title="Edit"
                            aria-label="Edit data"
                            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-[#005EA8] min-h-[36px] min-w-[36px] flex items-center justify-center"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(row)}
                            title={row.aktif ? 'Nonaktifkan' : 'Aktifkan kembali'}
                            aria-label={row.aktif ? 'Nonaktifkan data' : 'Aktifkan kembali data'}
                            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-amber-700 min-h-[36px] min-w-[36px] flex items-center justify-center"
                          >
                            <Power className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(row)}
                            title="Hapus permanen (hanya bila belum dipakai)"
                            aria-label="Hapus permanen"
                            className="rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-red-700 min-h-[36px] min-w-[36px] flex items-center justify-center"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {pagedRows.length === 0 && (
                    <tr>
                      <td
                        colSpan={renderColumns().length + 2}
                        className="py-10 px-4 text-center text-sm text-slate-500"
                      >
                        Tidak ada data {currentTabInfo.label.toLowerCase()} yang sesuai dengan filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer Paginasi */}
            <div className="border-t border-slate-200 bg-slate-50/60 px-4 py-3 flex items-center justify-between gap-3 text-xs text-slate-600">
              <span className="tabular-nums">
                Menampilkan {pagedRows.length} dari {filteredRows.length} data
              </span>
              {totalPages > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 disabled:opacity-40"
                  >
                    Sebelumnya
                  </button>
                  <span className="tabular-nums">
                    Hal {page}/{totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 disabled:opacity-40"
                  >
                    Berikutnya
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                {editing.id ? 'Edit' : 'Tambah'} {currentTabInfo.label}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 min-h-[38px] min-w-[38px] flex items-center justify-center"
                aria-label="Tutup form"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              {activeTab === 'Armada' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Nomor Body</label>
                    <input
                      required
                      type="text"
                      value={String(editing.nomor_body || '')}
                      onChange={(e) => setEditing({ ...editing, nomor_body: e.target.value })}
                      placeholder="Contoh: BMP 240353"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono min-h-[42px]"
                    />
                    <p className="mt-1 text-xs text-slate-500">
                      Normalisasi otomatis:{' '}
                      <span className="font-mono font-semibold text-slate-700">
                        {normalizeNomorBody(String(editing.nomor_body || '')) || '-'}
                      </span>
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Jenis Bus</label>
                    <select
                      required
                      value={String(editing.jenis_bus_id || '')}
                      onChange={(e) => setEditing({ ...editing, jenis_bus_id: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    >
                      {master.JenisBus.filter((j) => j.aktif).map((j) => (
                        <option key={j.id} value={j.id}>
                          {j.label} ({tipeMap.get(j.tipe_bus_id)} · {operatorMap.get(j.operator_id)})
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              {activeTab === 'JenisBus' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Label Jenis Bus</label>
                    <input
                      required
                      type="text"
                      value={String(editing.label || '')}
                      onChange={(e) => setEditing({ ...editing, label: e.target.value })}
                      placeholder="Contoh: MYS MAXI 100"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Tipe Bus</label>
                    <select
                      required
                      value={String(editing.tipe_bus_id || '')}
                      onChange={(e) => setEditing({ ...editing, tipe_bus_id: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    >
                      {master.TipeBus.filter((t) => t.aktif).map((t) => (
                        <option key={t.id} value={t.id}>{t.nama}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Operator</label>
                    <select
                      required
                      value={String(editing.operator_id || '')}
                      onChange={(e) => setEditing({ ...editing, operator_id: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    >
                      {master.Operator.filter((o) => o.aktif).map((o) => (
                        <option key={o.id} value={o.id}>{o.nama}</option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              {activeTab === 'Rute' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Kode Rute (unik)</label>
                    <input
                      required
                      type="text"
                      value={String(editing.kode_rute || '')}
                      onChange={(e) => setEditing({ ...editing, kode_rute: e.target.value.toUpperCase() })}
                      placeholder="Contoh: 1A"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono min-h-[42px]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Nama Rute</label>
                    <input
                      required
                      type="text"
                      value={String(editing.nama_rute || '')}
                      onChange={(e) => setEditing({ ...editing, nama_rute: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Layanan</label>
                    <input
                      type="text"
                      value={String(editing.layanan || '')}
                      onChange={(e) => setEditing({ ...editing, layanan: e.target.value })}
                      placeholder="BRT / Non-BRT / Mikrotrans"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    />
                  </div>
                </>
              )}

              {activeTab === 'Renop' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Rute</label>
                    <select
                      required
                      value={String(editing.rute_id || '')}
                      onChange={(e) => setEditing({ ...editing, rute_id: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    >
                      {master.Rute.filter((r) => r.aktif).map((r) => (
                        <option key={r.id} value={r.id}>{r.kode_rute} — {r.nama_rute}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Jenis Bus</label>
                    <select
                      required
                      value={String(editing.jenis_bus_id || '')}
                      onChange={(e) => setEditing({ ...editing, jenis_bus_id: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    >
                      {master.JenisBus.filter((j) => j.aktif).map((j) => (
                        <option key={j.id} value={j.id}>{j.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Jumlah Unit</label>
                    <input
                      required
                      type="number"
                      min={0}
                      value={Number(editing.jumlah ?? 0)}
                      onChange={(e) => setEditing({ ...editing, jumlah: Number(e.target.value) })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm tabular-nums min-h-[42px]"
                    />
                  </div>
                </>
              )}

              {activeTab === 'Media' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Nama Media</label>
                    <input
                      required
                      type="text"
                      value={String(editing.nama || '')}
                      onChange={(e) => setEditing({ ...editing, nama: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Kategori</label>
                    <select
                      value={String(editing.kategori || 'INTERIOR')}
                      onChange={(e) => setEditing({ ...editing, kategori: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    >
                      <option value="FULL_BODY">Full Body</option>
                      <option value="INTERIOR">Interior</option>
                      <option value="AUDIO_VIDEO">Audio / Video</option>
                    </select>
                  </div>
                  <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(editing.eksklusif)}
                      onChange={(e) => setEditing({ ...editing, eksklusif: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300 accent-[#005EA8]"
                    />
                    Eksklusif (hanya 1 brand per bus untuk media ini)
                  </label>
                </>
              )}

              {activeTab === 'Agency' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Nama Agency</label>
                    <input
                      required
                      type="text"
                      value={String(editing.nama || '')}
                      onChange={(e) => setEditing({ ...editing, nama: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-medium text-slate-800 mb-1">PIC</label>
                      <input
                        type="text"
                        value={String(editing.pic || '')}
                        onChange={(e) => setEditing({ ...editing, pic: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-800 mb-1">Telepon</label>
                      <input
                        type="text"
                        value={String(editing.telepon || '')}
                        onChange={(e) => setEditing({ ...editing, telepon: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Alamat</label>
                    <textarea
                      rows={2}
                      value={String(editing.alamat || '')}
                      onChange={(e) => setEditing({ ...editing, alamat: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                    />
                  </div>
                </>
              )}

              {activeTab === 'AlasanPerubahan' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Teks Alasan</label>
                    <input
                      required
                      type="text"
                      value={String(editing.nama || '')}
                      onChange={(e) => setEditing({ ...editing, nama: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Kategori</label>
                    <select
                      value={String(editing.kategori || 'JADWAL')}
                      onChange={(e) => setEditing({ ...editing, kategori: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    >
                      {Object.entries(ALASAN_KATEGORI_LABEL).map(([k, lbl]) => (
                        <option key={k} value={k}>{lbl}</option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              {activeTab === 'ChecklistNote' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Urutan</label>
                    <input
                      required
                      type="number"
                      min={1}
                      value={Number(editing.urutan ?? 1)}
                      onChange={(e) => setEditing({ ...editing, urutan: Number(e.target.value) })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm tabular-nums min-h-[42px]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Teks Butir NOTE</label>
                    <textarea
                      required
                      rows={3}
                      value={String(editing.teks || '')}
                      onChange={(e) => setEditing({ ...editing, teks: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                    />
                  </div>
                </>
              )}

              {['Operator', 'TipeBus', 'DepoPool', 'JenisKerusakan'].includes(activeTab) && (
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">
                    Nama {currentTabInfo.label}
                  </label>
                  <input
                    required
                    type="text"
                    value={String(editing.nama || '')}
                    onChange={(e) => setEditing({ ...editing, nama: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 min-h-[42px]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#005EA8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0B3A6E] disabled:opacity-50 min-h-[42px]"
                >
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Impor Excel */}
      {showImport && currentTabInfo.importable && (
        <MasterImportModal
          target={activeTab as 'Armada' | 'JenisBus' | 'Rute' | 'Renop'}
          master={master}
          barisOrders={barisOrders}
          unitMedia={unitMedia}
          onClose={() => setShowImport(false)}
          onImported={(target, rows) => onReplaceEntity(target, rows)}
          onNotify={onNotify}
        />
      )}

      {pendingDelete && (
        <ConfirmModal
          title="Hapus Permanen Data?"
          message="Penghapusan permanen hanya akan berhasil apabila data belum dipakai oleh entitas lain. Jika sudah dipakai, gunakan tombol Nonaktifkan."
          confirmLabel="Hapus Permanen"
          danger
          onConfirm={() => void handleDeletePermanent(pendingDelete)}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </div>
  );
};
