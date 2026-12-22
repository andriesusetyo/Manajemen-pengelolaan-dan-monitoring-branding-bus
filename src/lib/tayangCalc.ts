import * as XLSX from 'xlsx';
import type { BootstrapData, TayangAnomali, TayangHarian, UnggahanJenis, UnitMedia } from '../types';
import { todayWIB } from './availability';
import { normalizeNomorBody } from './utils';

export const IMPORT_CHUNK_SIZE = 250;

export interface ParsedDispatchRow {
  kunci_unik: string;
  kode_do: string;
  kode_trip: string;
  jenis_do?: string;
  nama_trip?: string;
  tanggal: string;
  nomor_body_norm: string;
  nomor_body_asli?: string;
  kode_rute: string;
  jadwal_mulai: string;
  jadwal_selesai: string;
  is_operasional: boolean;
}

export interface ParsedRealisasiRow {
  tanggal: string;
  nomor_body_norm: string;
  nomor_body_asli?: string;
  kode_rute: string;
  kode_kontrak_renops: string;
  layanan: string;
}

export interface ParsedImportResult {
  jenis: UnggahanJenis;
  namaFile: string;
  delimiter?: string;
  hasJenisDo: boolean;
  totalBarisAsli: number;
  droppedColumns: string[];
  keptColumns: string[];
  dispatchRows: ParsedDispatchRow[];
  realisasiRows: ParsedRealisasiRow[];
  tanggalMin: string;
  tanggalMaks: string;
  jenisDoCounts: Record<string, number>;
  nonOperasionalCount: number;
  invalidRowCount: number;
}

/** Normalisasi kode rute agar konsisten untuk pencocokan 3 kunci (tanggal + kode rute + no body). */
export function normalizeKodeRute(value: string): string {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

/** Normalisasi kunci pencocokan utama aplikasi: tanggal | nomor_body_norm | kode_rute. */
export function buildMatchKey(tanggal: string, nomorBody: string, kodeRute: string): string {
  return `${String(tanggal || '').slice(0, 10)}|${normalizeNomorBody(nomorBody)}|${normalizeKodeRute(kodeRute)}`;
}

// Pola kolom data pribadi & jam aktual yang wajib dibuang di browser sebelum dikirim ke server.
// Catatan: "Nama Trip" sengaja DIPERTAHANKAN karena merupakan deskripsi trayek, bukan data pribadi.
const PII_PATTERNS = [
  /pramudi/i,
  /pengemudi/i,
  /driver/i,
  /sopir/i,
  /nama\s*(pramudi|pengemudi|driver|sopir|petugas|pdo|karyawan|pegawai|pic|koordinator)/i,
  /^nama$/i,
  /\bnip\b/i,
  /\bnik\b/i,
  /petugas\s*pdo/i,
  /telepon/i,
  /\bhp\b/i,
  /aktual/i,
  /actual/i,
  /realisasi\s*jam/i,
  /jam\s*aktual/i,
];

function isStrippedColumn(header: string): boolean {
  const h = String(header || '').trim();
  if (!h) return false;
  if (/^nama\s*trip$/i.test(h)) return false;
  return PII_PATTERNS.some((re) => re.test(h));
}

function normKey(header: string): string {
  return String(header || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function pickValue(row: Record<string, unknown>, candidates: string[]): unknown {
  const keys = Object.keys(row);
  for (const cand of candidates) {
    const target = normKey(cand);
    const hit = keys.find((k) => normKey(k) === target);
    if (hit && row[hit] !== undefined && row[hit] !== null && String(row[hit]).trim() !== '') {
      return row[hit];
    }
  }
  for (const cand of candidates) {
    const target = normKey(cand);
    const hit = keys.find((k) => normKey(k).includes(target));
    if (hit && row[hit] !== undefined && row[hit] !== null && String(row[hit]).trim() !== '') {
      return row[hit];
    }
  }
  return '';
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  januari: 1,
  january: 1,
  feb: 2,
  peb: 2,
  februari: 2,
  february: 2,
  mar: 3,
  maret: 3,
  march: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  june: 6,
  jul: 7,
  juli: 7,
  july: 7,
  agu: 8,
  agt: 8,
  ags: 8,
  aug: 8,
  agustus: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oct: 10,
  oktober: 10,
  october: 10,
  nov: 11,
  nop: 11,
  november: 11,
  des: 12,
  dec: 12,
  desember: 12,
  december: 12,
};

function formatYmd(year: number, month: number, day: number): string {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return '';
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Parsing tanggal multi-format termasuk ISO (2026-12-17), DMY (17/12/2026), dan bulan Indonesia (17 Des 2026). */
export function parseTayangDate(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const d = XLSX.SSF.parse_date_code(raw);
    if (d && d.y && d.m && d.d) {
      return formatYmd(d.y, d.m, d.d);
    }
  }
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    // Gunakan getter lokal agar tidak mundur 1 hari akibat konversi UTC di zona WIB
    return formatYmd(raw.getFullYear(), raw.getMonth() + 1, raw.getDate());
  }
  const s = String(raw).trim().replace(/,/g, ' ');
  if (!s) return '';

  // ISO: 2026-12-17 atau 2026/12/17
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    return formatYmd(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  }

  // DMY numerik: 17-12-2026 atau 17/12/2026
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy) {
    return formatYmd(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]));
  }

  // Format nama bulan Indonesia / Inggris: "17 Des 2026", "17-Des-2026", "5 Agustus 2026"
  const dMonY = s.match(/^(\d{1,2})[\s\-/]+([A-Za-z]+)[\s\-/]+(\d{2,4})/);
  if (dMonY) {
    const mKey = dMonY[2].toLowerCase();
    const month = MONTH_NAME_MAP[mKey];
    let yr = Number(dMonY[3]);
    if (yr < 100) yr += 2000;
    if (month) {
      return formatYmd(yr, month, Number(dMonY[1]));
    }
  }

  // Format "Des 17 2026"
  const monDY = s.match(/^([A-Za-z]+)[\s\-/]+(\d{1,2})[\s\-/]+(\d{2,4})/);
  if (monDY) {
    const mKey = monDY[1].toLowerCase();
    const month = MONTH_NAME_MAP[mKey];
    let yr = Number(monDY[3]);
    if (yr < 100) yr += 2000;
    if (month) {
      return formatYmd(yr, month, Number(monDY[2]));
    }
  }

  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    return formatYmd(parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate());
  }
  return '';
}

function parseExcelTime(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';
  if (typeof raw === 'number' && raw >= 0 && raw < 2) {
    const totalMin = Math.round((raw % 1) * 1440);
    const hh = Math.floor(totalMin / 60) % 24;
    const mm = totalMin % 60;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }
  const s = String(raw).trim();
  const m = s.match(/(\d{1,2})[:.](\d{2})/);
  if (m) {
    return `${m[1].padStart(2, '0')}:${m[2]}`;
  }
  return s.slice(0, 8);
}

function detectCsvDelimiter(firstLine: string): string {
  const counts: Array<[string, number]> = [
    [';', (firstLine.match(/;/g) || []).length],
    ['\t', (firstLine.match(/\t/g) || []).length],
    [',', (firstLine.match(/,/g) || []).length],
  ];
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][1] > 0 ? counts[0][0] : ';';
}

function parseDelimitedLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function readCsvText(text: string): { headers: string[]; rows: Record<string, unknown>[]; delimiter: string } {
  const cleaned = text.replace(/^\uFEFF/, '');
  const lines = cleaned.split(/\r?\n/);
  const firstIdx = lines.findIndex((l) => l.trim().length > 0);
  if (firstIdx === -1) {
    throw new Error('File CSV kosong atau header tidak ditemukan.');
  }
  const delimiter = detectCsvDelimiter(lines[firstIdx]);
  const headers = parseDelimitedLine(lines[firstIdx], delimiter);
  const rows: Record<string, unknown>[] = [];
  for (let i = firstIdx + 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line || !line.trim()) continue;
    const vals = parseDelimitedLine(line, delimiter);
    const obj: Record<string, unknown> = {};
    for (let c = 0; c < headers.length; c++) {
      const h = headers[c];
      if (!h) continue;
      obj[h] = vals[c] ?? '';
    }
    rows.push(obj);
  }
  return { headers: headers.filter(Boolean), rows, delimiter };
}

function isOperationalDispatchRow(jenisDo: string, kodeTrip: string): boolean {
  const jd = jenisDo.trim().toLowerCase();
  if (!jd) return true;
  if (jd === 'reguler' || jd === 'bko') return true;
  if (kodeTrip.trim().length > 0) return true;
  // Baris tanpa kode trip pada kategori non-operasional (Pulang, Keberangkatan, Split In/Out, Isi Bahan Bakar)
  return false;
}

/** Baca Excel/CSV di browser (termasuk CSV titik-koma `;` & tanggal bulan Indonesia), lalu buang PII & jam aktual. */
export async function parseTayangFile(file: File, jenis: UnggahanJenis): Promise<ParsedImportResult> {
  const lowerName = file.name.toLowerCase();
  let allHeaders: string[] = [];
  let rawRows: Record<string, unknown>[] = [];
  let delimiter: string | undefined;

  if (lowerName.endsWith('.csv') || lowerName.endsWith('.txt')) {
    const text = await file.text();
    const parsedCsv = readCsvText(text);
    allHeaders = parsedCsv.headers;
    rawRows = parsedCsv.rows;
    delimiter = parsedCsv.delimiter;
  } else {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array', cellDates: false });
    const sheetName = wb.SheetNames[0];
    if (!sheetName) {
      throw new Error('File tidak memiliki sheet data yang dapat dibaca.');
    }
    const sheet = wb.Sheets[sheetName];
    rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
    if (rawRows.length > 0) {
      allHeaders = Object.keys(rawRows[0] || {});
    }
  }

  if (rawRows.length === 0) {
    throw new Error('File kosong atau header tidak ditemukan.');
  }

  const droppedColumns = allHeaders.filter((h) => isStrippedColumn(h));
  const keptColumns = allHeaders.filter((h) => !isStrippedColumn(h));

  // Filter kolom pribadi & jam aktual sebelum pemetaan agar data sensitif tidak pernah disimpan / dikirim
  const sanitizedRows = rawRows.map((row) => {
    const clean: Record<string, unknown> = {};
    for (const h of keptColumns) clean[h] = row[h];
    return clean;
  });

  let tanggalMin = '';
  let tanggalMaks = '';
  const trackDate = (dt: string) => {
    if (!dt) return;
    if (!tanggalMin || dt < tanggalMin) tanggalMin = dt;
    if (!tanggalMaks || dt > tanggalMaks) tanggalMaks = dt;
  };

  if (jenis === 'DISPATCH') {
    const hasJenisDo = keptColumns.some((h) => normKey(h) === 'jenisdo');
    const seen = new Set<string>();
    const dispatchRows: ParsedDispatchRow[] = [];
    const jenisDoCounts: Record<string, number> = {};
    let nonOperasionalCount = 0;
    let invalidRowCount = 0;

    for (const r of sanitizedRows) {
      const tanggal = parseTayangDate(pickValue(r, ['tanggal', 'tgl', 'date', 'tanggaloperasi']));
      const bodyRaw = String(
        pickValue(r, ['nomorbodybus', 'nomorbody', 'nobodybus', 'nobody', 'nobus', 'body', 'armada', 'kodebus', 'bus'])
      ).trim();
      const nomor_body_norm = normalizeNomorBody(bodyRaw);
      const kode_rute = normalizeKodeRute(String(pickValue(r, ['koderute', 'rute', 'koridor', 'route'])));
      if (!tanggal || !nomor_body_norm) {
        invalidRowCount += 1;
        continue;
      }

      const jenis_do = String(pickValue(r, ['jenisdo', 'tipedo'])).trim();
      const kode_do = String(pickValue(r, ['kodedo', 'nodo', 'do'])).trim();
      const kode_trip = String(pickValue(r, ['kodetrip', 'trip', 'rit'])).trim();
      const nama_trip = String(pickValue(r, ['namatrip', 'trayek'])).trim();
      const jadwal_mulai = parseExcelTime(pickValue(r, ['jadwalmulai', 'jammulai', 'mulai', 'planstart', 'start']));
      const jadwal_selesai = parseExcelTime(pickValue(r, ['jadwalselesai', 'jamselesai', 'selesai', 'planend', 'end']));
      const is_operasional = isOperationalDispatchRow(jenis_do, kode_trip);

      const kunci_unik = `${tanggal}|${nomor_body_norm}|${kode_do}|${kode_trip}|${kode_rute}`;
      if (seen.has(kunci_unik)) continue;
      seen.add(kunci_unik);

      if (jenis_do) jenisDoCounts[jenis_do] = (jenisDoCounts[jenis_do] || 0) + 1;
      if (!is_operasional) nonOperasionalCount += 1;

      trackDate(tanggal);
      dispatchRows.push({
        kunci_unik,
        kode_do,
        kode_trip,
        jenis_do,
        nama_trip,
        tanggal,
        nomor_body_norm,
        nomor_body_asli: bodyRaw,
        kode_rute,
        jadwal_mulai,
        jadwal_selesai,
        is_operasional,
      });
    }

    return {
      jenis,
      namaFile: file.name,
      delimiter,
      hasJenisDo,
      totalBarisAsli: rawRows.length,
      droppedColumns,
      keptColumns,
      dispatchRows,
      realisasiRows: [],
      tanggalMin,
      tanggalMaks,
      jenisDoCounts,
      nonOperasionalCount,
      invalidRowCount,
    };
  }

  // REALISASI (format: Tanggal | Kode Rute | No Bus | Kode Kontrak Renops (PDF) | Layanan)
  const seen = new Set<string>();
  const realisasiRows: ParsedRealisasiRow[] = [];
  let invalidRowCount = 0;

  for (const r of sanitizedRows) {
    const tanggal = parseTayangDate(pickValue(r, ['tanggal', 'tgl', 'date', 'tanggaloperasi']));
    const bodyRaw = String(
      pickValue(r, ['nobus', 'nomorbodybus', 'nomorbody', 'nobodybus', 'nobody', 'body', 'armada', 'kodebus', 'bus'])
    ).trim();
    const nomor_body_norm = normalizeNomorBody(bodyRaw);
    const kode_rute = normalizeKodeRute(String(pickValue(r, ['koderute', 'rute', 'koridor', 'route'])));
    if (!tanggal || !nomor_body_norm) {
      invalidRowCount += 1;
      continue;
    }

    const kode_kontrak_renops = String(
      pickValue(r, ['kodekontrakrenopspdf', 'kodekontrakrenops', 'kontrakrenops', 'kontrak', 'renops'])
    ).trim();
    const layanan = String(pickValue(r, ['layanan', 'service', 'jenis'])).trim();
    const key = `${tanggal}|${nomor_body_norm}|${kode_rute}`;
    if (seen.has(key)) continue;
    seen.add(key);

    trackDate(tanggal);
    realisasiRows.push({
      tanggal,
      nomor_body_norm,
      nomor_body_asli: bodyRaw,
      kode_rute,
      kode_kontrak_renops,
      layanan,
    });
  }

  return {
    jenis,
    namaFile: file.name,
    delimiter,
    hasJenisDo: false,
    totalBarisAsli: rawRows.length,
    droppedColumns,
    keptColumns,
    dispatchRows: [],
    realisasiRows,
    tanggalMin,
    tanggalMaks,
    jenisDoCounts: {},
    nonOperasionalCount: 0,
    invalidRowCount,
  };
}

/** Unduh templat Excel sesuai format asli file download Dispatch & Realisasi Transjakarta. */
export function downloadTayangTemplate(jenis: UnggahanJenis) {
  const rows =
    jenis === 'DISPATCH'
      ? [
          {
            'Jenis DO': 'Reguler',
            'Kode DO': 'BMP220273261217235809',
            'Nomor Body Bus': 'BMP-220273',
            'Kode Rute': '1',
            'Kode Trip': '1-R14',
            'Nama Trip': 'Kali Besar Barat - Blok M',
            Tanggal: '2026-12-17',
            'Jadwal Mulai': '23:58',
            'Jadwal Selesai': '01:09',
          },
          {
            'Jenis DO': 'Reguler',
            'Kode DO': 'BMP220272261217235829',
            'Nomor Body Bus': 'BMP-220272',
            'Kode Rute': '8',
            'Kode Trip': '8-R03',
            'Nama Trip': 'Lebak Bulus - Pasar Baru',
            Tanggal: '2026-12-17',
            'Jadwal Mulai': '23:58',
            'Jadwal Selesai': '02:12',
          },
        ]
      : [
          {
            Tanggal: '17 Des 2026',
            'Kode Rute': '8M',
            'No Bus': 'TSW 021',
            'Kode Kontrak Renops (PDF)': 'TRANSWADAYA',
            Layanan: 'ANGKUTAN UMUM INTEGRASI',
          },
          {
            Tanggal: '17 Des 2026',
            'Kode Rute': '14B',
            'No Bus': 'TSW 030',
            'Kode Kontrak Renops (PDF)': 'TRANSWADAYA',
            Layanan: 'ANGKUTAN UMUM INTEGRASI',
          },
        ];

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, jenis === 'DISPATCH' ? 'Dispatch' : 'Realisasi');
  XLSX.writeFile(wb, `Template_${jenis === 'DISPATCH' ? 'Dispatch' : 'Realisasi'}_BrandingTJ.xlsx`);
}

export interface UnitProgressSummary {
  unit: UnitMedia;
  noOrder: string;
  agencyNama: string;
  brand: string;
  nomorBody: string;
  operatorNama: string;
  ruteLabel: string;
  mediaNama: string;
  target: number | null;
  verifiedDays: number;
  draftDays: number;
  heldDays: number;
  anomaliDays: number;
  totalTrip: number;
  totalDurasiMenit: number;
  percent: number;
  isNearTarget: boolean;
  isOverdue: boolean;
}

export function buildUnitProgressList(data: BootstrapData): UnitProgressSummary[] {
  const { master, orders, barisOrders, unitMedia, setelan } = data;
  const tayangHarian = data.tayangHarian || [];
  const ambang = Number(setelan.find((s) => s.kunci === 'ambang_peringatan')?.nilai || 75);
  const today = todayWIB();

  const orderMap = new Map(orders.map((o) => [o.id, o]));
  const boMap = new Map(barisOrders.map((b) => [b.id, b]));
  const agencyMap = new Map(master.Agency.map((a) => [a.id, a.nama]));
  const armadaMap = new Map(master.Armada.map((a) => [a.id, a]));
  const jbMap = new Map(master.JenisBus.map((j) => [j.id, j]));
  const opMap = new Map(master.Operator.map((o) => [o.id, o.nama]));
  const ruteMap = new Map(master.Rute.map((r) => [r.id, r]));
  const mediaMap = new Map(master.Media.map((m) => [m.id, m.nama]));

  const rowsByUnit = new Map<string, TayangHarian[]>();
  for (const th of tayangHarian) {
    if (!th.aktif) continue;
    const arr = rowsByUnit.get(th.unit_media_id) || [];
    arr.push(th);
    rowsByUnit.set(th.unit_media_id, arr);
  }

  return unitMedia
    .filter((u) => u.aktif)
    .map((u) => {
      const bo = boMap.get(u.baris_order_id);
      const ord = bo ? orderMap.get(bo.order_id) : undefined;
      const bus = armadaMap.get(u.armada_id);
      const jb = bus ? jbMap.get(bus.jenis_bus_id) : undefined;
      const rt = bo ? ruteMap.get(bo.rute_id) : undefined;
      const rows = rowsByUnit.get(u.id) || [];
      const verifiedDays = rows.filter((r) => r.status === 'TERVERIFIKASI').length;
      const draftDays = rows.filter((r) => r.status === 'DRAFT').length;
      const heldDays = rows.filter((r) => r.status === 'DITAHAN').length;
      const anomaliDays = rows.filter((r) => r.anomali !== 'NORMAL').length;
      const totalTrip = rows.filter((r) => r.status === 'TERVERIFIKASI').reduce((s, r) => s + Number(r.jumlah_trip || 0), 0);
      const totalDurasiMenit = rows.filter((r) => r.status === 'TERVERIFIKASI').reduce((s, r) => s + Number(r.durasi_menit || 0), 0);
      const target = u.target_tayang || bo?.target_tayang || null;
      const percent = target && target > 0 ? Math.min(100, Math.round((verifiedDays / target) * 100)) : 0;
      const isNearTarget = Boolean(target && target > 0 && percent >= ambang && u.status === 'AKTIF');
      const isOverdue = Boolean(
        bo?.tanggal_akhir &&
          today > bo.tanggal_akhir &&
          !['DILEPAS', 'DIGANTI', 'DIBATALKAN'].includes(u.status)
      );

      return {
        unit: u,
        noOrder: ord?.no_order || '-',
        agencyNama: ord ? agencyMap.get(ord.agency_id) || '-' : '-',
        brand: bo?.brand || '-',
        nomorBody: bus?.nomor_body || u.armada_id,
        operatorNama: jb ? opMap.get(jb.operator_id) || '-' : '-',
        ruteLabel: rt ? `${rt.kode_rute} — ${rt.nama_rute}` : '-',
        mediaNama: mediaMap.get(u.media_id) || u.media_id,
        target,
        verifiedDays,
        draftDays,
        heldDays,
        anomaliDays,
        totalTrip,
        totalDurasiMenit,
        percent,
        isNearTarget,
        isOverdue,
      };
    });
}

export const ANOMALI_LABEL: Record<TayangAnomali, string> = {
  NORMAL: 'Normal',
  TIDAK_MUNCUL: 'Tidak Muncul',
  RUTE_BERBEDA: 'Rute Berbeda',
  HANYA_REALISASI: 'Hanya Realisasi',
};

/** Format label anomali dengan menyertakan kode rute lain bila tersedia (mis. "Rute Berbeda (3, 8)"). */
export function formatAnomaliText(anomali: TayangAnomali, ruteLain?: string): string {
  const base = ANOMALI_LABEL[anomali] || anomali;
  const extra = String(ruteLain || '').trim();
  if (anomali === 'RUTE_BERBEDA' && extra) {
    return `${base} (${extra})`;
  }
  if (extra) {
    return `${base} · Lain: ${extra}`;
  }
  return base;
}

export interface MatriksHarianFilter {
  bulan: string; // YYYY-MM
  orderId?: string;
  operatorId?: string;
  search?: string;
}

export interface MatriksHarianRow {
  unitMediaId: string;
  nomorBody: string;
  brand: string;
  noOrder: string;
  agencyNama: string;
  operatorNama: string;
  mediaNama: string;
  kodeRuteOrder: string;
  cells: Record<number, TayangHarian>;
  countVerified: number;
  countHeld: number;
  countRuteBerbeda: number;
  countTidakMuncul: number;
  countDraft: number;
}

export interface MatriksRuteBerbedaItem {
  tanggal: string;
  nomorBody: string;
  brand: string;
  ruteOrder: string;
  ruteLain: string;
  status: TayangHarian['status'];
}

export interface MatriksHarianResult {
  bulan: string; // YYYY-MM
  days: number[];
  weekendDays: Set<number>;
  rows: MatriksHarianRow[];
  ruteBerbedaList: MatriksRuteBerbedaItem[];
  totals: {
    units: number;
    verified: number;
    held: number;
    ruteBerbeda: number;
    tidakMuncul: number;
    draft: number;
  };
}

/** Kode ringkas sel matriks harian (untuk tampilan, Excel, dan PDF). */
export function getMatriksCellCode(cell: TayangHarian | undefined, includeRuteDetail = false): string {
  if (!cell) return '';
  const extra = String(cell.rute_lain || '').trim();
  if (cell.status === 'TERVERIFIKASI') {
    if (cell.anomali === 'RUTE_BERBEDA') {
      return includeRuteDetail && extra ? `V* (${extra})` : 'V*';
    }
    if (cell.anomali !== 'NORMAL') return 'V*';
    return 'V';
  }
  if (cell.status === 'DITAHAN') {
    return includeRuteDetail && extra ? `T (${extra})` : 'T';
  }
  if (cell.anomali === 'RUTE_BERBEDA') {
    return includeRuteDetail && extra ? `RB (${extra})` : 'RB';
  }
  if (cell.anomali === 'HANYA_REALISASI') return 'HR';
  if (cell.anomali === 'TIDAK_MUNCUL') return 'X';
  return 'D';
}

/** Susun matriks harian hasil verifikasi (baris = unit media, kolom = tanggal 1..N bulan terpilih). */
export function buildMatriksHarian(data: BootstrapData, filter: MatriksHarianFilter): MatriksHarianResult {
  const bulan = /^\d{4}-\d{2}$/.test(filter.bulan) ? filter.bulan : todayWIB().slice(0, 7);
  const [yrStr, moStr] = bulan.split('-');
  const year = Number(yrStr);
  const month = Number(moStr);
  const daysInMonth = new Date(year, month, 0).getDate();
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const weekendDays = new Set<number>();
  for (const d of days) {
    const dow = new Date(Date.UTC(year, month - 1, d)).getUTCDay();
    if (dow === 0 || dow === 6) weekendDays.add(d);
  }

  const { master, orders, barisOrders, unitMedia } = data;
  const tayangList = (data.tayangHarian || []).filter(
    (t) => t.aktif && String(t.tanggal || '').slice(0, 7) === bulan
  );

  const orderMap = new Map(orders.map((o) => [o.id, o]));
  const boMap = new Map(barisOrders.map((b) => [b.id, b]));
  const agencyMap = new Map(master.Agency.map((a) => [a.id, a.nama]));
  const armadaMap = new Map(master.Armada.map((a) => [a.id, a]));
  const jbMap = new Map(master.JenisBus.map((j) => [j.id, j]));
  const opMap = new Map(master.Operator.map((o) => [o.id, o.nama]));
  const ruteMap = new Map(master.Rute.map((r) => [r.id, r]));
  const mediaMap = new Map(master.Media.map((m) => [m.id, m.nama]));

  const cellsByUnit = new Map<string, Record<number, TayangHarian>>();
  for (const t of tayangList) {
    const day = Number(String(t.tanggal || '').slice(8, 10));
    if (!day || day < 1 || day > daysInMonth) continue;
    const bucket = cellsByUnit.get(t.unit_media_id) || {};
    bucket[day] = t;
    cellsByUnit.set(t.unit_media_id, bucket);
  }

  const q = String(filter.search || '').trim().toLowerCase();
  const rows: MatriksHarianRow[] = [];
  const ruteBerbedaList: MatriksRuteBerbedaItem[] = [];
  const totals = { units: 0, verified: 0, held: 0, ruteBerbeda: 0, tidakMuncul: 0, draft: 0 };

  for (const um of unitMedia) {
    if (!um.aktif) continue;
    const bo = boMap.get(um.baris_order_id);
    const ord = bo ? orderMap.get(bo.order_id) : undefined;
    const bus = armadaMap.get(um.armada_id);
    const jb = bus ? jbMap.get(bus.jenis_bus_id) : undefined;
    const rt = bo ? ruteMap.get(bo.rute_id) : undefined;
    const cells = cellsByUnit.get(um.id) || {};

    // Tampilkan unit yang punya data pada bulan tersebut atau sedang aktif tayang
    const hasCells = Object.keys(cells).length > 0;
    if (!hasCells && !['AKTIF', 'MENUNGGU_KEPUTUSAN', 'MENUNGGU_PELEPASAN', 'DIJADWALKAN_LEPAS'].includes(um.status)) {
      continue;
    }
    if (filter.orderId && bo?.order_id !== filter.orderId) continue;
    if (filter.operatorId && jb?.operator_id !== filter.operatorId) continue;

    const nomorBody = bus?.nomor_body || um.armada_id;
    const brand = bo?.brand || '-';
    const noOrder = ord?.no_order || '-';
    const kodeRuteOrder = rt?.kode_rute || '-';
    const agencyNama = ord ? agencyMap.get(ord.agency_id) || '-' : '-';
    const operatorNama = jb ? opMap.get(jb.operator_id) || '-' : '-';
    const mediaNama = mediaMap.get(um.media_id) || um.media_id;

    if (q) {
      const hay = `${nomorBody} ${brand} ${noOrder} ${kodeRuteOrder} ${agencyNama} ${operatorNama}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }

    let countVerified = 0;
    let countHeld = 0;
    let countRuteBerbeda = 0;
    let countTidakMuncul = 0;
    let countDraft = 0;

    for (const d of days) {
      const c = cells[d];
      if (!c) continue;
      if (c.status === 'TERVERIFIKASI') countVerified += 1;
      else if (c.status === 'DITAHAN') countHeld += 1;
      else countDraft += 1;

      if (c.anomali === 'RUTE_BERBEDA') {
        countRuteBerbeda += 1;
        ruteBerbedaList.push({
          tanggal: c.tanggal,
          nomorBody,
          brand,
          ruteOrder: kodeRuteOrder,
          ruteLain: c.rute_lain || '-',
          status: c.status,
        });
      }
      if (c.anomali === 'TIDAK_MUNCUL') countTidakMuncul += 1;
    }

    rows.push({
      unitMediaId: um.id,
      nomorBody,
      brand,
      noOrder,
      agencyNama,
      operatorNama,
      mediaNama,
      kodeRuteOrder,
      cells,
      countVerified,
      countHeld,
      countRuteBerbeda,
      countTidakMuncul,
      countDraft,
    });

    totals.units += 1;
    totals.verified += countVerified;
    totals.held += countHeld;
    totals.ruteBerbeda += countRuteBerbeda;
    totals.tidakMuncul += countTidakMuncul;
    totals.draft += countDraft;
  }

  rows.sort((a, b) => a.nomorBody.localeCompare(b.nomorBody) || a.brand.localeCompare(b.brand));
  ruteBerbedaList.sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.nomorBody.localeCompare(b.nomorBody));

  return { bulan, days, weekendDays, rows, ruteBerbedaList, totals };
}

export interface TayangHasilCandidate {
  unit_media_id: string;
  tanggal: string;
  sumber: TayangHarian['sumber'];
  jumlah_trip: number;
  durasi_menit: number;
  rute_lain: string;
  anomali: TayangAnomali;
  nomor_body: string;
  brand: string;
  rute_order: string;
}

export interface ComputedTayangBatch {
  results: TayangHasilCandidate[];
  logs: Array<{
    jenis: UnggahanJenis;
    nama_file: string;
    tanggal_min: string;
    tanggal_maks: string;
    baris_asli: number;
    baris_disimpan: number;
  }>;
  summary: {
    rawRowCount: number;
    eligibleUnits: number;
    normal: number;
    ruteBerbeda: number;
    hanyaRealisasi: number;
    tidakMuncul: number;
    skippedLocked: number;
    tanggalMin: string;
    tanggalMaks: string;
  };
}

function parseMinutesDiffLocal(start: string, end: string): number {
  const m1 = String(start || '').match(/^(\d{1,2}):(\d{2})/);
  const m2 = String(end || '').match(/^(\d{1,2}):(\d{2})/);
  if (!m1 || !m2) return 0;
  const t1 = Number(m1[1]) * 60 + Number(m1[2]);
  const t2 = Number(m2[1]) * 60 + Number(m2[2]);
  return t2 >= t1 ? t2 - t1 : t2 + 1440 - t1;
}

function isWorkdayLocal(isoDate: string): boolean {
  const d = new Date(`${isoDate.slice(0, 10)}T12:00:00Z`);
  const day = d.getUTCDay();
  return day >= 1 && day <= 5;
}

function enumerateDatesLocal(start: string, end: string): string[] {
  const res: string[] = [];
  if (!start || !end || start > end) return res;
  const cur = new Date(`${start.slice(0, 10)}T00:00:00Z`);
  const lim = new Date(`${end.slice(0, 10)}T00:00:00Z`);
  let guard = 0;
  while (cur.getTime() <= lim.getTime() && guard < 180) {
    res.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
    guard += 1;
  }
  return res;
}

function mergeRuteLists(...parts: string[]): string {
  const set = new Set<string>();
  for (const p of parts) {
    for (const token of String(p || '').split(',')) {
      const n = normalizeKodeRute(token);
      if (n) set.add(n);
    }
  }
  return Array.from(set).join(', ');
}

/**
 * Mode hemat penyimpanan: cocokkan file Dispatch dan/atau Realisasi langsung di browser
 * menggunakan 3 kunci (tanggal + nomor_body_norm + kode_rute), sehingga hanya hasil ringkas
 * per unit per tanggal (TayangHarian) yang dikirim & disimpan ke server.
 */
export function computeTayangFromFiles(
  data: BootstrapData,
  dispatchParsed: ParsedImportResult | null,
  realisasiParsed: ParsedImportResult | null,
  onlyOperational = true
): ComputedTayangBatch {
  const dispatchRows = dispatchParsed
    ? onlyOperational && dispatchParsed.hasJenisDo
      ? dispatchParsed.dispatchRows.filter((r) => r.is_operasional)
      : dispatchParsed.dispatchRows
    : [];
  const realisasiRows = realisasiParsed ? realisasiParsed.realisasiRows : [];

  const dateCandidates = [
    dispatchParsed?.tanggalMin || '',
    dispatchParsed?.tanggalMaks || '',
    realisasiParsed?.tanggalMin || '',
    realisasiParsed?.tanggalMaks || '',
  ].filter(Boolean).sort();
  const tanggalMin = dateCandidates[0] || '';
  const tanggalMaks = dateCandidates[dateCandidates.length - 1] || '';

  const dispByExact = new Map<string, ParsedDispatchRow[]>();
  const dispByBodyDate = new Map<string, ParsedDispatchRow[]>();
  for (const d of dispatchRows) {
    const dt = d.tanggal.slice(0, 10);
    const bn = normalizeNomorBody(d.nomor_body_norm);
    const rt = normalizeKodeRute(d.kode_rute);
    const ek = `${dt}|${bn}|${rt}`;
    const bk = `${dt}|${bn}`;
    const el = dispByExact.get(ek) || [];
    el.push(d);
    dispByExact.set(ek, el);
    const bl = dispByBodyDate.get(bk) || [];
    bl.push(d);
    dispByBodyDate.set(bk, bl);
  }

  const realByExact = new Map<string, ParsedRealisasiRow[]>();
  const realByBodyDate = new Map<string, ParsedRealisasiRow[]>();
  for (const r of realisasiRows) {
    const dt = r.tanggal.slice(0, 10);
    const bn = normalizeNomorBody(r.nomor_body_norm);
    const rt = normalizeKodeRute(r.kode_rute);
    const ek = `${dt}|${bn}|${rt}`;
    const bk = `${dt}|${bn}`;
    const el = realByExact.get(ek) || [];
    el.push(r);
    realByExact.set(ek, el);
    const bl = realByBodyDate.get(bk) || [];
    bl.push(r);
    realByBodyDate.set(bk, bl);
  }

  const armadaMap = new Map(data.master.Armada.map((a) => [a.id, a]));
  const ruteMap = new Map(data.master.Rute.map((r) => [r.id, r]));
  const boMap = new Map(data.barisOrders.map((b) => [b.id, b]));
  const existingMap = new Map(
    (data.tayangHarian || [])
      .filter((t) => t.aktif)
      .map((t) => [`${t.unit_media_id}|${String(t.tanggal).slice(0, 10)}`, t])
  );

  const eligibleUnits = data.unitMedia.filter(
    (u) =>
      u.aktif &&
      Boolean(u.tanggal_mulai_tayang) &&
      ['AKTIF', 'MENUNGGU_KEPUTUSAN', 'MENUNGGU_PELEPASAN', 'DIJADWALKAN_LEPAS'].includes(u.status)
  );

  const results: TayangHasilCandidate[] = [];
  let normal = 0;
  let ruteBerbeda = 0;
  let hanyaRealisasi = 0;
  let tidakMuncul = 0;
  let skippedLocked = 0;

  if (tanggalMin && tanggalMaks) {
    for (const um of eligibleUnits) {
      const bo = boMap.get(um.baris_order_id);
      const bus = armadaMap.get(um.armada_id);
      const rute = bo ? ruteMap.get(bo.rute_id) : undefined;
      if (!bo || !bus || !rute) continue;

      const bodyNorm = normalizeNomorBody(bus.nomor_body_norm || bus.nomor_body);
      const expectedRute = normalizeKodeRute(rute.kode_rute);
      const startD = um.tanggal_mulai_tayang > tanggalMin ? um.tanggal_mulai_tayang : tanggalMin;
      const endD = um.tanggal_akhir_hitung && um.tanggal_akhir_hitung < tanggalMaks ? um.tanggal_akhir_hitung : tanggalMaks;
      const dates = enumerateDatesLocal(startD, endD);

      for (const dt of dates) {
        if (dt < um.tanggal_mulai_tayang) continue;
        if (um.tanggal_akhir_hitung && dt > um.tanggal_akhir_hitung) continue;
        if (bo.pola_hari === 'HARI_KERJA' && !isWorkdayLocal(dt)) continue;

        const existing = existingMap.get(`${um.id}|${dt}`);
        if (existing && (existing.status === 'TERVERIFIKASI' || existing.status === 'DITAHAN')) {
          skippedLocked += 1;
          continue;
        }

        const exactKey = `${dt}|${bodyNorm}|${expectedRute}`;
        const bodyDateKey = `${dt}|${bodyNorm}`;
        const dMatched = dispByExact.get(exactKey) || [];
        const rMatched = realByExact.get(exactKey) || [];
        const dAny = dispByBodyDate.get(bodyDateKey) || [];
        const rAny = realByBodyDate.get(bodyDateKey) || [];

        const observedOthers = Array.from(
          new Set(
            [...dAny.map((d) => normalizeKodeRute(d.kode_rute)), ...rAny.map((r) => normalizeKodeRute(r.kode_rute))].filter(
              (x) => x && x !== expectedRute
            )
          )
        ).join(', ');

        let sumber: TayangHarian['sumber'] = 'KOSONG';
        let anomali: TayangAnomali = 'TIDAK_MUNCUL';
        let jumlahTrip = 0;
        let durasiMenit = 0;
        let ruteLain = observedOthers;

        if (dMatched.length > 0 || rMatched.length > 0) {
          sumber = dMatched.length > 0 && rMatched.length > 0 ? 'KEDUANYA' : dMatched.length > 0 ? 'DISPATCH' : 'REALISASI';
          jumlahTrip = dMatched.length > 0 ? dMatched.length : rMatched.length;
          durasiMenit = dMatched.reduce((acc, d) => acc + parseMinutesDiffLocal(d.jadwal_mulai, d.jadwal_selesai), 0);
          anomali = dMatched.length > 0 ? 'NORMAL' : 'HANYA_REALISASI';
        } else if (dAny.length > 0 || rAny.length > 0) {
          sumber = dAny.length > 0 && rAny.length > 0 ? 'KEDUANYA' : dAny.length > 0 ? 'DISPATCH' : 'REALISASI';
          jumlahTrip = dAny.length > 0 ? dAny.length : rAny.length;
          durasiMenit = dAny.reduce((acc, d) => acc + parseMinutesDiffLocal(d.jadwal_mulai, d.jadwal_selesai), 0);
          anomali = 'RUTE_BERBEDA';
        }

        // Gabung cerdas dengan DRAFT lama bila pengguna mengunggah Dispatch dan Realisasi secara terpisah
        if (existing && existing.status === 'DRAFT') {
          const hadDisp = existing.sumber === 'DISPATCH' || existing.sumber === 'KEDUANYA';
          const hadReal = existing.sumber === 'REALISASI' || existing.sumber === 'KEDUANYA';
          if (!dispatchParsed && hadDisp) {
            if (rMatched.length > 0) {
              sumber = 'KEDUANYA';
              jumlahTrip = existing.jumlah_trip > 0 ? existing.jumlah_trip : rMatched.length;
              durasiMenit = existing.durasi_menit;
              anomali = existing.anomali === 'NORMAL' ? 'NORMAL' : 'HANYA_REALISASI';
              ruteLain = mergeRuteLists(existing.rute_lain, observedOthers);
            } else if (rAny.length > 0) {
              sumber = 'KEDUANYA';
              jumlahTrip = existing.jumlah_trip;
              durasiMenit = existing.durasi_menit;
              anomali = existing.anomali === 'NORMAL' ? 'NORMAL' : 'RUTE_BERBEDA';
              ruteLain = mergeRuteLists(existing.rute_lain, observedOthers);
            } else {
              // File Realisasi tidak memuat bus ini -> pertahankan hasil Dispatch yang sudah ada
              sumber = existing.sumber;
              jumlahTrip = existing.jumlah_trip;
              durasiMenit = existing.durasi_menit;
              anomali = existing.anomali;
              ruteLain = existing.rute_lain;
            }
          } else if (!realisasiParsed && hadReal) {
            if (dMatched.length > 0) {
              sumber = 'KEDUANYA';
              anomali = 'NORMAL';
              ruteLain = mergeRuteLists(existing.rute_lain, observedOthers);
            } else if (dAny.length > 0) {
              sumber = 'KEDUANYA';
              anomali = existing.anomali === 'HANYA_REALISASI' ? 'HANYA_REALISASI' : 'RUTE_BERBEDA';
              ruteLain = mergeRuteLists(existing.rute_lain, observedOthers);
            } else {
              // File Dispatch tidak memuat bus ini -> pertahankan hasil Realisasi yang sudah ada
              sumber = existing.sumber;
              jumlahTrip = existing.jumlah_trip;
              durasiMenit = existing.durasi_menit;
              anomali = existing.anomali;
              ruteLain = existing.rute_lain;
            }
          }
        }

        if (anomali === 'NORMAL') normal += 1;
        else if (anomali === 'RUTE_BERBEDA') ruteBerbeda += 1;
        else if (anomali === 'HANYA_REALISASI') hanyaRealisasi += 1;
        else tidakMuncul += 1;

        results.push({
          unit_media_id: um.id,
          tanggal: dt,
          sumber,
          jumlah_trip: jumlahTrip,
          durasi_menit: durasiMenit,
          rute_lain: ruteLain,
          anomali,
          nomor_body: bus.nomor_body,
          brand: bo.brand,
          rute_order: rute.kode_rute,
        });
      }
    }
  }

  const logs: ComputedTayangBatch['logs'] = [];
  if (dispatchParsed) {
    logs.push({
      jenis: 'DISPATCH',
      nama_file: dispatchParsed.namaFile,
      tanggal_min: dispatchParsed.tanggalMin,
      tanggal_maks: dispatchParsed.tanggalMaks,
      baris_asli: dispatchParsed.totalBarisAsli,
      baris_disimpan: results.length,
    });
  }
  if (realisasiParsed) {
    logs.push({
      jenis: 'REALISASI',
      nama_file: realisasiParsed.namaFile,
      tanggal_min: realisasiParsed.tanggalMin,
      tanggal_maks: realisasiParsed.tanggalMaks,
      baris_asli: realisasiParsed.totalBarisAsli,
      baris_disimpan: results.length,
    });
  }

  return {
    results,
    logs,
    summary: {
      rawRowCount: (dispatchParsed?.totalBarisAsli || 0) + (realisasiParsed?.totalBarisAsli || 0),
      eligibleUnits: eligibleUnits.length,
      normal,
      ruteBerbeda,
      hanyaRealisasi,
      tidakMuncul,
      skippedLocked,
      tanggalMin,
      tanggalMaks,
    },
  };
}


