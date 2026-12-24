import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Upload, Download, AlertTriangle, X, CheckCircle2 } from 'lucide-react';
import type {
  AlasanKategori,
  BarisOrder,
  MasterDataMap,
  MasterEntityName,
  MatriksMedia,
  UnitMedia,
} from '../../types';
import { apiCall } from '../../lib/api';
import { normalizeNomorBody } from '../../lib/utils';

interface MasterImportModalProps {
  target: MasterEntityName;
  master: MasterDataMap;
  barisOrders: BarisOrder[];
  unitMedia: UnitMedia[];
  onClose: () => void;
  onImported: (target: MasterEntityName, rows: unknown[]) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface ParsedRow {
  rowNum: number;
  data: Record<string, unknown>;
  error: string;
  label: string;
  mappedFromTipe?: boolean;
  mappedPair?: string;
}

const VALID_ALASAN_KATEGORI: AlasanKategori[] = [
  'JADWAL',
  'GANTI_BUS',
  'TAHAN_TAYANG',
  'STOP',
  'PERPANJANG',
  'REVISI_BA',
  'LAINNYA',
];

const TARGET_DISPLAY_LABEL: Record<MasterEntityName, string> = {
  Armada: 'Armada & Jenis Bus',
  Rute: 'Rute',
  Renop: 'Renop',
  Operator: 'Operator',
  TipeBus: 'Tipe Bus',
  JenisBus: 'Jenis Bus (Ref)',
  Media: 'Media',
  MatriksMedia: 'Matriks Media',
  Agency: 'Agency / Mitra',
  Sales: 'Sales',
  DepoPool: 'Depo / Pool',
  AlasanPerubahan: 'Alasan Perubahan',
  JenisKerusakan: 'Jenis Kerusakan',
  ChecklistNote: 'Checklist Note',
};

const TEMPLATE_HEADERS: Record<MasterEntityName, string[]> = {
  Armada: ['nomor_body', 'tipe_bus', 'jenis_bus', 'operator'],
  JenisBus: ['label', 'tipe_bus', 'operator'],
  Rute: ['kode_rute', 'nama_rute', 'layanan'],
  Renop: ['kode_rute', 'jenis_bus', 'tipe_bus', 'jumlah'],
  Operator: ['nama'],
  TipeBus: ['nama'],
  Media: ['nama', 'kategori', 'eksklusif'],
  MatriksMedia: ['tipe_bus', 'jenis_bus', 'media', 'tersedia'],
  Agency: ['nama', 'pic', 'telepon', 'alamat'],
  Sales: ['nama', 'nik', 'telepon'],
  DepoPool: ['nama'],
  AlasanPerubahan: ['nama', 'kategori'],
  JenisKerusakan: ['nama'],
  ChecklistNote: ['teks', 'urutan'],
};

const LEGACY_BATCH_SUPPORTED = new Set<MasterEntityName>([
  'Armada',
  'JenisBus',
  'Rute',
  'Renop',
  'Agency',
  'Sales',
]);

const OCCUPIED_STATUSES = new Set([
  'DIJADWALKAN_PASANG',
  'MENUNGGU_PERSETUJUAN',
  'AKTIF',
  'MENUNGGU_KEPUTUSAN',
  'MENUNGGU_PELEPASAN',
  'DIJADWALKAN_LEPAS',
]);

function parseBoolYesNo(raw: string): boolean | null {
  const v = raw.trim().toLowerCase();
  if (!v) return null;
  if (['ya', 'y', 'yes', 'true', '1', 'aktif', 'tersedia', 'eksklusif', 'v', '✓'].includes(v)) return true;
  if (['tidak', 'tdk', 'no', 'n', 'false', '0', 'nonaktif', 'non', '-', 'x'].includes(v)) return false;
  return null;
}

function normalizeKategoriMedia(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const low = trimmed.toLowerCase().replace(/[\s\-_/]+/g, '');
  if (low === 'fullbody') return 'FULL_BODY';
  if (low === 'interior') return 'INTERIOR';
  if (low === 'audiovideo' || low === 'av') return 'AUDIO_VIDEO';
  return trimmed.toUpperCase().replace(/\s+/g, '_');
}

function normalizeAlasanKategori(raw: string): AlasanKategori | '' {
  const upper = raw.trim().toUpperCase().replace(/[\s\-]+/g, '_');
  if (!upper) return '';
  if (VALID_ALASAN_KATEGORI.includes(upper as AlasanKategori)) return upper as AlasanKategori;
  if (upper.includes('JADWAL') || upper.includes('RESCHEDULE')) return 'JADWAL';
  if (upper.includes('GANTI')) return 'GANTI_BUS';
  if (upper.includes('TAHAN')) return 'TAHAN_TAYANG';
  if (upper.includes('STOP') || upper.includes('HENTI')) return 'STOP';
  if (upper.includes('PERPANJANG')) return 'PERPANJANG';
  if (upper.includes('REVISI')) return 'REVISI_BA';
  if (upper.includes('LAIN')) return 'LAINNYA';
  return '';
}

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
  const [progressText, setProgressText] = useState('');

  const normalizeText = (value: unknown): string =>
    String(value ?? '')
      .replace(/[\uFEFF\u200B-\u200D\u00A0]/g, ' ')
      .replace(/^'+/, '')
      .replace(/\s+/g, ' ')
      .trim();

  const normalizeKey = (value: unknown): string =>
    normalizeText(value)
      .toLowerCase()
      .replace(/[\s\-_./()]+/g, '');

  const parseNumericQty = (raw: string): number | null => {
    const cleaned = normalizeText(raw).replace(/\s*(unit|bus|bh|pcs)\s*$/i, '').trim();
    if (!cleaned) return null;
    let normalized = cleaned;
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(normalized)) {
      normalized = normalized.replace(/\./g, '').replace(',', '.');
    } else if (/^\d+(,\d+)$/.test(normalized)) {
      normalized = normalized.replace(',', '.');
    } else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(normalized)) {
      normalized = normalized.replace(/,/g, '');
    }
    const num = Number(normalized);
    if (!Number.isFinite(num)) return NaN;
    return num;
  };

  const handleDownloadTemplate = () => {
    const headers = TEMPLATE_HEADERS[target];
    const activeRutes = master.Rute.filter((r) => r.aktif);
    const activeJenis = master.JenisBus.filter((j) => j.aktif);
    const activeTipes = master.TipeBus.filter((t) => t.aktif);
    const activeOps = master.Operator.filter((o) => o.aktif);
    const activeMedia = master.Media.filter((m) => m.aktif);

    const sampleRows: Record<MasterEntityName, string[][]> = {
      Armada: [
        [
          'MYS 210103',
          activeTipes[0]?.nama || 'Maxi',
          activeJenis[0]?.label || 'MYS MAXI 100',
          activeOps[1]?.nama || activeOps[0]?.nama || 'Mayasari Bakti',
        ],
        [
          'TJ-230303',
          activeTipes[1]?.nama || activeTipes[0]?.nama || 'Artic',
          activeJenis[1]?.label || activeJenis[0]?.label || 'SWAKELOLA SCANIA ARTIC',
          activeOps[0]?.nama || 'Swakelola',
        ],
      ],
      JenisBus: [
        ['MYS MAXI BARU', activeTipes[0]?.nama || 'Maxi', activeOps[1]?.nama || activeOps[0]?.nama || 'Mayasari Bakti'],
      ],
      Rute: [['6', 'Ragunan — Galunggung', 'BRT']],
      Renop:
        activeRutes.length > 0 && (activeJenis.length > 0 || activeTipes.length > 0)
          ? activeRutes.slice(0, 3).map((r, i) => {
              const sampleJenis = activeJenis.length > 0 ? activeJenis[i % activeJenis.length] : undefined;
              const sampleTipe = sampleJenis
                ? master.TipeBus.find((t) => t.id === sampleJenis.tipe_bus_id)
                : activeTipes[i % activeTipes.length];
              return [
                r.kode_rute,
                sampleJenis?.label || '',
                sampleTipe?.nama || '',
                String(i === 0 ? 3 : 2),
              ];
            })
          : [['1', '', 'Maxi', '3']],
      Operator: [['Swakelola'], ['Mayasari Bakti']],
      TipeBus: [['Maxi'], ['Artic']],
      Media: [
        ['Full Body Eksterior', 'FULL_BODY', 'YA'],
        ['Handgrip Interior', 'INTERIOR', 'TIDAK'],
      ],
      MatriksMedia:
        activeTipes.length > 0 && activeMedia.length > 0
          ? [
              [activeTipes[0].nama, '', activeMedia[0].nama, 'YA'],
              ...(activeJenis[0] && activeJenis[0].tipe_bus_id === activeTipes[0].id
                ? [[activeTipes[0].nama, activeJenis[0].label, activeMedia[0].nama, 'YA']]
                : []),
            ]
          : [['Maxi', '', 'Full Body', 'YA']],
      Agency: [
        ['PT Mitra Media Nusantara', 'Budi Santoso', '0812-3456-7890', 'Jl. Sudirman No. 10, Jakarta'],
      ],
      Sales: [
        ['Rina Wijaya', 'TJ-SLS-001', '0812-1111-2222'],
      ],
      DepoPool: [['Depo Cawang'], ['Pool Pesing']],
      AlasanPerubahan: [
        ['Bus masuk perawatan berkala', 'JADWAL'],
        ['Permintaan perpanjangan agency', 'PERPANJANG'],
      ],
      JenisKerusakan: [['Stiker terkelupas'], ['Kaca retak']],
      ChecklistNote: [
        ['Permukaan bodi bus bersih sebelum pemasangan', '1'],
        ['Seluruh sisi terpasang rapi tanpa gelembung', '2'],
      ],
    };

    const ws = XLSX.utils.aoa_to_sheet([headers, ...sampleRows[target]]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, target.slice(0, 31));

    const tipeMap = new Map(master.TipeBus.map((t) => [t.id, t.nama]));
    const opMap = new Map(master.Operator.map((o) => [o.id, o.nama]));

    if (target === 'Renop') {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.aoa_to_sheet([
          ['kode_rute', 'nama_rute', 'layanan'],
          ...activeRutes.map((r) => [r.kode_rute, r.nama_rute, r.layanan || '']),
        ]),
        'Referensi_Rute'
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.aoa_to_sheet([['tipe_bus'], ...activeTipes.map((t) => [t.nama])]),
        'Referensi_TipeBus'
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.aoa_to_sheet([
          ['jenis_bus', 'tipe_bus', 'operator'],
          ...activeJenis.map((j) => [j.label, tipeMap.get(j.tipe_bus_id) || '', opMap.get(j.operator_id) || '']),
        ]),
        'Referensi_JenisBus'
      );
    }

    if (target === 'JenisBus') {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.aoa_to_sheet([['tipe_bus'], ...activeTipes.map((t) => [t.nama])]),
        'Referensi_TipeBus'
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.aoa_to_sheet([['operator'], ...activeOps.map((o) => [o.nama])]),
        'Referensi_Operator'
      );
    }

    if (target === 'MatriksMedia') {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.aoa_to_sheet([['tipe_bus'], ...activeTipes.map((t) => [t.nama])]),
        'Referensi_TipeBus'
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.aoa_to_sheet([
          ['jenis_bus', 'tipe_bus', 'operator'],
          ...activeJenis.map((j) => [j.label, tipeMap.get(j.tipe_bus_id) || '', opMap.get(j.operator_id) || '']),
        ]),
        'Referensi_JenisBus'
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.aoa_to_sheet([['media', 'kategori'], ...activeMedia.map((m) => [m.nama, m.kategori])]),
        'Referensi_Media'
      );
    }

    if (target === 'AlasanPerubahan') {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.aoa_to_sheet([
          ['kategori_valid'],
          ...VALID_ALASAN_KATEGORI.map((k) => [k]),
        ]),
        'Referensi_Kategori'
      );
    }

    XLSX.writeFile(wb, `template_impor_${target.toLowerCase()}.xlsx`);
  };

  const getField = (row: Record<string, unknown>, candidates: string[]): string => {
    const keys = Object.keys(row);
    for (const c of candidates) {
      const match = keys.find((k) => normalizeKey(k) === c);
      if (match) return normalizeText(row[match]);
    }
    return '';
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const lowerName = file.name.toLowerCase();
      let wb: XLSX.WorkBook;

      if (lowerName.endsWith('.csv')) {
        const text = new TextDecoder('utf-8').decode(buffer).replace(/^\uFEFF/, '');
        const firstLine = text.split(/\r?\n/).find((l) => l.trim().length > 0) || '';
        const semiCount = (firstLine.match(/;/g) || []).length;
        const commaCount = (firstLine.match(/,/g) || []).length;
        wb = XLSX.read(text, {
          type: 'string',
          FS: semiCount > commaCount ? ';' : ',',
        });
      } else {
        wb = XLSX.read(buffer, { type: 'array' });
      }

      // Pilih sheet utama yang cocok dengan nama target (hindari sheet Referensi_*)
      let sheetName =
        wb.SheetNames.find((n) => n.toLowerCase() === target.toLowerCase().slice(0, 31)) ||
        wb.SheetNames.find((n) => !/^referensi/i.test(n)) ||
        wb.SheetNames[0];

      if (target === 'Renop' && wb.SheetNames.length > 1) {
        const matched = wb.SheetNames.find((n) => {
          if (/^referensi/i.test(n)) return false;
          const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[n], { defval: '' });
          if (rows.length === 0) return false;
          const normKeys = Object.keys(rows[0]).map(normalizeKey);
          return (
            normKeys.some((k) => ['koderute', 'rute', 'kode', 'koridor'].includes(k)) &&
            normKeys.some((k) => ['jumlah', 'jumlahunit', 'jml', 'kuota', 'qty', 'unit'].includes(k))
          );
        });
        if (matched) sheetName = matched;
      }

      const ws = wb.Sheets[sheetName];
      const allRawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
      const indexedRawRows = allRawRows
        .map((raw, idx) => ({ raw, rowNum: idx + 2 }))
        .filter(({ raw }) => Object.values(raw).some((val) => normalizeText(val) !== ''));

      const tipeMapLower = new Map(master.TipeBus.map((t) => [t.id, normalizeText(t.nama).toLowerCase()]));
      const opMapLower = new Map(master.Operator.map((o) => [o.id, normalizeText(o.nama).toLowerCase()]));

      const out: ParsedRow[] = indexedRawRows.map(({ raw, rowNum }) => {
        if (target === 'Armada') {
          const nomor_body = getField(raw, ['nomorbody', 'nobody', 'nobus', 'body']);
          let tipeNama = getField(raw, ['tipebus', 'tipe', 'type']);
          const jenisLabel = getField(raw, ['jenisbus', 'jenis', 'tipejenis', 'label']);
          let opNama = getField(raw, ['operator', 'namaoperator']);

          const existingByLabel = jenisLabel
            ? master.JenisBus.find((j) => j.aktif && normalizeText(j.label).toLowerCase() === jenisLabel.toLowerCase())
            : undefined;
          if (!tipeNama && !opNama && existingByLabel) {
            tipeNama = master.TipeBus.find((t) => t.id === existingByLabel.tipe_bus_id)?.nama || '';
            opNama = master.Operator.find((o) => o.id === existingByLabel.operator_id)?.nama || '';
          }

          let err = '';
          if (!nomor_body) err = 'No body kosong';
          else if (!jenisLabel) err = 'Jenis bus kosong';
          else if (!tipeNama) err = 'Tipe bus kosong';
          else if (!opNama) err = 'Operator kosong';

          return {
            rowNum,
            label: `${nomor_body || '-'} · ${tipeNama || '-'} · ${jenisLabel || '-'} · ${opNama || '-'}`,
            error: err,
            data: {
              nomor_body,
              nomor_body_norm: normalizeNomorBody(nomor_body),
              tipe_nama: tipeNama,
              jenis_label: jenisLabel,
              operator_nama: opNama,
            },
          };
        }

        if (target === 'JenisBus') {
          const label = getField(raw, ['label', 'jenisbus', 'namajenisbus', 'nama', 'varian', 'model']);
          const tipeNama = getField(raw, ['tipebus', 'namatipebus', 'namatipe', 'tipe', 'type']);
          const opNama = getField(raw, ['operator', 'namaoperator', 'operatornama']);
          const tbActive = master.TipeBus.find((t) => t.aktif && normalizeText(t.nama).toLowerCase() === tipeNama.toLowerCase());
          const tbInactive = !tbActive
            ? master.TipeBus.find((t) => !t.aktif && normalizeText(t.nama).toLowerCase() === tipeNama.toLowerCase())
            : undefined;
          const opActive = master.Operator.find((o) => o.aktif && normalizeText(o.nama).toLowerCase() === opNama.toLowerCase());
          const opInactive = !opActive
            ? master.Operator.find((o) => !o.aktif && normalizeText(o.nama).toLowerCase() === opNama.toLowerCase())
            : undefined;
          let err = '';
          if (!label) err = 'Label kosong';
          else if (!tipeNama) err = 'Kolom tipe_bus kosong';
          else if (!tbActive) {
            err = tbInactive
              ? `Tipe bus "${tipeNama}" nonaktif — aktifkan di tab Tipe Bus`
              : `Tipe bus "${tipeNama}" tidak ditemukan di Master Tipe Bus`;
          } else if (!opNama) err = 'Kolom operator kosong';
          else if (!opActive) {
            err = opInactive
              ? `Operator "${opNama}" nonaktif — aktifkan di tab Operator`
              : `Operator "${opNama}" tidak ditemukan di Master Operator`;
          }
          return {
            rowNum,
            label: `${label || '-'} (${tipeNama || '-'} / ${opNama || '-'})`,
            error: err,
            data: { label, tipe_bus_id: tbActive?.id || '', operator_id: opActive?.id || '' },
          };
        }

        if (target === 'Rute') {
          const kode_rute = getField(raw, ['koderute', 'kode', 'rute', 'koridor']).toUpperCase();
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

        if (target === 'Operator' || target === 'TipeBus' || target === 'DepoPool' || target === 'JenisKerusakan') {
          const nama = getField(raw, [
            'nama',
            'name',
            'label',
            'operator',
            'namaoperator',
            'operatornama',
            'tipebus',
            'namatipebus',
            'namatipe',
            'tipe',
            'depopool',
            'namadepopool',
            'depo',
            'pool',
            'namadepo',
            'jeniskerusakan',
            'kerusakan',
            'namakerusakan',
          ]);
          return {
            rowNum,
            label: nama || '-',
            error: !nama ? `Nama ${TARGET_DISPLAY_LABEL[target]} kosong` : '',
            data: { nama },
          };
        }

        if (target === 'Media') {
          const nama = getField(raw, ['nama', 'namamedia', 'media']);
          const kategoriRaw = getField(raw, ['kategori', 'kategorimedia', 'jenis']);
          const kategori = normalizeKategoriMedia(kategoriRaw);
          const eksRaw = getField(raw, ['eksklusif', 'exclusive', 'ekslusif']);
          const eksParsed = eksRaw ? parseBoolYesNo(eksRaw) : false;
          let err = '';
          if (!nama) err = 'Nama media kosong';
          else if (!kategori) err = 'Kategori media kosong (contoh: FULL_BODY, INTERIOR, AUDIO_VIDEO)';
          else if (eksRaw && eksParsed === null) err = `Nilai eksklusif "${eksRaw}" harus YA atau TIDAK`;
          return {
            rowNum,
            label: `${nama || '-'} · ${kategori || '-'}${eksParsed ? ' · Eksklusif' : ''}`,
            error: err,
            data: { nama, kategori, eksklusif: Boolean(eksParsed) },
          };
        }

        if (target === 'MatriksMedia') {
          const tipeNama = getField(raw, ['tipebus', 'tipe', 'type']);
          const jenisLabel = getField(raw, ['jenisbus', 'namajenisbus', 'label', 'jenis']);
          const mediaNama = getField(raw, ['media', 'namamedia', 'jenismedia']);
          const tersediaRaw = getField(raw, ['tersedia', 'status', 'aktif', 'value']);
          const tersediaParsed = parseBoolYesNo(tersediaRaw);

          const tb = master.TipeBus.find((t) => t.aktif && normalizeText(t.nama).toLowerCase() === tipeNama.toLowerCase());
          const jb = jenisLabel
            ? master.JenisBus.find(
                (j) =>
                  j.aktif &&
                  normalizeText(j.label).toLowerCase() === jenisLabel.toLowerCase() &&
                  (!tb || j.tipe_bus_id === tb.id)
              )
            : undefined;
          const md = master.Media.find((m) => m.aktif && normalizeText(m.nama).toLowerCase() === mediaNama.toLowerCase());

          let err = '';
          if (!tb) err = `Tipe bus "${tipeNama}" tidak ditemukan`;
          else if (jenisLabel && !jb) err = `Jenis bus "${jenisLabel}" tidak ditemukan pada tipe ${tb.nama}`;
          else if (!md) err = `Media "${mediaNama}" tidak ditemukan`;
          else if (tersediaParsed === null) err = 'Kolom tersedia wajib diisi YA atau TIDAK';

          return {
            rowNum,
            label: `${tb?.nama || tipeNama || '-'}${jenisLabel ? ` · ${jb?.label || jenisLabel}` : ' (Default Tipe)'} · ${md?.nama || mediaNama || '-'} = ${tersediaParsed ? 'YA' : 'TIDAK'}`,
            error: err,
            data: {
              tipe_bus_id: tb?.id || '',
              jenis_bus_id: jb?.id || '',
              media_id: md?.id || '',
              tersedia: Boolean(tersediaParsed),
            },
          };
        }

        if (target === 'AlasanPerubahan') {
          const nama = getField(raw, ['nama', 'alasan', 'namaalasan', 'keterangan']);
          const katRaw = getField(raw, ['kategori', 'jenis', 'tipe']);
          const kategori = normalizeAlasanKategori(katRaw);
          let err = '';
          if (!nama) err = 'Nama alasan kosong';
          else if (!kategori) err = `Kategori "${katRaw}" tidak valid (${VALID_ALASAN_KATEGORI.join('/')})`;
          return {
            rowNum,
            label: `${nama || '-'} · ${kategori || katRaw || '-'}`,
            error: err,
            data: { nama, kategori: kategori || 'LAINNYA' },
          };
        }

        if (target === 'ChecklistNote') {
          const teks = getField(raw, ['teks', 'catatan', 'note', 'checklist', 'isi', 'nama']);
          const urutanStr = getField(raw, ['urutan', 'no', 'nomor', 'order']);
          const urutanParsed = urutanStr ? parseNumericQty(urutanStr) : rowNum - 1;
          let err = '';
          if (!teks) err = 'Teks checklist kosong';
          else if (urutanParsed !== null && (isNaN(urutanParsed) || urutanParsed < 0)) {
            err = `Urutan "${urutanStr}" harus angka >= 0`;
          }
          return {
            rowNum,
            label: `#${urutanParsed ?? rowNum - 1} · ${teks || '-'}`,
            error: err,
            data: { teks, urutan: urutanParsed !== null && !isNaN(urutanParsed) ? Math.round(urutanParsed) : rowNum - 1 },
          };
        }

        if (target === 'Agency') {
          const nama = getField(raw, ['nama', 'namaagency', 'agency', 'mitra', 'namamitra']);
          const pic = getField(raw, ['pic', 'picmitra', 'kontak']);
          const telepon = getField(raw, ['telepon', 'notelp', 'telp', 'hp', 'nohp', 'phone']);
          const alamat = getField(raw, ['alamat', 'address']);
          return {
            rowNum,
            label: `${nama || '-'}${pic ? ` · PIC ${pic}` : ''}${telepon ? ` · ${telepon}` : ''}`,
            error: !nama ? 'Nama agency/mitra kosong' : '',
            data: { nama, pic, telepon, alamat },
          };
        }

        if (target === 'Sales') {
          const nama = getField(raw, ['nama', 'namasales', 'sales']);
          const nik = getField(raw, ['nik', 'kodesales', 'idkaryawan']);
          const telepon = getField(raw, ['telepon', 'notelp', 'telp', 'hp', 'nohp', 'phone']);
          return {
            rowNum,
            label: `${nama || '-'}${nik ? ` · NIK ${nik}` : ''}${telepon ? ` · ${telepon}` : ''}`,
            error: !nama ? 'Nama sales kosong' : '',
            data: { nama, nik, telepon },
          };
        }

        // Renop
        const rawKodeRute = getField(raw, ['koderute', 'rutekode', 'rute', 'kode', 'koridor', 'norute', 'trayek']);
        const kodeRuteClean = rawKodeRute.split(/\s*[—–]\s*/)[0].trim();
        const kodeRute = kodeRuteClean.toUpperCase();
        const jenisLabel = getField(raw, ['jenisbus', 'namajenisbus', 'jenisarmada', 'labeljenisbus', 'label', 'jenis', 'tipejenis']);
        const tipeNama = getField(raw, ['tipebus', 'tipe', 'type']);
        const opNama = getField(raw, ['operator', 'namaoperator']);
        const jumlahStr = getField(raw, ['jumlah', 'jumlahunit', 'jumlahbus', 'jml', 'kuota', 'qty', 'qtyunit', 'unit', 'total', 'renop']);
        const jumlah = parseNumericQty(jumlahStr);

        const normRuteCode = normalizeText(kodeRute).toUpperCase();
        const normJenisLabel = normalizeText(jenisLabel).toLowerCase();
        const normTipe = normalizeText(tipeNama).toLowerCase();
        const normOp = normalizeText(opNama).toLowerCase();

        const rtActive = master.Rute.find(
          (r) => r.aktif && normalizeText(r.kode_rute).toUpperCase() === normRuteCode
        );
        const rtInactive = !rtActive
          ? master.Rute.find((r) => !r.aktif && normalizeText(r.kode_rute).toUpperCase() === normRuteCode)
          : undefined;
        const rtByName =
          !rtActive && !rtInactive && normRuteCode
            ? master.Rute.find((r) => r.aktif && normalizeText(r.nama_rute).toUpperCase() === normalizeText(rawKodeRute).toUpperCase())
            : undefined;
        const rt = rtActive || rtByName;

        const matchTipe = (t: (typeof master.TipeBus)[number], targetLower: string) =>
          normalizeText(t.nama).toLowerCase() === targetLower;

        const matchJenis = (j: (typeof master.JenisBus)[number], targetTipeId?: string) => {
          if (!normJenisLabel) return false;
          if (normalizeText(j.label).toLowerCase() !== normJenisLabel) return false;
          if (targetTipeId && j.tipe_bus_id !== targetTipeId) return false;
          if (normTipe && !targetTipeId && tipeMapLower.get(j.tipe_bus_id) !== normTipe) return false;
          if (normOp && opMapLower.get(j.operator_id) !== normOp) return false;
          return true;
        };

        let resolvedTipe: (typeof master.TipeBus)[number] | undefined;
        let resolvedJenis: (typeof master.JenisBus)[number] | undefined;
        let mappedFromTipe = false;
        let mappedPair: string | undefined;
        let refErr = '';

        if (normTipe) {
          const tbActive = master.TipeBus.find((t) => t.aktif && matchTipe(t, normTipe));
          const tbInactive = !tbActive ? master.TipeBus.find((t) => !t.aktif && matchTipe(t, normTipe)) : undefined;
          if (!tbActive) {
            refErr = tbInactive
              ? `Tipe bus "${tipeNama}" nonaktif — aktifkan di tab Tipe Bus terlebih dahulu`
              : `Tipe bus "${tipeNama}" tidak ditemukan di Master Tipe Bus`;
          } else {
            resolvedTipe = tbActive;
            if (normJenisLabel) {
              const jbActive = master.JenisBus.find((j) => j.aktif && matchJenis(j, tbActive.id));
              const jbInactive = !jbActive
                ? master.JenisBus.find((j) => !j.aktif && matchJenis(j, tbActive.id))
                : undefined;
              if (jbActive) {
                resolvedJenis = jbActive;
              } else if (jbInactive) {
                refErr = `Jenis bus "${jenisLabel}" nonaktif pada tipe ${tbActive.nama} — aktifkan di tab Jenis Bus (Ref)`;
              } else {
                // Jika file lama mengisi nilai yang sama di kolom tipe_bus dan jenis_bus (mis. keduanya "Maxi")
                if (normJenisLabel === normTipe) {
                  resolvedJenis = undefined;
                } else {
                  refErr = `Jenis bus "${jenisLabel}" tidak ditemukan pada tipe ${tbActive.nama}${opNama ? ` (operator ${opNama})` : ''}`;
                }
              }
            }
          }
        } else if (normJenisLabel) {
          // Kompatibilitas file lama tanpa kolom tipe_bus:
          // Prioritas 1: cocokkan ke label Jenis Bus -> otomatis isi tipe_bus_id dari relasinya
          const jbActive = master.JenisBus.find((j) => j.aktif && matchJenis(j));
          const jbInactive = !jbActive ? master.JenisBus.find((j) => !j.aktif && matchJenis(j)) : undefined;
          if (jbActive) {
            resolvedJenis = jbActive;
            resolvedTipe = master.TipeBus.find((t) => t.id === jbActive.tipe_bus_id);
          } else if (jbInactive) {
            refErr = `Jenis bus "${jenisLabel}" nonaktif — aktifkan di tab Jenis Bus (Ref) terlebih dahulu`;
          } else {
            // Prioritas 2: cocokkan langsung ke nama Tipe Bus (mis. "Single Listrik", "Single", "Maxi", "Articulated")
            const tbActive = master.TipeBus.find((t) => t.aktif && matchTipe(t, normJenisLabel));
            const tbInactive = !tbActive
              ? master.TipeBus.find((t) => !t.aktif && matchTipe(t, normJenisLabel))
              : undefined;
            if (tbActive) {
              resolvedTipe = tbActive;
              resolvedJenis = undefined;
              mappedFromTipe = true;
              mappedPair = `${tbActive.nama} (Default Tipe)`;
            } else if (tbInactive) {
              refErr = `Tipe bus "${tbInactive.nama}" nonaktif — aktifkan di tab Tipe Bus terlebih dahulu`;
            } else {
              refErr = `Tipe / Jenis bus "${jenisLabel}"${opNama ? ` (${opNama})` : ''} tidak ditemukan di Master Tipe Bus maupun Jenis Bus`;
            }
          }
        }

        let err = '';
        if (!kodeRute) err = 'Kolom kode_rute kosong atau tidak terbaca';
        else if (!rt) {
          err = rtInactive
            ? `Kode rute "${kodeRute}" nonaktif — aktifkan di tab Rute terlebih dahulu`
            : `Kode rute "${kodeRute}" tidak ditemukan di Master Rute`;
        } else if (!jenisLabel && !tipeNama) err = 'Kolom jenis_bus / tipe_bus kosong atau tidak terbaca';
        else if (refErr) err = refErr;
        else if (!resolvedTipe) err = `Tipe bus untuk "${jenisLabel || tipeNama}" tidak ditemukan`;
        else if (jumlah === null) err = 'Kolom jumlah kosong';
        else if (isNaN(jumlah) || jumlah < 0) err = `Jumlah "${jumlahStr}" harus angka >= 0`;

        const busDisplay = resolvedTipe
          ? resolvedJenis
            ? `${resolvedJenis.label} · ${resolvedTipe.nama}`
            : `Default Tipe · ${resolvedTipe.nama}`
          : jenisLabel || tipeNama || '-';

        return {
          rowNum,
          label: `Rute ${rt?.kode_rute || kodeRute || '-'} · ${busDisplay} : ${jumlahStr || '-'} unit`,
          error: err,
          mappedFromTipe,
          mappedPair,
          data: {
            rute_id: rt?.id || '',
            tipe_bus_id: resolvedTipe?.id || '',
            jenis_bus_id: resolvedJenis?.id || '',
            jumlah: jumlah !== null && !isNaN(jumlah) ? Math.round(jumlah) : 0,
          },
        };
      });

      if (out.length === 0) {
        onNotify('error', 'File tidak berisi baris data. Pastikan baris pertama berisi header sesuai template.');
      }
      setParsed(out);
    } catch {
      onNotify('error', 'Gagal membaca file Excel/CSV. Pastikan format file valid.');
    } finally {
      e.target.value = '';
    }
  };

  const validRows = parsed.filter((p) => !p.error);
  const errorRows = parsed.filter((p) => p.error);

  const renopTipeMappings = useMemo(() => {
    if (target !== 'Renop' || parsed.length === 0) return { count: 0, pairs: [] as string[] };
    const mapped = parsed.filter((p) => !p.error && p.mappedFromTipe);
    const pairs = Array.from(new Set(mapped.map((p) => p.mappedPair).filter((x): x is string => Boolean(x))));
    return { count: mapped.length, pairs };
  }, [target, parsed]);

  const armadaNewRefs = useMemo(() => {
    if (target !== 'Armada' || validRows.length === 0) return [];
    const tipeSet = new Set(master.TipeBus.map((t) => t.nama.trim().toLowerCase()));
    const opSet = new Set(master.Operator.map((o) => o.nama.trim().toLowerCase()));
    const jenisKeySet = new Set(
      master.JenisBus.map((j) => {
        const t = (master.TipeBus.find((x) => x.id === j.tipe_bus_id)?.nama || '').trim().toLowerCase();
        const o = (master.Operator.find((x) => x.id === j.operator_id)?.nama || '').trim().toLowerCase();
        return `${j.label.trim().toLowerCase()}|${t}|${o}`;
      })
    );
    const items = new Set<string>();
    for (const v of validRows) {
      const tipeNama = String(v.data.tipe_nama || '').trim();
      const jenisLabel = String(v.data.jenis_label || '').trim();
      const opNama = String(v.data.operator_nama || '').trim();
      if (tipeNama && !tipeSet.has(tipeNama.toLowerCase())) {
        items.add(`Tipe Bus: ${tipeNama}`);
      }
      if (opNama && !opSet.has(opNama.toLowerCase())) {
        items.add(`Operator: ${opNama}`);
      }
      const key = `${jenisLabel.toLowerCase()}|${tipeNama.toLowerCase()}|${opNama.toLowerCase()}`;
      if (jenisLabel && !jenisKeySet.has(key)) {
        items.add(`Jenis Bus: ${jenisLabel} (${tipeNama} · ${opNama})`);
      }
    }
    return Array.from(items);
  }, [target, validRows, master.TipeBus, master.Operator, master.JenisBus]);

  const renopSummary = useMemo(() => {
    if (target !== 'Renop' || parsed.length === 0) return null;
    const jenisToTipe = new Map(master.JenisBus.map((j) => [j.id, j.tipe_bus_id]));
    const oldMap = new Map<string, number>();
    for (const r of master.Renop.filter((x) => x.aktif)) {
      const ruteId = String(r.rute_id ?? '').trim();
      const jenisId = String(r.jenis_bus_id ?? '').trim();
      const tipeId = String(r.tipe_bus_id ?? '').trim() || (jenisId ? jenisToTipe.get(jenisId) || '' : '');
      const k = `${ruteId}|${tipeId}|${jenisId}`;
      oldMap.set(k, (oldMap.get(k) || 0) + Number(r.jumlah || 0));
    }
    const newMap = new Map<string, number>();
    for (const v of validRows) {
      const ruteId = String(v.data.rute_id ?? '').trim();
      const jenisId = String(v.data.jenis_bus_id ?? '').trim();
      const tipeId = String(v.data.tipe_bus_id ?? '').trim() || (jenisId ? jenisToTipe.get(jenisId) || '' : '');
      const k = `${ruteId}|${tipeId}|${jenisId}`;
      newMap.set(k, (newMap.get(k) || 0) + Number(v.data.jumlah || 0));
    }

    const tipeNameMap = new Map(master.TipeBus.map((t) => [t.id, t.nama]));
    const keys = Array.from(new Set([...oldMap.keys(), ...newMap.keys()]));
    const diffs = keys
      .map((k) => {
        const [ruteId, tipeBusId, jenisId] = k.split('|');
        const lama = oldMap.get(k) || 0;
        const baru = newMap.get(k) || 0;
        const rute = master.Rute.find((r) => r.id === ruteId);
        const jenis = jenisId ? master.JenisBus.find((j) => j.id === jenisId) : undefined;
        const tipeNama = tipeBusId ? tipeNameMap.get(tipeBusId) || '-' : jenis ? tipeNameMap.get(jenis.tipe_bus_id) || '-' : '-';
        const jenisLabel = jenisId ? jenis?.label || '?' : 'Default Tipe';
        return { ruteId, tipeBusId, jenisId, ruteKode: String(rute?.kode_rute ?? '?'), tipeNama, jenisLabel, lama, baru, selisih: baru - lama };
      })
      .sort((a, b) => {
        const cmpRute = a.ruteKode.localeCompare(b.ruteKode, 'id', { numeric: true });
        if (cmpRute !== 0) return cmpRute;
        const cmpTipe = a.tipeNama.localeCompare(b.tipeNama, 'id', { numeric: true });
        if (cmpTipe !== 0) return cmpTipe;
        return a.jenisLabel.localeCompare(b.jenisLabel, 'id', { numeric: true });
      });

    const tipeWarnings: string[] = [];
    const newByRuteTipe = new Map<string, number>();
    for (const d of diffs) {
      if (!d.tipeBusId) continue;
      const rtKey = `${d.ruteId}|${d.tipeBusId}`;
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

  // Fallback per-baris via saveMaster jika backend Code.gs live belum di-redeploy untuk entitas baru
  const saveEntityRowsFallback = async (
    entity: MasterEntityName,
    rows: Array<Record<string, unknown>>
  ): Promise<{
    ok: boolean;
    rows: unknown[];
    added: number;
    updated: number;
    failed: number;
    firstError?: string;
  }> => {
    const current = [...(master[entity] as unknown as Array<Record<string, unknown>>)];
    let added = 0;
    let updated = 0;
    let failed = 0;
    let firstError = '';

    const keyOf = (src: Record<string, unknown>) => {
      if (entity === 'ChecklistNote') return normalizeText(src.teks).toLowerCase();
      if (entity === 'AlasanPerubahan') {
        return `${normalizeText(src.nama).toLowerCase()}|${normalizeText(src.kategori).toUpperCase()}`;
      }
      return normalizeText(src.nama).toLowerCase();
    };

    // Deduplikasi baris ganda di dalam file yang sama agar lebih cepat dan tidak bentrok
    const dedupMap = new Map<string, Record<string, unknown>>();
    for (const src of rows) {
      const k = keyOf(src);
      if (!k) continue;
      dedupMap.set(k, src);
    }
    const uniqueRows = Array.from(dedupMap.values());

    const findExisting = (src: Record<string, unknown>) => {
      const k = keyOf(src);
      return current.find((x) => keyOf(x) === k);
    };

    for (let i = 0; i < uniqueRows.length; i++) {
      const src = uniqueRows[i];
      setProgressText(`Menyimpan ${i + 1}/${uniqueRows.length} (mode kompatibilitas)...`);
      const match = findExisting(src);
      const itemPayload = match ? { ...match, ...src, id: match.id } : src;
      const res = await apiCall<Record<string, unknown>>('saveMaster', {
        entity,
        item: itemPayload,
        alasan: 'Impor Excel/CSV',
      });
      if (!res.ok || !res.data) {
        failed++;
        if (!firstError) {
          firstError = res.error || `Gagal menyimpan "${keyOf(src) || `baris ${i + 1}`}".`;
        }
        continue;
      }
      if (match) {
        const idx = current.findIndex((x) => x.id === match.id);
        if (idx >= 0) current[idx] = res.data;
        if (match.aktif === false) {
          const act = await apiCall<Record<string, unknown>>('setMasterActive', {
            entity,
            id: String(match.id),
            aktif: true,
            alasan: 'Diaktifkan kembali saat impor Excel/CSV',
          });
          if (act.ok && act.data && idx >= 0) current[idx] = act.data;
        }
        updated++;
      } else {
        current.push(res.data);
        added++;
      }
    }
    return { ok: added + updated > 0 || failed === 0, rows: current, added, updated, failed, firstError };
  };

  const handleImport = async () => {
    if (validRows.length === 0) return;
    setSubmitting(true);
    setProgressText('');

    let rowsToImport = validRows.map((v) => v.data);

    // MatriksMedia menggunakan endpoint batch yang sudah tersedia (tanpa perlu redeploy Code.gs)
    if (target === 'MatriksMedia') {
      setProgressText('Menyimpan matriks media...');
      const res = await apiCall<MatriksMedia[]>('saveMatriksMediaBatch', {
        entries: rowsToImport.map((r) => ({
          tipe_bus_id: String(r.tipe_bus_id || ''),
          jenis_bus_id: String(r.jenis_bus_id || ''),
          media_id: String(r.media_id || ''),
          tersedia: Boolean(r.tersedia),
        })),
      });
      setSubmitting(false);
      setProgressText('');
      if (!res.ok || !res.data) {
        onNotify('error', res.error || 'Gagal mengimpor Matriks Media.');
        return;
      }
      onImported('MatriksMedia', res.data);
      onNotify('success', `Impor Matriks Media selesai: ${rowsToImport.length} aturan diterapkan.`);
      onClose();
      return;
    }

    if (target === 'Armada') {
      setProgressText('Menyiapkan referensi...');
      const nextTipes = [...master.TipeBus];
      const nextOps = [...master.Operator];
      const nextJenis = [...master.JenisBus];
      let tipeChanged = false;
      let opChanged = false;
      let jenisChanged = false;

      const syncArmadaRefs = () => {
        if (tipeChanged) onImported('TipeBus', nextTipes);
        if (opChanged) onImported('Operator', nextOps);
        if (jenisChanged) onImported('JenisBus', nextJenis);
      };

      const resolvedRows: Array<Record<string, unknown>> = [];
      for (const v of validRows) {
        const tipeNama = normalizeText(v.data.tipe_nama);
        const jenisLabel = normalizeText(v.data.jenis_label);
        const opNama = normalizeText(v.data.operator_nama);

        let tb = nextTipes.find((t) => normalizeText(t.nama).toLowerCase() === tipeNama.toLowerCase());
        if (!tb) {
          const tRes = await apiCall<typeof tb>('saveMaster', {
            entity: 'TipeBus',
            item: { nama: tipeNama },
            alasan: 'Dibuat otomatis saat impor Armada',
          });
          if (!tRes.ok || !tRes.data) {
            syncArmadaRefs();
            setSubmitting(false);
            setProgressText('');
            onNotify('error', tRes.error || `Gagal menambah Tipe Bus "${tipeNama}".`);
            return;
          }
          tb = tRes.data;
          nextTipes.push(tb);
          tipeChanged = true;
        } else if (!tb.aktif) {
          const actRes = await apiCall<typeof tb>('setMasterActive', {
            entity: 'TipeBus',
            id: tb.id,
            aktif: true,
            alasan: 'Diaktifkan kembali saat impor Armada',
          });
          if (actRes.ok && actRes.data) {
            const idx = nextTipes.findIndex((x) => x.id === tb!.id);
            if (idx >= 0) nextTipes[idx] = actRes.data;
            tb = actRes.data;
            tipeChanged = true;
          }
        }

        let op = nextOps.find((o) => normalizeText(o.nama).toLowerCase() === opNama.toLowerCase());
        if (!op) {
          const oRes = await apiCall<typeof op>('saveMaster', {
            entity: 'Operator',
            item: { nama: opNama },
            alasan: 'Dibuat otomatis saat impor Armada',
          });
          if (!oRes.ok || !oRes.data) {
            syncArmadaRefs();
            setSubmitting(false);
            setProgressText('');
            onNotify('error', oRes.error || `Gagal menambah Operator "${opNama}".`);
            return;
          }
          op = oRes.data;
          nextOps.push(op);
          opChanged = true;
        } else if (!op.aktif) {
          const actRes = await apiCall<typeof op>('setMasterActive', {
            entity: 'Operator',
            id: op.id,
            aktif: true,
            alasan: 'Diaktifkan kembali saat impor Armada',
          });
          if (actRes.ok && actRes.data) {
            const idx = nextOps.findIndex((x) => x.id === op!.id);
            if (idx >= 0) nextOps[idx] = actRes.data;
            op = actRes.data;
            opChanged = true;
          }
        }

        let jb = nextJenis.find(
          (j) =>
            normalizeText(j.label).toLowerCase() === jenisLabel.toLowerCase() &&
            j.tipe_bus_id === tb!.id &&
            j.operator_id === op!.id
        );
        if (!jb) {
          const jRes = await apiCall<typeof jb>('saveMaster', {
            entity: 'JenisBus',
            item: { label: jenisLabel, tipe_bus_id: tb.id, operator_id: op.id },
            alasan: 'Dibuat otomatis saat impor Armada',
          });
          if (!jRes.ok || !jRes.data) {
            syncArmadaRefs();
            setSubmitting(false);
            setProgressText('');
            onNotify('error', jRes.error || `Gagal menambah Jenis Bus "${jenisLabel}".`);
            return;
          }
          jb = jRes.data;
          nextJenis.push(jb);
          jenisChanged = true;
        } else if (!jb.aktif) {
          const actRes = await apiCall<typeof jb>('setMasterActive', {
            entity: 'JenisBus',
            id: jb.id,
            aktif: true,
            alasan: 'Diaktifkan kembali saat impor Armada',
          });
          if (actRes.ok && actRes.data) {
            const idx = nextJenis.findIndex((x) => x.id === jb!.id);
            if (idx >= 0) nextJenis[idx] = actRes.data;
            jb = actRes.data;
            jenisChanged = true;
          }
        }

        resolvedRows.push({
          nomor_body: v.data.nomor_body,
          nomor_body_norm: v.data.nomor_body_norm,
          jenis_bus_id: jb.id,
        });
      }

      syncArmadaRefs();
      rowsToImport = resolvedRows;
      setProgressText('Mengimpor armada...');
    }

    if (target === 'Renop') {
      const merged = new Map<string, { rute_id: string; tipe_bus_id: string; jenis_bus_id: string; jumlah: number }>();
      for (const r of rowsToImport) {
        const rute_id = String(r.rute_id ?? '').trim();
        const tipe_bus_id = String(r.tipe_bus_id ?? '').trim();
        const jenis_bus_id = String(r.jenis_bus_id ?? '').trim();
        const key = `${rute_id}|${tipe_bus_id}|${jenis_bus_id}`;
        const prev = merged.get(key);
        if (prev) prev.jumlah += Number(r.jumlah || 0);
        else merged.set(key, { rute_id, tipe_bus_id, jenis_bus_id, jumlah: Number(r.jumlah || 0) });
      }
      rowsToImport = Array.from(merged.values());
    }

    const res = await apiCall<{ rows: unknown[]; added?: number; updated?: number; saved?: number; skipped?: number }>(
      'importMaster',
      {
        entity: target,
        rows: rowsToImport,
        replaceAll: target === 'Renop',
      }
    );

    const errLower = (res.error || '').toLowerCase();
    const isUnsupportedByLiveBackend =
      !res.ok &&
      !LEGACY_BATCH_SUPPORTED.has(target) &&
      (errLower.includes('impor hanya didukung') ||
        errLower.includes('tidak didukung untuk impor') ||
        errLower.includes('entitas tidak didukung'));

    // Fallback otomatis ke saveMaster jika backend Code.gs live belum di-redeploy untuk entitas baru
    if (isUnsupportedByLiveBackend) {
      const fb = await saveEntityRowsFallback(target, rowsToImport);
      setSubmitting(false);
      setProgressText('');
      if (fb.added > 0 || fb.updated > 0) {
        onImported(target, fb.rows);
      }
      if (!fb.ok) {
        onNotify('error', fb.firstError || 'Gagal mengimpor data.');
        return;
      }
      if (fb.failed > 0) {
        onNotify(
          'info',
          `Impor ${TARGET_DISPLAY_LABEL[target]} sebagian berhasil (tambah ${fb.added}, perbarui ${fb.updated}, gagal ${fb.failed}). ${fb.firstError || ''}`.trim()
        );
      } else {
        onNotify(
          'success',
          `Impor ${TARGET_DISPLAY_LABEL[target]} selesai (tambah ${fb.added}, perbarui ${fb.updated}).`
        );
      }
      onClose();
      return;
    }

    setSubmitting(false);
    setProgressText('');

    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal mengimpor data.');
      return;
    }

    onImported(target, res.data.rows);
    const skippedCount = Number(res.data.skipped || 0);
    if (target === 'Renop') {
      onNotify(
        skippedCount > 0 ? 'info' : 'success',
        `Renop diperbarui: ${res.data.saved ?? rowsToImport.length} baris disimpan${skippedCount > 0 ? `, ${skippedCount} dilewati` : ''}.`
      );
    } else {
      onNotify(
        skippedCount > 0 ? 'info' : 'success',
        `Impor ${TARGET_DISPLAY_LABEL[target]} selesai (tambah ${res.data.added ?? 0}, perbarui ${res.data.updated ?? 0}${skippedCount > 0 ? `, dilewati ${skippedCount}` : ''}).`
      );
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 modal-safe-pad backdrop-blur-xs">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Impor Excel / CSV — {TARGET_DISPLAY_LABEL[target]}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {target === 'Renop'
                ? 'Mengganti seluruh data Renop setelah Anda meninjau selisih dan peringatan. Kolom: kode_rute, jenis_bus, tipe_bus (otomatis dari jenis bus / wajib jika jenis bus kosong), jumlah.'
                : target === 'Armada'
                  ? 'Kolom: nomor_body, tipe_bus, jenis_bus, operator. Referensi yang belum ada akan dibuat otomatis.'
                  : target === 'MatriksMedia'
                    ? 'Kolom: tipe_bus, jenis_bus (kosong = default tipe), media, tersedia (YA/TIDAK).'
                    : `Kolom: ${TEMPLATE_HEADERS[target].join(', ')}. Baris lama diperbarui; baris baru ditambahkan.`}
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

          {target === 'Armada' && armadaNewRefs.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-1.5">
              <div className="text-xs font-semibold text-amber-900">
                Referensi baru yang akan dibuat otomatis ({armadaNewRefs.length}):
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {armadaNewRefs.slice(0, 40).map((label) => (
                  <span
                    key={label}
                    className="inline-flex rounded-md border border-amber-200 bg-white px-2 py-0.5 text-[11px] font-medium text-amber-900"
                  >
                    {label}
                  </span>
                ))}
                {armadaNewRefs.length > 40 && (
                  <span className="text-[11px] text-amber-800 self-center">
                    +{armadaNewRefs.length - 40} lainnya
                  </span>
                )}
              </div>
            </div>
          )}

          {target === 'Renop' && renopTipeMappings.count > 0 && (
            <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 space-y-2">
              <div className="text-xs font-semibold text-sky-900">
                {renopTipeMappings.count} baris dikenali sebagai nama Tipe Bus dan disimpan langsung sebagai kuota Default Tipe:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {renopTipeMappings.pairs.map((pair) => (
                  <span
                    key={pair}
                    className="inline-flex rounded-md border border-sky-200 bg-white px-2 py-0.5 text-[11px] font-medium text-sky-900"
                  >
                    {pair}
                  </span>
                ))}
              </div>
              <p className="text-[11px] text-sky-800">
                Baris dengan kombinasi rute, tipe bus, dan jenis bus yang sama akan dijumlahkan otomatis saat impor agar total kuota Renop akurat.
              </p>
            </div>
          )}

          {errorRows.length > 0 && validRows.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Perhatian: {errorRows.length} baris bermasalah akan dilewati</span>
              </div>
              <p className="text-xs text-amber-800">
                {target === 'Renop'
                  ? 'Impor Renop mengganti seluruh data Renop sebelumnya. Pastikan baris yang bermasalah sudah diperbaiki sebelum melanjutkan bila Anda tidak ingin baris tersebut hilang.'
                  : `Hanya ${validRows.length} baris valid yang akan disimpan ke Google Sheets. Periksa kolom validasi di bawah agar tidak ada data yang tertinggal.`}
              </p>
            </div>
          )}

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
                      <th className="py-2 px-3">Tipe Bus</th>
                      <th className="py-2 px-3 text-right">Lama</th>
                      <th className="py-2 px-3 text-right">Baru</th>
                      <th className="py-2 px-3 text-right">Selisih</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {renopSummary.diffs.map((d) => (
                      <tr key={`${d.ruteId}|${d.tipeBusId}|${d.jenisId}`}>
                        <td className="py-2 px-3 font-mono font-medium">{d.ruteKode}</td>
                        <td className="py-2 px-3 text-slate-700">{d.jenisLabel}</td>
                        <td className="py-2 px-3 text-slate-600">{d.tipeNama}</td>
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
              ? progressText || 'Mengimpor...'
              : target === 'Renop'
                ? `Ganti Renop (${validRows.length} baris)`
                : `Impor ${validRows.length} Baris Valid`}
          </button>
        </div>
      </div>
    </div>
  );
};
