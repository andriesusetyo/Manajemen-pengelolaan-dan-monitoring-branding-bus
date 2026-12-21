import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText, Search, X } from 'lucide-react';
import type { BootstrapData, TayangHarian } from '../../types';
import { todayWIB } from '../../lib/availability';
import {
  buildMatriksHarian,
  formatAnomaliText,
  getMatriksCellCode,
  type MatriksHarianRow,
} from '../../lib/tayangCalc';
import { exportMatriksExcel, exportMatriksPdf, formatBulanID } from '../../lib/matriksExport';
import { formatTanggalID } from '../../lib/utils';
import { SearchableSelect } from '../SearchableSelect';

interface MatriksHarianPanelProps {
  data: BootstrapData;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface SelectedCell {
  row: MatriksHarianRow;
  cell: TayangHarian;
}

function getCellClass(cell: TayangHarian | undefined, isWeekend: boolean): string {
  if (!cell) {
    return isWeekend ? 'bg-slate-50/90 text-slate-300' : 'bg-white text-slate-200';
  }
  if (cell.status === 'TERVERIFIKASI') {
    return cell.anomali === 'NORMAL'
      ? 'bg-emerald-100 text-emerald-900 hover:bg-emerald-200'
      : 'bg-teal-100 text-teal-900 ring-1 ring-inset ring-amber-400 hover:bg-teal-200';
  }
  if (cell.status === 'DITAHAN') {
    return 'bg-red-100 text-red-900 hover:bg-red-200';
  }
  if (cell.anomali === 'RUTE_BERBEDA') {
    return 'bg-amber-100 text-amber-900 hover:bg-amber-200';
  }
  if (cell.anomali === 'HANYA_REALISASI') {
    return 'bg-sky-100 text-sky-900 hover:bg-sky-200';
  }
  if (cell.anomali === 'TIDAK_MUNCUL') {
    return 'bg-rose-100 text-rose-800 hover:bg-rose-200';
  }
  return 'bg-slate-100 text-slate-700 hover:bg-slate-200';
}

export const MatriksHarianPanel: React.FC<MatriksHarianPanelProps> = ({ data, onNotify }) => {
  const { master, orders } = data;
  const defaultMonth = useMemo(() => {
    const months = (data.tayangHarian || [])
      .filter((t) => t.aktif && t.tanggal)
      .map((t) => String(t.tanggal).slice(0, 7))
      .filter((m) => /^\d{4}-\d{2}$/.test(m))
      .sort();
    return months[months.length - 1] || todayWIB().slice(0, 7);
  }, [data.tayangHarian]);

  const [bulan, setBulan] = useState(defaultMonth);
  const [orderId, setOrderId] = useState('');
  const [operatorId, setOperatorId] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<SelectedCell | null>(null);

  const alasanMap = useMemo(
    () => new Map(master.AlasanPerubahan.map((a) => [a.id, a.nama])),
    [master.AlasanPerubahan]
  );

  const matriks = useMemo(
    () => buildMatriksHarian(data, { bulan, orderId, operatorId, search }),
    [data, bulan, orderId, operatorId, search]
  );

  const handleExcel = () => {
    try {
      exportMatriksExcel(matriks);
      onNotify('success', `Matriks Excel bulan ${formatBulanID(bulan)} berhasil diunduh.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengekspor Excel matriks.');
    }
  };

  const handlePdf = () => {
    try {
      exportMatriksPdf(matriks);
      onNotify('success', `Matriks PDF bulan ${formatBulanID(bulan)} berhasil diunduh.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengekspor PDF matriks.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Header, Filter & Ekspor */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Matriks Harian Verifikasi Tayang — {formatBulanID(bulan)}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {matriks.totals.units} unit · Terverifikasi: <strong className="text-emerald-700">{matriks.totals.verified}</strong> · Ditahan: <strong className="text-red-700">{matriks.totals.held}</strong> · Rute Berbeda: <strong className="text-amber-800">{matriks.totals.ruteBerbeda}</strong> · Tidak Muncul: <strong className="text-rose-700">{matriks.totals.tidakMuncul}</strong> · Draft: <strong>{matriks.totals.draft}</strong>
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              disabled={matriks.rows.length === 0}
              onClick={handleExcel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 min-h-[38px]"
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              Excel Matriks
            </button>
            <button
              type="button"
              disabled={matriks.rows.length === 0}
              onClick={handlePdf}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#005EA8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B3A6E] disabled:opacity-50 min-h-[38px]"
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              PDF Matriks
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100 text-xs">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Bulan</label>
            <input
              type="month"
              value={bulan}
              onChange={(e) => setBulan(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 min-h-[38px]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Order</label>
            <SearchableSelect
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 min-h-[38px]"
            >
              <option value="">Semua Order</option>
              {orders
                .filter((o) => o.aktif)
                .map((o) => (
                  <option key={o.id} value={o.id}>{o.no_order}</option>
                ))}
            </SearchableSelect>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Operator</label>
            <SearchableSelect
              value={operatorId}
              onChange={(e) => setOperatorId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 min-h-[38px]"
            >
              <option value="">Semua Operator</option>
              {master.Operator.filter((o) => o.aktif).map((o) => (
                <option key={o.id} value={o.id}>{o.nama}</option>
              ))}
            </SearchableSelect>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Cari Unit</label>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="No. body / brand / rute"
                className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-2.5 py-1.5 min-h-[38px]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Legenda */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-slate-600 px-1">
        <span className="inline-flex items-center gap-1.5"><span className="inline-flex h-5 w-6 items-center justify-center rounded bg-emerald-100 text-[10px] font-bold text-emerald-900">V</span> Terverifikasi</span>
        <span className="inline-flex items-center gap-1.5"><span className="inline-flex h-5 w-6 items-center justify-center rounded bg-teal-100 text-[10px] font-bold text-teal-900 ring-1 ring-amber-400">V*</span> Terverifikasi (Anomali)</span>
        <span className="inline-flex items-center gap-1.5"><span className="inline-flex h-5 w-6 items-center justify-center rounded bg-red-100 text-[10px] font-bold text-red-900">T</span> Ditahan</span>
        <span className="inline-flex items-center gap-1.5"><span className="inline-flex h-5 w-6 items-center justify-center rounded bg-amber-100 text-[10px] font-bold text-amber-900">RB</span> Rute Berbeda</span>
        <span className="inline-flex items-center gap-1.5"><span className="inline-flex h-5 w-6 items-center justify-center rounded bg-sky-100 text-[10px] font-bold text-sky-900">HR</span> Hanya Realisasi</span>
        <span className="inline-flex items-center gap-1.5"><span className="inline-flex h-5 w-6 items-center justify-center rounded bg-rose-100 text-[10px] font-bold text-rose-800">X</span> Tidak Muncul</span>
        <span className="inline-flex items-center gap-1.5"><span className="inline-flex h-5 w-6 items-center justify-center rounded bg-slate-100 text-[10px] font-bold text-slate-700">D</span> Draft Normal</span>
        <span className="text-slate-400">· Klik sel untuk lihat detail &amp; kode rute lain.</span>
      </div>

      {/* Tabel Grid Matriks */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {matriks.rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            Belum ada unit atau data hasil verifikasi untuk bulan {formatBulanID(bulan)}.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-700 border-b border-slate-200">
                  <th className="sticky left-0 z-10 bg-slate-50 px-3 py-2 text-left font-bold border-r border-slate-200 min-w-[185px]">
                    No. Body / Brand / Rute
                  </th>
                  {matriks.days.map((d) => (
                    <th
                      key={d}
                      className={`px-0.5 py-2 text-center font-semibold border-r border-slate-100 min-w-[30px] tabular-nums ${
                        matriks.weekendDays.has(d) ? 'bg-slate-200/70 text-slate-700' : ''
                      }`}
                    >
                      {d}
                    </th>
                  ))}
                  <th className="px-2 py-2 text-center font-bold bg-emerald-50 text-emerald-900 border-l border-slate-200 min-w-[32px]">V</th>
                  <th className="px-2 py-2 text-center font-bold bg-red-50 text-red-900 min-w-[32px]">T</th>
                  <th className="px-2 py-2 text-center font-bold bg-amber-50 text-amber-900 min-w-[32px]">RB</th>
                  <th className="px-2 py-2 text-center font-bold bg-rose-50 text-rose-900 min-w-[32px]">X</th>
                  <th className="px-2 py-2 text-center font-bold bg-slate-100 text-slate-700 min-w-[32px]">D</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {matriks.rows.map((row) => (
                  <tr key={row.unitMediaId} className="hover:bg-slate-50/60">
                    <td className="sticky left-0 z-10 bg-white px-3 py-2 border-r border-slate-200">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-mono font-bold text-[#0F4880] whitespace-nowrap">{row.nomorBody}</span>
                        <span className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">Rute {row.kodeRuteOrder}</span>
                      </div>
                      <p className="text-[11px] text-slate-600 truncate max-w-[170px]" title={`${row.brand} · ${row.noOrder}`}>
                        {row.brand} · {row.noOrder}
                      </p>
                    </td>
                    {matriks.days.map((d) => {
                      const cell = row.cells[d];
                      const code = getMatriksCellCode(cell, false);
                      const isWk = matriks.weekendDays.has(d);
                      const tip = cell
                        ? `${cell.tanggal} | ${row.nomorBody} | ${formatAnomaliText(cell.anomali, cell.rute_lain)} | ${cell.status} (${cell.jumlah_trip} trip)`
                        : `${bulan}-${String(d).padStart(2, '0')} — Tidak ada data`;
                      return (
                        <td
                          key={d}
                          className="p-0.5 border-r border-slate-100 text-center align-middle"
                        >
                          {cell ? (
                            <button
                              type="button"
                              onClick={() => setSelected({ row, cell })}
                              title={tip}
                              className={`w-full min-h-[34px] rounded flex flex-col items-center justify-center leading-none transition-colors ${getCellClass(cell, isWk)}`}
                            >
                              <span className="text-[10px] font-bold">{code}</span>
                              {cell.anomali === 'RUTE_BERBEDA' && cell.rute_lain && (
                                <span className="text-[8px] font-medium truncate max-w-[28px] mt-0.5">
                                  {cell.rute_lain}
                                </span>
                              )}
                            </button>
                          ) : (
                            <div
                              title={tip}
                              className={`w-full min-h-[34px] flex items-center justify-center text-[10px] ${getCellClass(undefined, isWk)}`}
                            >
                              ·
                            </div>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-2 py-2 text-center font-bold tabular-nums text-emerald-800 bg-emerald-50/40 border-l border-slate-200">{row.countVerified}</td>
                    <td className="px-2 py-2 text-center font-bold tabular-nums text-red-800 bg-red-50/40">{row.countHeld}</td>
                    <td className="px-2 py-2 text-center font-bold tabular-nums text-amber-800 bg-amber-50/40">{row.countRuteBerbeda}</td>
                    <td className="px-2 py-2 text-center font-bold tabular-nums text-rose-800 bg-rose-50/40">{row.countTidakMuncul}</td>
                    <td className="px-2 py-2 text-center font-semibold tabular-nums text-slate-600 bg-slate-50/60">{row.countDraft}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Ringkasan Rincian Kode Rute Berbeda */}
      {matriks.ruteBerbedaList.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/40 overflow-hidden">
          <div className="px-4 py-2.5 border-b border-amber-200 bg-amber-50">
            <h4 className="text-xs font-bold text-amber-900">
              Rincian Temuan Rute Berbeda ({matriks.ruteBerbedaList.length})
            </h4>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-amber-50/70 text-amber-900 font-semibold border-b border-amber-100">
                <tr>
                  <th className="px-4 py-2">Tanggal</th>
                  <th className="px-4 py-2">No. Body</th>
                  <th className="px-4 py-2">Brand</th>
                  <th className="px-4 py-2">Rute Order</th>
                  <th className="px-4 py-2">Rute Ditemukan (Berbeda)</th>
                  <th className="px-4 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-amber-100 bg-white">
                {matriks.ruteBerbedaList.map((item, i) => (
                  <tr key={i}>
                    <td className="px-4 py-2 tabular-nums text-slate-900">{item.tanggal}</td>
                    <td className="px-4 py-2 font-mono font-bold text-[#0F4880]">{item.nomorBody}</td>
                    <td className="px-4 py-2 text-slate-700">{item.brand}</td>
                    <td className="px-4 py-2 font-semibold text-slate-800">{item.ruteOrder}</td>
                    <td className="px-4 py-2 font-bold text-amber-800">{item.ruteLain}</td>
                    <td className="px-4 py-2 text-slate-600">{item.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Detail Sel */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 modal-safe-pad">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {selected.row.nomorBody} — {selected.cell.tanggal}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {selected.row.brand} · {selected.row.noOrder}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1 text-slate-500 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-2.5 text-xs">
              <div className="flex justify-between gap-2 py-1 border-b border-slate-100">
                <span className="text-slate-500">Status Verifikasi</span>
                <span className="font-bold text-slate-900">{selected.cell.status}</span>
              </div>
              <div className="flex justify-between gap-2 py-1 border-b border-slate-100">
                <span className="text-slate-500">Rute Order</span>
                <span className="font-semibold text-[#0B3A6E]">{selected.row.kodeRuteOrder}</span>
              </div>
              <div className="flex justify-between gap-2 py-1 border-b border-slate-100">
                <span className="text-slate-500">Anomali</span>
                <span
                  className={`font-bold text-right ${
                    selected.cell.anomali === 'NORMAL'
                      ? 'text-emerald-700'
                      : selected.cell.anomali === 'TIDAK_MUNCUL'
                        ? 'text-red-700'
                        : 'text-amber-800'
                  }`}
                >
                  {formatAnomaliText(selected.cell.anomali, selected.cell.rute_lain)}
                </span>
              </div>
              {selected.cell.rute_lain && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
                  <strong>Kode Rute Berbeda / Lain:</strong> {selected.cell.rute_lain}
                </div>
              )}
              <div className="flex justify-between gap-2 py-1 border-b border-slate-100">
                <span className="text-slate-500">Sumber Data</span>
                <span className="font-semibold text-slate-800">{selected.cell.sumber}</span>
              </div>
              <div className="flex justify-between gap-2 py-1 border-b border-slate-100">
                <span className="text-slate-500">Jumlah Trip / Durasi</span>
                <span className="tabular-nums font-semibold text-slate-800">
                  {selected.cell.jumlah_trip} trip · {selected.cell.durasi_menit || 0} menit
                </span>
              </div>
              {selected.cell.alasan_id && (
                <div className="flex justify-between gap-2 py-1 border-b border-slate-100">
                  <span className="text-slate-500">Alasan Tahan</span>
                  <span className="font-semibold text-red-700 text-right">
                    {alasanMap.get(selected.cell.alasan_id) || selected.cell.alasan_id}
                  </span>
                </div>
              )}
              {selected.cell.catatan && (
                <div className="flex justify-between gap-2 py-1 border-b border-slate-100">
                  <span className="text-slate-500">Catatan</span>
                  <span className="text-slate-700 text-right">{selected.cell.catatan}</span>
                </div>
              )}
              {selected.cell.diverifikasi_oleh && (
                <div className="flex justify-between gap-2 py-1">
                  <span className="text-slate-500">Diverifikasi Oleh</span>
                  <span className="text-slate-700 text-right">
                    {selected.cell.diverifikasi_oleh}
                    {selected.cell.tanggal_verifikasi
                      ? ` · ${formatTanggalID(selected.cell.tanggal_verifikasi, true)}`
                      : ''}
                  </span>
                </div>
              )}
              <div className="pt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-lg bg-[#005EA8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B3A6E] min-h-[36px]"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
