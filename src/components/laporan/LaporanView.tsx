import React, { useMemo, useState } from 'react';
import { FileBarChart2, FileSpreadsheet, FileText } from 'lucide-react';
import type { BootstrapData } from '../../types';
import { todayWIB } from '../../lib/availability';
import {
  buildReportTable,
  exportReportExcel,
  exportReportPdf,
  REPORT_DEFS,
  type ReportFilter,
  type ReportId,
} from '../../lib/reportGenerator';
import { SearchableSelect } from '../SearchableSelect';

interface LaporanViewProps {
  data: BootstrapData;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const LaporanView: React.FC<LaporanViewProps> = ({ data, onNotify }) => {
  const { master, orders } = data;
  const currentMonth = todayWIB().slice(0, 7);

  const [selectedId, setSelectedId] = useState<ReportId>('agency_order');
  const [orderId, setOrderId] = useState('');
  const [operatorId, setOperatorId] = useState('');
  const [bulan, setBulan] = useState(currentMonth);
  const [tglMulai, setTglMulai] = useState('');
  const [tglSelesai, setTglSelesai] = useState('');
  const [exportingPdf, setExportingPdf] = useState(false);

  const filter: ReportFilter = useMemo(
    () => ({ orderId, operatorId, bulan, tglMulai, tglSelesai }),
    [orderId, operatorId, bulan, tglMulai, tglSelesai]
  );

  const table = useMemo(
    () => buildReportTable(selectedId, data, filter),
    [selectedId, data, filter]
  );

  const activeDef = REPORT_DEFS.find((r) => r.id === selectedId)!;

  const handleExcel = () => {
    try {
      exportReportExcel(table);
      onNotify('success', `File Excel "${table.filenameBase}.xlsx" berhasil diunduh.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal membuat file Excel.');
    }
  };

  const handlePdf = async () => {
    setExportingPdf(true);
    try {
      await exportReportPdf(selectedId, table, data, filter);
      onNotify('success', `File PDF "${table.filenameBase}.pdf" berhasil diunduh.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal membuat file PDF.');
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Daftar 7 Laporan */}
      <aside className="lg:col-span-4 rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
          <h2 className="text-sm font-bold text-slate-900">7 Format Laporan Operasional</h2>
        </div>
        {REPORT_DEFS.map((rep) => {
          const active = selectedId === rep.id;
          return (
            <button
              key={rep.id}
              type="button"
              onClick={() => setSelectedId(rep.id)}
              className={`w-full text-left px-4 py-3.5 transition-colors ${
                active ? 'bg-[#005EA8]/8 shadow-[inset_3px_0_0_#005EA8]' : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-bold ${active ? 'text-[#0B3A6E]' : 'text-slate-900'}`}>
                  {rep.title}
                </span>
                <span className="text-[10px] font-medium text-slate-400 shrink-0">{rep.category}</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1 leading-snug">{rep.description}</p>
            </button>
          );
        })}
      </aside>

      {/* Filter, Aksi Unduh & Pratinjau Tabel */}
      <section className="lg:col-span-8 space-y-4 min-w-0">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FileBarChart2 className="h-4 w-4 text-[#005EA8]" aria-hidden="true" />
                {activeDef.title}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">{table.subtitle} · {table.rows.length} baris</p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExcel}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 min-h-[40px]"
              >
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                Unduh Excel
              </button>
              <button
                type="button"
                disabled={exportingPdf}
                onClick={() => void handlePdf()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#005EA8] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B3A6E] disabled:opacity-50 min-h-[40px]"
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                {exportingPdf ? 'Membuat PDF...' : 'Unduh PDF'}
              </button>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-3 border-t border-slate-100 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Order</label>
              <SearchableSelect value={orderId} onChange={(e) => setOrderId(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 min-h-[36px]">
                <option value="">Semua Order</option>
                {orders.filter((o) => o.aktif).map((o) => (
                  <option key={o.id} value={o.id}>{o.no_order}</option>
                ))}
              </SearchableSelect>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Operator</label>
              <SearchableSelect value={operatorId} onChange={(e) => setOperatorId(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 min-h-[36px]">
                <option value="">Semua Operator</option>
                {master.Operator.filter((o) => o.aktif).map((o) => (
                  <option key={o.id} value={o.id}>{o.nama}</option>
                ))}
              </SearchableSelect>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Bulan</label>
              <input type="month" value={bulan} onChange={(e) => setBulan(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 min-h-[36px]" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Mulai</label>
              <input type="date" value={tglMulai} onChange={(e) => setTglMulai(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 min-h-[36px]" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Selesai</label>
              <input type="date" value={tglSelesai} onChange={(e) => setTglSelesai(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 min-h-[36px]" />
            </div>
          </div>
        </div>

        {/* Pratinjau Tabel */}
        <div className="rounded-xl border border-slate-200 bg-white card-accent-indigo overflow-hidden">
          {table.rows.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-500">
              Tidak ada data untuk laporan & filter yang dipilih.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    {table.headers.map((h) => (
                      <th key={h} className="px-3.5 py-2.5 whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {table.rows.slice(0, 100).map((row, idx) => (
                    <tr key={idx}>
                      {row.map((cell, ci) => (
                        <td key={ci} className="px-3.5 py-2 text-slate-700 whitespace-nowrap tabular-nums">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {table.rows.length > 100 && (
                <p className="px-4 py-2 text-[11px] text-slate-500 border-t border-slate-100">
                  Menampilkan 100 dari {table.rows.length} baris. Seluruh data disertakan saat mengunduh Excel/PDF.
                </p>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
