import React, { useEffect, useState } from 'react';
import { Search, RefreshCw } from 'lucide-react';
import type { AuditLogItem } from '../../types';
import { apiCall } from '../../lib/api';
import { formatTanggalID } from '../../lib/utils';
import { SearchableSelect } from '../SearchableSelect';

const ENTITAS_OPTIONS = [
  '',
  'Sesi',
  'Pengguna',
  'Setelan',
  'Operator',
  'TipeBus',
  'JenisBus',
  'Armada',
  'Rute',
  'Renop',
  'Media',
  'MatriksMedia',
  'Agency',
  'Sales',
  'DepoPool',
  'AlasanPerubahan',
  'JenisKerusakan',
  'ChecklistNote',
  'Order',
  'BarisOrder',
  'UnitMedia',
  'Tugas',
  'KunjunganGagal',
  'Foto',
  'BeritaAcara',
  'UnggahanTayang',
  'TayangHarian',
  'Perpanjangan',
  'KeputusanStop',
  'Penggantian',
];

export const AuditLogView: React.FC = () => {
  const [rows, setRows] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [entitas, setEntitas] = useState('');
  const [error, setError] = useState('');

  const loadLogs = async () => {
    setLoading(true);
    setError('');
    const res = await apiCall<AuditLogItem[]>('listAuditLog', { q, entitas, limit: 200 });
    setLoading(false);
    if (!res.ok || !res.data) {
      setError(res.error || 'Gagal memuat audit log.');
      return;
    }
    setRows(res.data);
  };

  useEffect(() => {
    void loadLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entitas]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadLogs();
          }}
          className="relative flex-1 min-w-[220px] max-w-sm"
        >
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari pengguna, aksi, atau alasan..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm min-h-[42px]"
          />
        </form>
        <SearchableSelect
          value={entitas}
          onChange={(e) => setEntitas(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm min-h-[42px]"
          aria-label="Filter entitas"
        >
          <option value="">Semua Entitas</option>
          {ENTITAS_OPTIONS.filter(Boolean).map((ent) => (
            <option key={ent} value={ent}>{ent}</option>
          ))}
        </SearchableSelect>
        <button
          type="button"
          onClick={() => void loadLogs()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 min-h-[42px]"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Muat
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white card-accent-slate overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <th className="py-3 px-4 whitespace-nowrap">Waktu</th>
                <th className="py-3 px-4 whitespace-nowrap">Pengguna</th>
                <th className="py-3 px-4 whitespace-nowrap">Entitas</th>
                <th className="py-3 px-4 whitespace-nowrap">Aksi</th>
                <th className="py-3 px-4">Perubahan / Alasan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap tabular-nums">
                    {formatTanggalID(r.waktu, true)}
                  </td>
                  <td className="py-3 px-4 font-mono font-medium text-slate-900 whitespace-nowrap">
                    {r.pengguna}
                  </td>
                  <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{r.entitas}</td>
                  <td className="py-3 px-4 font-mono text-[#0B3A6E] whitespace-nowrap">{r.aksi}</td>
                  <td className="py-3 px-4 text-slate-600 max-w-md">
                    <div className="truncate font-medium text-slate-800">{r.alasan || '-'}</div>
                    {r.nilai_baru && (
                      <div className="truncate text-[11px] font-mono text-slate-400">
                        {r.nilai_baru}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-10 px-4 text-center text-sm text-slate-500">
                    Belum ada catatan audit log yang sesuai filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
