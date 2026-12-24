import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Upload, Download, X, AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react';
import type { BarisOrder, MasterDataMap, OrderRecord, UnitMedia } from '../../types';
import { apiCall } from '../../lib/api';
import { normalizeNomorBody } from '../../lib/utils';

export interface OrderImportResult {
  createdOrders: number;
  createdBaris: number;
  createdUnits: number;
  skipped: number;
  createdMasterCount: Record<string, number>;
  updatedMaster: Partial<MasterDataMap>;
  orders: OrderRecord[];
  barisOrders: BarisOrder[];
  unitMedia: UnitMedia[];
}

interface OrderImportModalProps {
  master: MasterDataMap;
  orders: OrderRecord[];
  onClose: () => void;
  onImported: (result: OrderImportResult) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface ImportRowPayload {
  no_order: string;
  tanggal_order: string;
  agency: string;
  sales: string;
  sales_nik: string;
  sales_telepon: string;
  brand: string;
  rute: string;
  nama_rute: string;
  tipe_bus: string;
  operator: string;
  nomor_body: string;
  media: string;
  kategori_media: string;
  tanggal_awal: string;
  tanggal_akhir: string;
  pola_hari: string;
  catatan: string;
}

interface ParsedOrderRow {
  rowNum: number;
  data: ImportRowPayload;
  error: string;
  newMasters: string[];
  existingOrder: boolean;
}

const TEMPLATE_HEADERS = [
  'no_order',
  'tanggal_order',
  'agency',
  'sales',
  'sales_nik',
  'sales_telepon',
  'brand',
  'rute',
  'tipe_bus',
  'operator',
  'nomor_body',
  'media',
  'tanggal_awal',
  'tanggal_akhir',
  'pola_hari',
  'catatan',
];

const CHUNK_SIZE = 50;

function parseExcelDate(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof raw === 'number' && raw > 20000 && raw < 80000) {
    const utcDays = Math.floor(raw - 25569);
    const dt = new Date(utcDays * 86400 * 1000);
    if (!isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
  }
  const str = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const slashMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (slashMatch) {
    const d = slashMatch[1].padStart(2, '0');
    const m = slashMatch[2].padStart(2, '0');
    const y = slashMatch[3];
    return `${y}-${m}-${d}`;
  }
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return '';
}

export const OrderImportModal: React.FC<OrderImportModalProps> = ({
  master,
  orders,
  onClose,
  onImported,
  onNotify,
}) => {
  const [fileName, setFileName] = useState('');
  const [parsed, setParsed] = useState<ParsedOrderRow[]>([]);
  const [autoCreateMaster, setAutoCreateMaster] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [progressText, setProgressText] = useState('');

  const handleDownloadTemplate = () => {
    const sample = [
      [
        'BRD-2026-0101',
        '2026-11-01',
        master.Agency[0]?.nama || 'PT Mitra Media Nusantara',
        (master.Sales || [])[0]?.nama || 'Rina Wijaya',
        (master.Sales || [])[0]?.nik || 'TJ-SLS-001',
        (master.Sales || [])[0]?.telepon || '0812-1111-2222',
        'Contoh Brand Aktif',
        master.Rute[0]?.kode_rute || '1',
        master.TipeBus[0]?.nama || 'Maxi',
        master.Operator[0]?.nama || 'Mayasari Bakti',
        master.Armada[0]?.nomor_body || 'TJ-230301',
        master.Media[0]?.nama || 'Full Body',
        '2026-11-15',
        '2027-01-15',
        'SETIAP_HARI',
        'Order aktif (tanpa jumlah tayang)',
      ],
    ];
    const ws = XLSX.utils.aoa_to_sheet([TEMPLATE_HEADERS, ...sample]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'OrderAktif');
    XLSX.writeFile(wb, 'template_impor_order_aktif.xlsx');
  };

  const getRawField = (row: Record<string, unknown>, candidates: string[]): unknown => {
    const keys = Object.keys(row);
    for (const c of candidates) {
      const match = keys.find(
        (k) => k.trim().toLowerCase().replace(/[\s\-_./]+/g, '') === c
      );
      if (match !== undefined) return row[match];
    }
    return '';
  };

  const getText = (row: Record<string, unknown>, candidates: string[]): string =>
    String(getRawField(row, candidates) ?? '').trim();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });

      const agencySet = new Set(master.Agency.map((a) => String(a.nama ?? '').trim().toLowerCase()));
      const salesNameSet = new Set((master.Sales || []).map((s) => String(s.nama ?? '').trim().toLowerCase()));
      const salesNikSet = new Set(
        (master.Sales || []).map((s) => String(s.nik ?? '').trim().toLowerCase()).filter(Boolean)
      );
      const ruteSet = new Set(master.Rute.map((r) => String(r.kode_rute ?? '').trim().toUpperCase()));
      const tipeMapByName = new Map(
        master.TipeBus.map((t) => [String(t.nama ?? '').trim().toLowerCase(), t])
      );
      const opMapByName = new Map(
        master.Operator.map((o) => [String(o.nama ?? '').trim().toLowerCase(), o])
      );
      const armadaByNorm = new Map(
        master.Armada.map((a) => [String(a.nomor_body_norm ?? ''), a])
      );
      const mediaSet = new Set(master.Media.map((m) => String(m.nama ?? '').trim().toLowerCase()));
      const existingOrderNoSet = new Set(orders.map((o) => String(o.no_order ?? '').trim().toUpperCase()));

      const out: ParsedOrderRow[] = rawRows
        .map((raw, idx) => {
          const rowNum = idx + 2;
          const no_order = getText(raw, ['noorder', 'nomororder', 'orderno', 'orderid']).toUpperCase();
          const tanggal_order = parseExcelDate(
            getRawField(raw, ['tanggalorder', 'tglorder', 'orderdate'])
          );
          const agency = getText(raw, ['agency', 'mitra', 'namaagency', 'namamitra']);
          const sales = getText(raw, ['sales', 'namasales', 'picsales', 'pic']);
          const sales_nik = getText(raw, ['salesnik', 'niksales', 'nik']);
          const sales_telepon = getText(raw, ['salestelepon', 'notelpsales', 'telpsales', 'hpsales']);
          const brand = getText(raw, ['brand', 'namabrand', 'klien', 'advertiser']);
          const rute = getText(raw, ['rute', 'koderute', 'koridor']).toUpperCase();
          const nama_rute = getText(raw, ['namarute', 'trayek']);
          const tipe_bus = getText(raw, ['tipebus', 'tipe', 'typebus']);
          const operator = getText(raw, ['operator', 'namaoperator', 'operatornama']);
          const nomor_body = getText(raw, ['nomorbody', 'nobody', 'nobus', 'body']);
          const media = getText(raw, ['media', 'namamedia', 'jenismedia']);
          const kategori_media = getText(raw, ['kategorimedia', 'kategori']);
          const tanggal_awal = parseExcelDate(
            getRawField(raw, ['tanggalawal', 'tglawal', 'mulaitayang', 'tanggalmulai', 'tglmulai', 'start'])
          );
          const tanggal_akhir = parseExcelDate(
            getRawField(raw, ['tanggalakhir', 'tglakhir', 'akhirtayang', 'tanggalselesai', 'tglselesai', 'end'])
          );
          const pola_hari = getText(raw, ['polahari', 'pola', 'hari']) || 'SETIAP_HARI';
          const catatan = getText(raw, ['catatan', 'keterangan', 'notes']);

          const normBody = normalizeNomorBody(nomor_body);
          const existingArmada = normBody ? armadaByNorm.get(normBody) : undefined;
          const inferredOp = !operator && existingArmada?.operator_id
            ? master.Operator.find((o) => o.id === existingArmada.operator_id)?.nama || ''
            : '';
          const effectiveOp = operator || inferredOp;

          const errors: string[] = [];
          if (!agency) errors.push('Agency kosong');
          if (!brand) errors.push('Brand kosong');
          if (!rute) errors.push('Rute kosong');
          if (!tipe_bus) errors.push('Tipe bus kosong');
          if (!effectiveOp) errors.push('Operator kosong');
          if (!nomor_body) errors.push('No. body kosong');
          if (!media) errors.push('Media kosong');
          if (!tanggal_awal) errors.push('Tgl awal tidak valid');
          if (!tanggal_akhir) errors.push('Tgl akhir tidak valid');
          if (tanggal_awal && tanggal_akhir && tanggal_akhir < tanggal_awal) {
            errors.push('Tgl akhir < tgl awal');
          }

          const matchedTipe = tipe_bus ? tipeMapByName.get(tipe_bus.toLowerCase()) : undefined;
          const matchedOp = effectiveOp ? opMapByName.get(effectiveOp.toLowerCase()) : undefined;

          const newMasters: string[] = [];
          if (agency && !agencySet.has(agency.toLowerCase())) newMasters.push(`Mitra: ${agency}`);
          if (
            sales &&
            !salesNameSet.has(sales.toLowerCase()) &&
            (!sales_nik || !salesNikSet.has(sales_nik.toLowerCase()))
          ) {
            newMasters.push(`Sales: ${sales}`);
          }
          if (rute && !ruteSet.has(rute)) newMasters.push(`Rute: ${rute}`);
          if (tipe_bus && !matchedTipe) newMasters.push(`Tipe: ${tipe_bus}`);
          if (effectiveOp && !matchedOp) newMasters.push(`Operator: ${effectiveOp}`);
          if (normBody && !existingArmada) newMasters.push(`Armada: ${nomor_body}`);
          if (media) {
            for (const mn of media.split(/[;,]+/).map((s) => s.trim()).filter(Boolean)) {
              if (!mediaSet.has(mn.toLowerCase())) newMasters.push(`Media: ${mn}`);
            }
          }

          return {
            rowNum,
            data: {
              no_order,
              tanggal_order: tanggal_order || tanggal_awal,
              agency,
              sales,
              sales_nik,
              sales_telepon,
              brand,
              rute,
              nama_rute,
              tipe_bus,
              operator: effectiveOp,
              nomor_body,
              media,
              kategori_media,
              tanggal_awal,
              tanggal_akhir,
              pola_hari,
              catatan,
            },
            error: errors.join('; '),
            newMasters,
            existingOrder: Boolean(no_order && existingOrderNoSet.has(no_order)),
          };
        })
        .filter((r) => {
          const d = r.data;
          return Boolean(d.no_order || d.agency || d.brand || d.nomor_body || d.media);
        });

      setParsed(out);
    } catch {
      onNotify('error', 'Gagal membaca file Excel/CSV. Pastikan format file valid.');
    } finally {
      e.target.value = '';
    }
  };

  const summary = useMemo(() => {
    const valid = parsed.filter((p) => !p.error && (autoCreateMaster || p.newMasters.length === 0));
    const blockedByMaster = !autoCreateMaster
      ? parsed.filter((p) => !p.error && p.newMasters.length > 0)
      : [];
    const invalid = parsed.filter((p) => Boolean(p.error));
    const uniqueOrders = new Set(
      valid.map((v) => v.data.no_order || `${v.data.agency}|${v.data.brand}|${v.data.tanggal_awal}`)
    );
    const uniqueNewMasters = new Set<string>();
    for (const v of valid) {
      for (const nm of v.newMasters) uniqueNewMasters.add(nm);
    }
    return { valid, blockedByMaster, invalid, uniqueOrderCount: uniqueOrders.size, uniqueNewMasters: Array.from(uniqueNewMasters) };
  }, [parsed, autoCreateMaster]);

  const handleImport = async () => {
    if (summary.valid.length === 0) return;
    setSubmitting(true);
    setProgressText('Menyiapkan pengiriman...');

    let totalOrders = 0;
    let totalBaris = 0;
    let totalUnits = 0;
    let totalSkipped = 0;
    const aggMasterCount: Record<string, number> = {};
    let lastResult: OrderImportResult | null = null;
    const mergedUpdatedMaster: Partial<MasterDataMap> = {};

    try {
      const rows = summary.valid.map((v) => v.data);
      const totalChunks = Math.ceil(rows.length / CHUNK_SIZE);

      for (let i = 0; i < totalChunks; i++) {
        const chunk = rows.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
        setProgressText(`Mengimpor batch ${i + 1} dari ${totalChunks} (${chunk.length} baris)...`);
        const res = await apiCall<OrderImportResult>('importOrdersBatch', {
          rows: chunk,
          autoCreateMaster,
        });
        if (!res.ok || !res.data) {
          throw new Error(res.error || `Gagal pada batch ${i + 1}.`);
        }
        totalOrders += res.data.createdOrders;
        totalBaris += res.data.createdBaris;
        totalUnits += res.data.createdUnits;
        totalSkipped += res.data.skipped;
        Object.entries(res.data.createdMasterCount || {}).forEach(([k, v]) => {
          aggMasterCount[k] = (aggMasterCount[k] || 0) + Number(v || 0);
        });
        Object.assign(mergedUpdatedMaster, res.data.updatedMaster || {});
        lastResult = res.data;
      }

      if (lastResult) {
        onImported({
          ...lastResult,
          createdOrders: totalOrders,
          createdBaris: totalBaris,
          createdUnits: totalUnits,
          skipped: totalSkipped,
          createdMasterCount: aggMasterCount,
          updatedMaster: mergedUpdatedMaster,
        });
      }

      const addedMasterTotal = Object.values(aggMasterCount).reduce((s, n) => s + n, 0);
      onNotify(
        'success',
        `Impor selesai: ${totalOrders} order, ${totalBaris} baris, ${totalUnits} unit aktif${addedMasterTotal > 0 ? `, +${addedMasterTotal} master baru otomatis` : ''}${totalSkipped > 0 ? ` (${totalSkipped} dilewati)` : ''}.`
      );
      onClose();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengimpor data order.');
    } finally {
      setSubmitting(false);
      setProgressText('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 modal-safe-pad backdrop-blur-xs">
      <div className="w-full max-w-4xl max-h-[92dvh] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#0F172A]">
              Impor Data Order Aktif (Excel / CSV)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Seluruh baris yang diimpor otomatis berstatus <strong>BERJALAN / AKTIF TAYANG</strong> (tanpa kolom jumlah tayang).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 min-h-[40px] min-w-[40px] flex items-center justify-center"
            aria-label="Tutup modal impor order"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Panduan & Unduh Template */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-600 space-y-1">
              <p className="font-semibold text-[#0F172A]">Format Kolom Utama:</p>
              <p>
                <span className="font-mono text-[11px]">no_order, tanggal_order, agency, sales, sales_nik, sales_telepon, brand, rute, tipe_bus, operator, nomor_body, media, tanggal_awal, tanggal_akhir</span>.
              </p>
              <p className="text-slate-500">
                Jika satu order punya banyak bus, tulis 1 baris per nomor body dengan <span className="font-mono">no_order</span> yang sama — sistem akan mengelompokkannya otomatis.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#1E3A5F]/30 bg-white px-4 py-2.5 text-xs font-semibold text-[#1E3A5F] hover:bg-[#1E3A5F]/5 min-h-[42px] whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Unduh Template
            </button>
          </div>

          {/* Input File & Opsi Auto-Create Master */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <label className="flex items-center gap-3 rounded-xl border-2 border-dashed border-slate-300 bg-white px-4 py-4 cursor-pointer hover:border-[#0D9488] transition-colors">
              <span className="h-10 w-10 rounded-xl bg-teal-50 text-[#0D9488] flex items-center justify-center shrink-0">
                <Upload className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#0F172A] truncate">
                  {fileName || 'Pilih File Excel (.xlsx) atau .csv'}
                </p>
                <p className="text-xs text-slate-500">Data dibaca di browser sebelum disimpan bertahap.</p>
              </div>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => void handleFileChange(e)}
                className="sr-only"
                disabled={submitting}
              />
            </label>

            <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 cursor-pointer">
              <input
                type="checkbox"
                checked={autoCreateMaster}
                onChange={(e) => setAutoCreateMaster(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0D9488]"
                disabled={submitting}
              />
              <div className="text-xs">
                <p className="font-semibold text-[#0F172A] flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[#0D9488]" aria-hidden="true" />
                  Otomatis tambahkan Master yang belum ada
                </p>
                <p className="text-slate-500 mt-0.5">
                  Mitra/Agency, Sales, Rute, Tipe Bus, Operator, Armada, dan Media baru akan dibuat otomatis saat impor.
                </p>
              </div>
            </label>
          </div>

          {parsed.length > 0 && (
            <>
              {/* Ringkasan */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-3">
                  <p className="text-xl font-bold text-emerald-700 tabular-nums">{summary.valid.length}</p>
                  <p className="text-[11px] font-medium text-slate-500">Baris Siap Impor</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-3">
                  <p className="text-xl font-bold text-[#1E3A5F] tabular-nums">{summary.uniqueOrderCount}</p>
                  <p className="text-[11px] font-medium text-slate-500">Order Unik</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-3">
                  <p className="text-xl font-bold text-amber-700 tabular-nums">
                    {summary.uniqueNewMasters.length}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500">
                    {autoCreateMaster ? 'Master Baru Otomatis' : 'Master Belum Terdaftar'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-3">
                  <p className="text-xl font-bold text-rose-700 tabular-nums">
                    {summary.invalid.length + summary.blockedByMaster.length}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500">Baris Error / Dilewati</p>
                </div>
              </div>

              {summary.uniqueNewMasters.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900 space-y-1.5">
                  <p className="font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
                    {autoCreateMaster
                      ? 'Master berikut belum ada dan akan ditambahkan otomatis:'
                      : 'Master berikut belum ada (centang opsi otomatis di atas untuk menambahkan):'}
                  </p>
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    {summary.uniqueNewMasters.slice(0, 20).join(' · ')}
                    {summary.uniqueNewMasters.length > 20
                      ? ` · +${summary.uniqueNewMasters.length - 20} lainnya`
                      : ''}
                  </p>
                </div>
              )}

              {/* Pratinjau Baris */}
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="max-h-72 overflow-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="sticky top-0 bg-slate-100 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2.5 px-3">Baris</th>
                        <th className="py-2.5 px-3">No. Order &amp; Brand</th>
                        <th className="py-2.5 px-3">Mitra &amp; Sales</th>
                        <th className="py-2.5 px-3">Body &amp; Media</th>
                        <th className="py-2.5 px-3">Periode</th>
                        <th className="py-2.5 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {parsed.slice(0, 120).map((row) => {
                        const isBlocked = !autoCreateMaster && !row.error && row.newMasters.length > 0;
                        return (
                          <tr key={row.rowNum} className={row.error || isBlocked ? 'bg-rose-50/40' : ''}>
                            <td className="py-2.5 px-3 font-mono text-slate-500">{row.rowNum}</td>
                            <td className="py-2.5 px-3">
                              <div className="font-mono font-semibold text-[#0F172A]">
                                {row.data.no_order || '(Otomatis)'}
                              </div>
                              <div className="text-slate-600">{row.data.brand || '-'}</div>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-medium text-slate-800">{row.data.agency || '-'}</div>
                              <div className="text-slate-500">{row.data.sales || 'Tanpa Sales'}</div>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-mono font-semibold text-slate-900">
                                {row.data.nomor_body || '-'}
                              </div>
                              <div className="text-slate-500">
                                Rute {row.data.rute || '-'} · {row.data.tipe_bus || '-'}
                                {row.data.operator ? ` · ${row.data.operator}` : ''} · {row.data.media || '-'}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 tabular-nums whitespace-nowrap text-slate-600">
                              {row.data.tanggal_awal || '?'} s.d. {row.data.tanggal_akhir || '?'}
                            </td>
                            <td className="py-2.5 px-3">
                              {row.error ? (
                                <span className="text-rose-700 font-semibold">{row.error}</span>
                              ) : isBlocked ? (
                                <span className="text-amber-800 font-semibold">
                                  Master belum ada
                                </span>
                              ) : row.newMasters.length > 0 ? (
                                <span className="inline-flex items-center gap-1 text-amber-800 font-semibold">
                                  <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  Siap (+{row.newMasters.length} master)
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                                  <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  {row.existingOrder ? 'Tambah ke Order' : 'Siap'}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {parsed.length > 120 && (
                  <div className="px-3 py-2 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500">
                    Menampilkan pratinjau 120 dari {parsed.length} baris. Seluruh baris valid tetap akan diimpor.
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <div className="px-5 sm:px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0 pb-safe">
          <div className="text-xs text-slate-600">
            {progressText ||
              (summary.valid.length > 0
                ? `${summary.valid.length} baris valid siap diimpor ke database.`
                : 'Unggah file Excel/CSV untuk mulai memproses.')}
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 min-h-[42px]"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={summary.valid.length === 0 || submitting}
              onClick={() => void handleImport()}
              className="rounded-xl bg-[#0F172A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E3A5F] disabled:opacity-50 min-h-[42px]"
            >
              {submitting ? 'Mengimpor...' : `Impor ${summary.valid.length} Baris`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
