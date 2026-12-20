import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Upload, Download, AlertTriangle, X, CheckCircle2 } from 'lucide-react';
import type { BarisOrder, MasterDataMap, UnitMedia } from '../../types';
import { apiCall } from '../../lib/api';
import { normalizeNomorBody } from '../../lib/utils';

type ImportTarget = 'Armada' | 'JenisBus' | 'Rute' | 'Renop' | 'Agency' | 'Sales';

interface MasterImportModalProps {
  target: ImportTarget;
  master: MasterDataMap;
  barisOrders: BarisOrder[];
  unitMedia: UnitMedia[];
  onClose: () => void;
  onImported: (target: ImportTarget, rows: unknown[]) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface ParsedRow {
  rowNum: number;
  data: Record<string, unknown>;
  error: string;
  label: string;
}

const TEMPLATE_HEADERS: Record<ImportTarget, string[]> = {
  Armada: ['nomor_body', 'jenis_bus'],
  JenisBus: ['label', 'tipe_bus', 'operator'],
  Rute: ['kode_rute', 'nama_rute', 'layanan'],
  Renop: ['kode_rute', 'jenis_bus', 'jumlah'],
  Agency: ['nama', 'pic', 'telepon', 'alamat'],
  Sales: ['nama', 'nik', 'telepon'],
};

const OCCUPIED_STATUSES = new Set([
  'DIJADWALKAN_PASANG',
  'MENUNGGU_PERSETUJUAN',
  'AKTIF',
  'MENUNGGU_KEPUTUSAN',
  'MENUNGGU_PELEPASAN',
  'DIJADWALKAN_LEPAS',
]);

export const MasterImportModal: React.FC<MasterImportModalProps> = ({
  target,
  master,
  barisOrders,
  unitMedia,
  onClose,
  onImported,
  onNotify,
}) => {
  const [fileName, setFileName] = useState('');
  const [parsed, setParsed] = useState<ParsedRow[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const handleDownloadTemplate = () => {
    const headers = TEMPLATE_HEADERS[target];
    const sampleRows: Record<ImportTarget, string[][]> = {
      Armada: [
        ['MYS 210103', master.JenisBus[0]?.label || 'MYS MAXI 100'],
        ['TJ-230303', master.JenisBus[2]?.label || 'SWAKELOLA SCANIA ARTIC'],
      ],
      JenisBus: [
        ['MYS MAXI BARU', master.TipeBus[0]?.nama || 'Maxi', master.Operator[1]?.nama || 'Mayasari Bakti'],
      ],
      Rute: [['6', 'Ragunan — Galunggung', 'BRT']],
      Renop: [
        [master.Rute[0]?.kode_rute || '1', master.JenisBus[2]?.label || 'SWAKELOLA SCANIA ARTIC', '3'],
      ],
      Agency: [
        ['PT Mitra Media Nusantara', 'Budi Santoso', '0812-3456-7890', 'Jl. Sudirman No. 10, Jakarta'],
      ],
      Sales: [
        ['Rina Wijaya', 'TJ-SLS-001', '0812-1111-2222'],
      ],
    };
    const ws = XLSX.utils.aoa_to_sheet([headers, ...sampleRows[target]]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, target);
    XLSX.writeFile(wb, `template_impor_${target.toLowerCase()}.xlsx`);
  };

  const getField = (row: Record<string, unknown>, candidates: string[]): string => {
    const keys = Object.keys(row);
    for (const c of candidates) {
      const match = keys.find((k) => k.trim().toLowerCase().replace(/[\s\-_]+/g, '') === c);
      if (match) return String(row[match] ?? '').trim();
    }
    return '';
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });

      const out: ParsedRow[] = rawRows.map((raw, idx) => {
        const rowNum = idx + 2;
        if (target === 'Armada') {
          const nomor_body = getField(raw, ['nomorbody', 'nobody', 'nobus', 'body']);
          const jenisLabel = getField(raw, ['jenisbus', 'jenis', 'tipejenis']);
          const jb = master.JenisBus.find(
            (j) => j.aktif && j.label.toLowerCase() === jenisLabel.toLowerCase()
          );
          let err = '';
          if (!nomor_body) err = 'Nomor body kosong';
          else if (!jb) err = `Jenis bus "${jenisLabel}" tidak ditemukan di master`;
          return {
            rowNum,
            label: `${nomor_body || '-'} → ${jenisLabel || '-'}`,
            error: err,
            data: {
              nomor_body,
              nomor_body_norm: normalizeNomorBody(nomor_body),
              jenis_bus_id: jb?.id || '',
            },
          };
        }

        if (target === 'JenisBus') {
          const label = getField(raw, ['label', 'jenisbus', 'nama']);
          const tipeNama = getField(raw, ['tipebus', 'tipe']);
          const opNama = getField(raw, ['operator', 'namaoperator']);
          const tb = master.TipeBus.find((t) => t.aktif && t.nama.toLowerCase() === tipeNama.toLowerCase());
          const op = master.Operator.find((o) => o.aktif && o.nama.toLowerCase() === opNama.toLowerCase());
          let err = '';
          if (!label) err = 'Label kosong';
          else if (!tb) err = `Tipe bus "${tipeNama}" tidak ditemukan`;
          else if (!op) err = `Operator "${opNama}" tidak ditemukan`;
          return {
            rowNum,
            label: `${label || '-'} (${tipeNama || '-'} / ${opNama || '-'})`,
            error: err,
            data: { label, tipe_bus_id: tb?.id || '', operator_id: op?.id || '' },
          };
        }

        if (target === 'Rute') {
          const kode_rute = getField(raw, ['koderute', 'kode', 'rute']).toUpperCase();
          const nama_rute = getField(raw, ['namarute', 'nama', 'trayek']);
          const layanan = getField(raw, ['layanan', 'jenis']) || 'BRT';
          const err = !kode_rute || !nama_rute ? 'Kode atau nama rute kosong' : '';
          return {
            rowNum,
            label: `${kode_rute || '-'} — ${nama_rute || '-'} (${layanan})`,
            error: err,
            data: { kode_rute, nama_rute, layanan },
          };
        }

        if (target === 'Agency') {
          const nama = getField(raw, ['nama', 'namaagency', 'agency', 'mitra', 'namamitra']);
          const pic = getField(raw, ['pic', 'picmitra', 'kontak']);
          const telepon = getField(raw, ['telepon', 'notelp', 'telp', 'hp', 'nohp', 'phone']);
          const alamat = getField(raw, ['alamat', 'address']);
          const err = !nama ? 'Nama agency/mitra kosong' : '';
          return {
            rowNum,
            label: `${nama || '-'}${pic ? ` · PIC ${pic}` : ''}${telepon ? ` · ${telepon}` : ''}`,
            error: err,
            data: { nama, pic, telepon, alamat },
          };
        }

        if (target === 'Sales') {
          const nama = getField(raw, ['nama', 'namasales', 'sales']);
          const nik = getField(raw, ['nik', 'kodesales', 'idkaryawan']);
          const telepon = getField(raw, ['telepon', 'notelp', 'telp', 'hp', 'nohp', 'phone']);
          const err = !nama ? 'Nama sales kosong' : '';
          return {
            rowNum,
            label: `${nama || '-'}${nik ? ` · NIK ${nik}` : ''}${telepon ? ` · ${telepon}` : ''}`,
            error: err,
            data: { nama, nik, telepon },
          };
        }

        // Renop
        const kodeRute = getField(raw, ['koderute', 'rute']).toUpperCase();
        const jenisLabel = getField(raw, ['jenisbus', 'jenis']);
        const jumlahStr = getField(raw, ['jumlah', 'qty', 'unit']);
        const jumlah = Number(jumlahStr);
        const rt = master.Rute.find((r) => r.aktif && r.kode_rute.toUpperCase() === kodeRute);
        const jb = master.JenisBus.find((j) => j.aktif && j.label.toLowerCase() === jenisLabel.toLowerCase());
        let err = '';
        if (!rt) err = `Kode rute "${kodeRute}" tidak ditemukan`;
        else if (!jb) err = `Jenis bus "${jenisLabel}" tidak ditemukan`;
        else if (isNaN(jumlah) || jumlah < 0) err = 'Jumlah harus angka >= 0';
        return {
          rowNum,
          label: `Rute ${kodeRute || '-'} · ${jenisLabel || '-'} : ${jumlahStr} unit`,
          error: err,
          data: { rute_id: rt?.id || '', jenis_bus_id: jb?.id || '', jumlah: isNaN(jumlah) ? 0 : jumlah },
        };
      });

      setParsed(out);
    } catch {
      onNotify('error', 'Gagal membaca file Excel/CSV. Pastikan format file valid.');
    }
  };

  const validRows = parsed.filter((p) => !p.error);
  const errorRows = parsed.filter((p) => p.error);

  // Pratinjau selisih & peringatan Renop < unit terisi
  const renopSummary = useMemo(() => {
    if (target !== 'Renop' || parsed.length === 0) return null;
    const oldMap = new Map<string, number>();
    for (const r of master.Renop.filter((x) => x.aktif)) {
      const k = `${r.rute_id}|${r.jenis_bus_id}`;
      oldMap.set(k, (oldMap.get(k) || 0) + Number(r.jumlah || 0));
    }
    const newMap = new Map<string, number>();
    for (const v of validRows) {
      const k = `${v.data.rute_id}|${v.data.jenis_bus_id}`;
      newMap.set(k, (newMap.get(k) || 0) + Number(v.data.jumlah || 0));
    }

    const keys = Array.from(new Set([...oldMap.keys(), ...newMap.keys()]));
    const diffs = keys.map((k) => {
      const [ruteId, jenisId] = k.split('|');
      const lama = oldMap.get(k) || 0;
      const baru = newMap.get(k) || 0;
      const rute = master.Rute.find((r) => r.id === ruteId);
      const jenis = master.JenisBus.find((j) => j.id === jenisId);
      return { ruteId, jenisId, ruteKode: rute?.kode_rute || '?', jenisLabel: jenis?.label || '?', lama, baru, selisih: baru - lama };
    });

    // Hitung unit media terisi per (rute_id, tipe_bus_id) dibanding total renop baru per (rute_id, tipe_bus_id)
    const tipeWarnings: string[] = [];
    const newByRuteTipe = new Map<string, number>();
    for (const d of diffs) {
      const jb = master.JenisBus.find((j) => j.id === d.jenisId);
      if (!jb) continue;
      const rtKey = `${d.ruteId}|${jb.tipe_bus_id}`;
      newByRuteTipe.set(rtKey, (newByRuteTipe.get(rtKey) || 0) + d.baru);
    }

    const occupiedKeys = new Map<string, Set<string>>();
    for (const um of unitMedia.filter((u) => u.aktif && OCCUPIED_STATUSES.has(u.status))) {
      const bo = barisOrders.find((b) => b.id === um.baris_order_id);
      if (!bo) continue;
      const rtKey = `${bo.rute_id}|${bo.tipe_bus_id}`;
      if (!occupiedKeys.has(rtKey)) occupiedKeys.set(rtKey, new Set());
      occupiedKeys.get(rtKey)!.add(um.armada_id);
    }

    occupiedKeys.forEach((armadaSet, rtKey) => {
      const [ruteId, tipeId] = rtKey.split('|');
      const baru = newByRuteTipe.get(rtKey) || 0;
      const terisi = armadaSet.size;
      if (baru < terisi) {
        const ruteKode = master.Rute.find((r) => r.id === ruteId)?.kode_rute || ruteId;
        const tipeNama = master.TipeBus.find((t) => t.id === tipeId)?.nama || tipeId;
        tipeWarnings.push(
          `Rute ${ruteKode} (${tipeNama}): Renop baru ${baru} unit lebih kecil dari ${terisi} unit bus yang sedang terisi.`
        );
      }
    });

    return { diffs, tipeWarnings };
  }, [target, parsed, validRows, master, barisOrders, unitMedia]);

  const handleImport = async () => {
    if (validRows.length === 0) return;
    setSubmitting(true);
    const res = await apiCall<{ rows: unknown[]; added?: number; updated?: number; saved?: number }>(
      'importMaster',
      {
        entity: target,
        rows: validRows.map((v) => v.data),
        replaceAll: target === 'Renop',
      }
    );
    setSubmitting(false);

    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal mengimpor data.');
      return;
    }

    onImported(target, res.data.rows);
    if (target === 'Renop') {
      onNotify('success', `Renop diperbarui: ${res.data.saved ?? validRows.length} baris disimpan.`);
    } else {
      onNotify(
        'success',
        `Impor ${target} selesai (tambah ${res.data.added ?? 0}, perbarui ${res.data.updated ?? 0}).`
      );
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 modal-safe-pad backdrop-blur-xs">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Impor Excel / CSV — {target}</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {target === 'Renop'
                ? 'Mengganti seluruh data Renop setelah Anda meninjau selisih dan peringatan.'
                : 'Baris yang sudah ada akan diperbarui; baris baru akan ditambahkan.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 min-h-[40px] min-w-[40px] flex items-center justify-center"
            aria-label="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">
            <label className="inline-flex items-center gap-2 rounded-lg bg-[#005EA8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B3A6E] cursor-pointer min-h-[42px]">
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>{fileName ? 'Pilih File Lain' : 'Pilih File .xlsx / .csv'}</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 min-h-[40px]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Unduh Template Excel
            </button>
          </div>

          {fileName && (
            <p className="text-xs text-slate-600">
              File: <strong className="text-slate-900">{fileName}</strong> ·{' '}
              <span className="tabular-nums">{parsed.length}</span> baris dibaca ·{' '}
              <span className="text-emerald-700 font-semibold tabular-nums">{validRows.length} valid</span> ·{' '}
              <span className={`${errorRows.length > 0 ? 'text-red-700 font-semibold' : 'text-slate-500'} tabular-nums`}>
                {errorRows.length} bermasalah
              </span>
            </p>
          )}

          {/* Peringatan Renop lebih kecil dari unit terisi */}
          {renopSummary && renopSummary.tipeWarnings.length > 0 && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-red-800">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Peringatan: Renop Lebih Kecil dari Unit yang Terisi</span>
              </div>
              <ul className="list-disc list-inside text-xs text-red-800 space-y-1">
                {renopSummary.tipeWarnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Pratinjau selisih Renop */}
          {renopSummary && renopSummary.diffs.length > 0 && (
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 border-b border-slate-200">
                Pratinjau Selisih Renop (Lama vs Baru)
              </div>
              <div className="overflow-x-auto max-h-52">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50/70 text-slate-500 border-b border-slate-100">
                    <tr>
                      <th className="py-2 px-3">Rute</th>
                      <th className="py-2 px-3">Jenis Bus</th>
                      <th className="py-2 px-3 text-right">Lama</th>
                      <th className="py-2 px-3 text-right">Baru</th>
                      <th className="py-2 px-3 text-right">Selisih</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {renopSummary.diffs.map((d) => (
                      <tr key={`${d.ruteId}|${d.jenisId}`}>
                        <td className="py-2 px-3 font-mono font-medium">{d.ruteKode}</td>
                        <td className="py-2 px-3">{d.jenisLabel}</td>
                        <td className="py-2 px-3 text-right tabular-nums">{d.lama}</td>
                        <td className="py-2 px-3 text-right tabular-nums font-medium">{d.baru}</td>
                        <td
                          className={`py-2 px-3 text-right tabular-nums font-semibold ${
                            d.selisih < 0
                              ? 'text-red-700'
                              : d.selisih > 0
                                ? 'text-emerald-700'
                                : 'text-slate-400'
                          }`}
                        >
                          {d.selisih > 0 ? `+${d.selisih}` : d.selisih}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tabel Pratinjau Baris */}
          {parsed.length > 0 && (
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 border-b border-slate-200">
                Pratinjau Baris Data (Maks 100 baris pertama)
              </div>
              <div className="overflow-x-auto max-h-60">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50/70 text-slate-500 border-b border-slate-100">
                    <tr>
                      <th className="py-2 px-3 w-14">Baris</th>
                      <th className="py-2 px-3">Ringkasan</th>
                      <th className="py-2 px-3">Validasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsed.slice(0, 100).map((p) => (
                      <tr key={p.rowNum} className={p.error ? 'bg-red-50/40' : ''}>
                        <td className="py-2 px-3 font-mono text-slate-500 tabular-nums">{p.rowNum}</td>
                        <td className="py-2 px-3 text-slate-800">{p.label}</td>
                        <td className="py-2 px-3">
                          {p.error ? (
                            <span className="text-red-700 font-medium">{p.error}</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Siap
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 min-h-[42px]"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleImport}
            disabled={validRows.length === 0 || submitting}
            className="rounded-lg bg-[#005EA8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0B3A6E] disabled:opacity-50 min-h-[42px]"
          >
            {submitting
              ? 'Mengimpor...'
              : target === 'Renop'
                ? `Ganti Renop (${validRows.length} baris)`
                : `Impor ${validRows.length} Baris Valid`}
          </button>
        </div>
      </div>
    </div>
  );
};
