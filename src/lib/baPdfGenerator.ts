import { jsPDF } from 'jspdf';
import { APP_META } from '../config';
import type { ChecklistKerusakanItem, ChecklistNoteItem, FotoKategori, TugasJenis } from '../types';
import { downscaleDataUrl, estimateDataUrlBytes, loadImageFromDataUrl } from './imageProcessor';
import { formatTanggalID } from './utils';

export interface BAPdfPhoto {
  kategori: FotoKategori;
  sisi: string;
  waktu_ambil: string;
  depo_pool: string;
  /** Gunakan salinan tanpa stempel (~800px) agar stempel vektor di PDF tajam */
  dataUrl: string;
  isUnstamped: boolean;
}

export interface BAPdfInput {
  jenis: TugasJenis;
  noOrder: string;
  agencyNama: string;
  brand: string;
  nomorBody: string;
  jenisBusLabel: string;
  operatorNama: string;
  ruteLabel: string;
  mediaLabel: string;
  depoPool: string;
  tanggal: string;
  waktuMulai: string;
  waktuSelesai: string;
  petugasNama: string;
  petugasNik: string;
  petugasBidang?: string;
  namaMitra: string;
  bidangMitra: string;
  namaK3: string;
  nikK3: string;
  checklistKerusakan: ChecklistKerusakanItem[];
  checklistNote: ChecklistNoteItem[];
  uraianManual?: string;
  catatanStandar: string[];
  ttdPetugas: string;
  ttdMitra: string;
  ttdK3: string;
  photos: BAPdfPhoto[];
  daftarSisi?: string[];
  targetKb?: number;
}

let cachedLogoDataUrl: string | null = null;

async function getBaLogoDataUrl(): Promise<string | null> {
  if (cachedLogoDataUrl) return cachedLogoDataUrl;
  try {
    const res = await fetch(APP_META.baLogoUrl);
    if (!res.ok) return null;
    const blob = await res.blob();
    const url = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Gagal membaca logo BA'));
      reader.readAsDataURL(blob);
    });
    cachedLogoDataUrl = url;
    return url;
  } catch {
    return null;
  }
}

function formatHariTanggalID(isoOrDate: string): string {
  if (!isoOrDate) return '-';
  const parsed = new Date(isoOrDate.length === 10 ? `${isoOrDate}T12:00:00+07:00` : isoOrDate);
  if (isNaN(parsed.getTime())) return isoOrDate;
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(parsed);
}

function formatJamWIB(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const t = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  }).format(d);
  return t.replace(':', '.');
}

function formatHariTglPendek(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const day = new Intl.DateTimeFormat('id-ID', { weekday: 'long', timeZone: 'Asia/Jakarta' }).format(d);
  const datePart = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  })
    .format(d)
    .replace(/\//g, '-');
  return `${day} ${datePart}`;
}

/** Header BA dipertahankan persis sesuai desain yang disetujui pengguna. */
function drawPageHeader(doc: jsPDF, logo: string | null, title: string, subtitle: string, pageNum: number, noOrder: string) {
  // Garis biru Transjakarta atas
  doc.setFillColor(15, 72, 128);
  doc.rect(0, 0, 210, 4, 'F');
  doc.setFillColor(244, 121, 32);
  doc.rect(155, 0, 55, 4, 'F');

  if (logo) {
    try {
      doc.addImage(logo, 'PNG', 14, 10, 18, 18);
    } catch {
      // Abaikan bila format logo gagal dimuat
    }
  }

  doc.setTextColor(15, 72, 128);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(title, logo ? 36 : 14, 17);

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(subtitle, logo ? 36 : 14, 23);

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.line(14, 31, 196, 31);

  // Footer halaman (mengikuti gaya contoh BA)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Dokumen BA Digital · Order ${noOrder} · Halaman ${pageNum} dari 3`, 14, 289);
}

function drawCenteredUnderlinedTitle(doc: jsPDF, text: string, y: number, subtitle?: string) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(15, 23, 42);
  doc.text(text, 105, y, { align: 'center' });
  const w = doc.getTextWidth(text);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.35);
  doc.line(105 - w / 2, y + 1, 105 + w / 2, y + 1);

  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(71, 85, 105);
    doc.text(subtitle, 105, y + 6, { align: 'center' });
  }
}

/** Draw header bar berwarna biru muda lembut dengan border tipis gelap ala contoh BA. */
function drawSectionBar(doc: jsPDF, x: number, y: number, w: number, h: number, label: string, align: 'center' | 'left' = 'center') {
  doc.setFillColor(221, 232, 244); // #DDE8F4
  doc.setDrawColor(30, 41, 59);
  doc.setLineWidth(0.3);
  doc.rect(x, y, w, h, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.6);
  doc.setTextColor(15, 23, 42);
  if (align === 'center') {
    doc.text(label, x + w / 2, y + h / 2 + 1.1, { align: 'center' });
  } else {
    doc.text(label, x + 3, y + h / 2 + 1.1);
  }
}

/** Hitung penempatan proporsional (contain) agar foto tidak pernah gepeng dan kembalikan kotak gambar. */
async function drawImageContain(
  doc: jsPDF,
  dataUrl: string,
  x: number,
  y: number,
  boxW: number,
  boxH: number,
  photoMaxDim: number,
  photoQuality: number
): Promise<{ dx: number; dy: number; drawW: number; drawH: number } | null> {
  try {
    const compressed = await downscaleDataUrl(dataUrl, photoMaxDim, photoQuality);
    const img = await loadImageFromDataUrl(compressed);
    const ratio = img.width / Math.max(1, img.height);
    const boxRatio = boxW / Math.max(1, boxH);
    let drawW = boxW;
    let drawH = boxH;
    if (ratio > boxRatio) {
      drawH = boxW / ratio;
    } else {
      drawW = boxH * ratio;
    }
    const dx = x + (boxW - drawW) / 2;
    const dy = y + (boxH - drawH) / 2;
    doc.addImage(compressed, 'JPEG', dx, dy, drawW, drawH);
    return { dx, dy, drawW, drawH };
  } catch {
    return null;
  }
}

/** Gambar timestamp ringkas tepat di dalam masing-masing foto bila sumber foto belum berstempel (tanpa GPS). */
function drawPerPhotoTimestamp(
  doc: jsPDF,
  rect: { dx: number; dy: number; drawW: number; drawH: number },
  photo: BAPdfPhoto
) {
  const waktu = photo.waktu_ambil ? formatTanggalID(photo.waktu_ambil, true) : '';
  const line = [waktu, photo.sisi].filter(Boolean).join(' · ');
  if (!line) return;
  const barH = Math.min(6.2, Math.max(4.4, rect.drawH * 0.14));
  const by = rect.dy + rect.drawH - barH;
  doc.setFillColor(7, 25, 48);
  doc.setGState(doc.GState({ opacity: 0.78 }));
  doc.rect(rect.dx, by, rect.drawW, barH, 'F');
  doc.setGState(doc.GState({ opacity: 1 }));
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(Math.min(6.2, Math.max(4.8, barH * 0.95)));
  const clipped = doc.splitTextToSize(line, Math.max(10, rect.drawW - 2.4))[0] || line;
  doc.text(clipped, rect.dx + 1.2, by + barH * 0.68);
}

/** Gambar kolase foto proporsional (grid rapat) di dalam area kotak tertentu. */
async function drawPhotosGridBox(
  doc: jsPDF,
  photos: BAPdfPhoto[],
  x: number,
  y: number,
  w: number,
  h: number,
  photoMaxDim: number,
  photoQuality: number
) {
  const pad = 4;
  const gap = 2;
  const innerX = x + pad;
  const innerY = y + pad;
  const innerW = w - pad * 2;
  const innerH = h - pad * 2;

  if (photos.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.2);
    doc.setTextColor(148, 163, 184);
    doc.text('Tidak ada lampiran foto pada bagian ini.', x + w / 2, y + h / 2, { align: 'center' });
    return;
  }

  const list = photos.slice(0, 6);
  const count = list.length;

  // Layout hero kiri + tumpuk kanan untuk 2-3 foto agar persis seperti contoh BA
  if (count === 3) {
    const leftW = innerW * 0.56 - gap / 2;
    const rightW = innerW * 0.44 - gap / 2;
    const halfH = (innerH - gap) / 2;
    const placements = [
      { x: innerX, y: innerY, w: leftW, h: innerH },
      { x: innerX + leftW + gap, y: innerY, w: rightW, h: halfH },
      { x: innerX + leftW + gap, y: innerY + halfH + gap, w: rightW, h: halfH },
    ];
    for (let i = 0; i < 3; i++) {
      const pl = placements[i];
      const rect = await drawImageContain(doc, list[i].dataUrl, pl.x, pl.y, pl.w, pl.h, photoMaxDim, photoQuality);
      if (rect && list[i].isUnstamped) {
        drawPerPhotoTimestamp(doc, rect, list[i]);
      } else if (!rect) {
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.2);
        doc.rect(pl.x, pl.y, pl.w, pl.h);
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.2);
        doc.setTextColor(100, 116, 139);
        doc.text(`${list[i].kategori} · ${list[i].sisi}`.slice(0, 28), pl.x + pl.w / 2, pl.y + pl.h / 2, { align: 'center' });
      }
    }
    return;
  }

  const cols = count === 1 ? 1 : count <= 4 ? 2 : 3;
  const rows = Math.ceil(count / cols);
  const cellW = (innerW - gap * (cols - 1)) / cols;
  const cellH = (innerH - gap * (rows - 1)) / rows;

  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx = innerX + col * (cellW + gap);
    const cy = innerY + row * (cellH + gap);
    const rect = await drawImageContain(doc, list[i].dataUrl, cx, cy, cellW, cellH, photoMaxDim, photoQuality);
    if (rect && list[i].isUnstamped) {
      drawPerPhotoTimestamp(doc, rect, list[i]);
    } else if (!rect) {
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.2);
      doc.rect(cx, cy, cellW, cellH);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.2);
      doc.setTextColor(100, 116, 139);
      doc.text(`${list[i].kategori} · ${list[i].sisi}`.slice(0, 28), cx + cellW / 2, cy + cellH / 2, { align: 'center' });
    }
  }
}

/** Normalisasi nama sisi ke salah satu dari 3 kolom utama (#1, #2, #3 atau Kanan/Belakang/Kiri). */
function bucketByThreeSides(
  sideLabel: string,
  sides: [string, string, string]
): 0 | 1 | 2 {
  const low = String(sideLabel || '').toLowerCase();
  if (low.includes('#2') || low.includes('kondisi 2') || low.includes('foto 2')) return 1;
  if (low.includes('#3') || low.includes('kondisi 3') || low.includes('foto 3')) return 2;
  if (low.includes('#1') || low.includes('kondisi 1') || low.includes('foto 1')) return 0;
  const s0 = sides[0].toLowerCase();
  const s1 = sides[1].toLowerCase();
  const s2 = sides[2].toLowerCase();
  if (low.includes(s1) || low.includes('belakang') || low.includes('blk')) return 1;
  if (low.includes(s2) || low.includes('kiri')) return 2;
  if (low.includes(s0) || low.includes('kanan')) return 0;
  return 0;
}

export const URAIAN_MANUAL_ID = '__URAIAN_MANUAL__';

async function buildDoc(input: BAPdfInput, photoMaxDim: number, photoQuality: number): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const logo = await getBaLogoDataUrl();
  const isLepas = input.jenis === 'PELEPASAN';
  const jenisTitleUpper = isLepas ? 'PELEPASAN' : 'PEMASANGAN';
  const jenisWord = isLepas ? 'Pelepasan' : 'Pemasangan';
  const sidesRaw = input.daftarSisi?.length ? input.daftarSisi : ['Kanan', 'Belakang', 'Kiri'];
  const sides: [string, string, string] = [
    sidesRaw[0] || 'Kanan',
    sidesRaw[1] || 'Belakang',
    sidesRaw[2] || 'Kiri',
  ];

  const jamMulai = formatJamWIB(input.waktuMulai);
  const jamSelesai = formatJamWIB(input.waktuSelesai);
  const waktuLabel = jamMulai
    ? jamSelesai && jamSelesai !== jamMulai
      ? `${jamMulai} WIB s/d ${jamSelesai} WIB`
      : `${jamMulai} WIB sampai selesai`
    : '-';

  // ====================== HALAMAN 1: BERITA ACARA LAPANGAN (MATCH CONTOH BA) ======================
  drawPageHeader(
    doc,
    logo,
    `BERITA ACARA ${jenisTitleUpper} BRANDING BUS`,
    `No. Order: ${input.noOrder} · Body: ${input.nomorBody} · Layanan Bisnis Transjakarta`,
    1,
    input.noOrder
  );

  // Judul tengah bergaris bawah
  drawCenteredUnderlinedTitle(doc, 'BERITA ACARA LAPANGAN', 39);

  // Blok metadata Hari/tanggal, Lokasi, Waktu, Agenda
  let y = 46;
  const metaRows: Array<[string, string, boolean]> = [
    ['Hari/tanggal', formatHariTanggalID(input.tanggal), false],
    ['Lokasi', input.depoPool || '-', false],
    ['Waktu', waktuLabel, false],
    ['Agenda', `${jenisWord} Branding Stiker Konten ${input.brand}`, true],
  ];
  doc.setFontSize(8.8);
  metaRows.forEach(([lbl, val, isBold]) => {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 41, 59);
    doc.text(lbl, 14, y);
    doc.text(':', 53, y);
    doc.setFont('helvetica', isBold ? 'bold' : 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(String(val).slice(0, 74), 56, y);
    y += 5.2;
  });

  // Kotak Utama URAIAN
  const boxX = 14;
  const boxW = 182;
  const boxTopY = y + 2;
  const boxBottomY = 258;
  doc.setDrawColor(30, 41, 59);
  doc.setLineWidth(0.35);
  doc.rect(boxX, boxTopY, boxW, boxBottomY - boxTopY);
  drawSectionBar(doc, boxX, boxTopY, boxW, 7, 'URAIAN', 'center');

  let uy = boxTopY + 13;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Telah dilakukan ${jenisWord} branding stiker pada unit bus, sebagai berikut:`, boxX + 3.5, uy);
  uy += 6.2;

  // Grid identitas 2 kolom
  const leftId: Array<[string, string, boolean]> = [
    ['Agency', input.agencyNama || '-', false],
    ['Brand', `${input.brand} (${input.mediaLabel})`, false],
    ['Operator', input.operatorNama || '-', false],
    ['No Bodi Bus', input.nomorBody || '-', true],
  ];
  const rightId: Array<[string, string, boolean]> = [
    ['PIC Mitra', input.namaMitra || '-', false],
    ['No. Order', input.noOrder || '-', false],
    ['Renops', input.ruteLabel || '-', false],
    ['Jenis Bus', input.jenisBusLabel || '-', false],
  ];

  leftId.forEach(([lbl, val, bold], idx) => {
    const ry = uy + idx * 5.4;
    doc.setFont('helvetica', 'bold');
    doc.text(lbl, boxX + 4.5, ry);
    doc.setFont('helvetica', 'normal');
    doc.text(':', boxX + 26, ry);
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.text(String(val).slice(0, 34), boxX + 29, ry);
  });

  rightId.forEach(([lbl, val, bold], idx) => {
    const ry = uy + idx * 5.4;
    doc.setFont('helvetica', 'bold');
    doc.text(lbl, boxX + 99, ry);
    doc.setFont('helvetica', 'normal');
    doc.text(':', boxX + 120, ry);
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.text(String(val).slice(0, 31), boxX + 123, ry);
  });

  uy += 25;
  doc.setFont('helvetica', 'normal');
  doc.text(`Sebelum dilakukan ${jenisWord} maka dilakukan ceklist unit bus bersama tim agency, sebagai berikut:`, boxX + 3.5, uy);
  uy += 3.5;

  // Pisahkan uraian manual (bila ada di input atau metadata checklistNote)
  const uraianMetaItem = input.checklistNote.find((n) => n.id === URAIAN_MANUAL_ID);
  const visibleChecklistNotes = input.checklistNote.filter((n) => n.id !== URAIAN_MANUAL_ID);
  const uraianManualText = String(input.uraianManual ?? uraianMetaItem?.teks ?? '').trim();

  // Tabel 3 kolom checklist kerusakan: Sisi Kanan | Sisi Belakang | Sisi Kiri
  const tblX = boxX + 3.5;
  const tblW = boxW - 7;
  const colW3 = tblW / 3;
  const tblHeadH = 6.5;
  const tblBodyH = uraianManualText ? 40 : 49;

  const groupedDmg: [ChecklistKerusakanItem[], ChecklistKerusakanItem[], ChecklistKerusakanItem[]] = [[], [], []];
  input.checklistKerusakan.forEach((item) => {
    const idx = bucketByThreeSides(item.sisi, sides);
    groupedDmg[idx].push(item);
  });

  sides.forEach((sisiName, idx) => {
    const cx = tblX + idx * colW3;
    doc.setDrawColor(30, 41, 59);
    doc.setLineWidth(0.3);
    doc.setFillColor(248, 250, 252);
    doc.rect(cx, uy, colW3, tblHeadH, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    const colHeader = sisiName.toLowerCase().startsWith('sisi ') ? sisiName : `Sisi ${sisiName}`;
    doc.text(colHeader, cx + colW3 / 2, uy + 4.4, { align: 'center' });

    doc.setFillColor(255, 255, 255);
    doc.rect(cx, uy + tblHeadH, colW3, tblBodyH);

    const items = groupedDmg[idx];
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.9);
    if (items.length === 0) {
      doc.setTextColor(148, 163, 184);
      doc.text('-', cx + 3, uy + tblHeadH + 5.5);
    } else {
      doc.setTextColor(30, 41, 59);
      let iy = uy + tblHeadH + 5;
      const maxDmgRows = uraianManualText ? 7 : 9;
      items.slice(0, maxDmgRows).forEach((row, rIdx) => {
        const line = `${rIdx + 1}. ${row.jenis_kerusakan}${row.keterangan ? ` (${row.keterangan})` : ''}`;
        const wrapped = doc.splitTextToSize(line, colW3 - 5);
        doc.text(wrapped[0], cx + 2.5, iy);
        iy += 4.8;
      });
    }
  });

  // Paragraf Uraian Manual (bila diisi petugas) + paragraf penutup
  let cy = uy + tblHeadH + tblBodyH + 5.2;
  if (uraianManualText) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.9);
    doc.setTextColor(15, 72, 128);
    doc.text('Uraian Tambahan:', boxX + 3.5, cy);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.9);
    doc.setTextColor(30, 41, 59);
    const wrappedUraian = doc.splitTextToSize(uraianManualText, boxW - 36);
    doc.text(wrappedUraian.slice(0, 3), boxX + 29.5, cy);
    cy += Math.min(3, wrappedUraian.length) * 3.8 + 2.2;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  doc.text(
    isLepas
      ? 'Pelepasan branding stiker bus telah selesai dengan baik dan rapi sesuai ketentuan.'
      : 'Branding stiker bus telah selesai dan stiker Terpasang dengan baik dan rapi sesuai ketentuan.',
    boxX + 3.5,
    cy
  );
  cy += 4.3;
  doc.text(
    'Demikian laporan ini dibuat untuk diketahui pimpinan. Atas kerja sama yang baik diucapkan terima kasih.',
    boxX + 3.5,
    cy
  );

  // Blok NOTE:
  cy += 5.8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text('NOTE:', boxX + 3.5, cy);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  const noteLines = visibleChecklistNotes.map((n) => {
    const suffix =
      n.hasil === 'TIDAK'
        ? ` [TIDAK${n.catatan ? `: ${n.catatan}` : ''}]`
        : n.hasil === 'NA'
          ? ` [N/A]`
          : n.catatan
            ? ` (${n.catatan})`
            : '';
    return `- ${n.teks}${suffix}`;
  });
  if (jamMulai) {
    noteLines.push(
      `- Mulai kegiatan ${formatHariTglPendek(input.waktuMulai)} jam: ${jamMulai} wib s/d ${jamSelesai && jamSelesai !== jamMulai ? `${jamSelesai} wib` : 'selesai'}`
    );
  }
  const sigTopY = boxBottomY - 46;
  const maxNoteLines = Math.max(1, Math.floor((sigTopY - cy - 2) / 3.9));
  noteLines.slice(0, maxNoteLines).forEach((line, idx) => {
    doc.text(line.slice(0, 96), boxX + 19, cy + idx * 3.9);
  });

  // Tabel 3 Tanda Tangan di bagian bawah kotak URAIAN (persis gaya contoh BA)
  const sigW = (boxW - 7) / 3;
  const sigHeadH = 6.2;
  const sigBodyH = 36;
  const sigSlots = [
    {
      header: 'Petugas Layanan Bisnis',
      line1: ['Nama:', input.petugasNama || '-'],
      line2: ['NIK:', input.petugasNik || '-'],
      line3: ['Bidang:', input.petugasBidang || 'Layanan Bisnis'],
      img: input.ttdPetugas,
    },
    {
      header: 'Mitra / Agency',
      line1: ['Nama:', input.namaMitra || '-'],
      line2: ['Mitra:', input.agencyNama || '-'],
      line3: ['Bidang:', input.bidangMitra || 'PIC Mitra / Agency'],
      img: input.ttdMitra,
    },
    {
      header: 'K3 / Evdal',
      line1: ['Nama:', input.namaK3 || '-'],
      line2: ['NIK:', input.nikK3 || '-'],
      line3: ['Bidang:', 'K3 / Evdal'],
      img: input.ttdK3,
    },
  ];

  sigSlots.forEach((slot, idx) => {
    const sx = tblX + idx * sigW;
    drawSectionBar(doc, sx, sigTopY, sigW, sigHeadH, slot.header, 'center');
    doc.setDrawColor(30, 41, 59);
    doc.setLineWidth(0.3);
    doc.rect(sx, sigTopY + sigHeadH, sigW, sigBodyH);

    doc.setFontSize(7.6);
    doc.setTextColor(30, 41, 59);
    const lines = [slot.line1, slot.line2, slot.line3];
    lines.forEach(([k, v], li) => {
      const ly = sigTopY + sigHeadH + 4.8 + li * 4.1;
      doc.setFont('helvetica', 'normal');
      doc.text(k, sx + 2.2, ly);
      doc.setFont('helvetica', li === 0 ? 'bold' : 'normal');
      doc.text(String(v).slice(0, 26), sx + 14.5, ly);
    });
    doc.setFont('helvetica', 'normal');
    doc.text('Paraf :', sx + 2.2, sigTopY + sigHeadH + 17.5);

    if (slot.img && slot.img.startsWith('data:image/')) {
      try {
        doc.addImage(slot.img, 'PNG', sx + 10, sigTopY + sigHeadH + 18.5, sigW - 20, 15.5);
      } catch {
        // skip
      }
    }
  });

  // Catatan / Informasi Lain di luar bawah kotak URAIAN
  let fy = boxBottomY + 5.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Catatan / Informasi Lain:', boxX, fy);
  fy += 3.8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(100, 116, 139);
  input.catatanStandar.slice(0, 5).forEach((note, idx) => {
    const wrapped = doc.splitTextToSize(`${idx + 1}. ${note}`, 160);
    doc.text(wrapped[0], boxX + 20, fy);
    fy += 3.5;
  });

  // ====================== HALAMAN 2: LAMPIRAN FOTO KONDISI BUS (#1, #2, #3) ======================
  doc.addPage('a4', 'portrait');
  drawPageHeader(
    doc,
    logo,
    `LAMPIRAN FOTO KONDISI BUS — ${jenisTitleUpper}`,
    `No. Order: ${input.noOrder} · Body: ${input.nomorBody} · Brand: ${input.brand}`,
    2,
    input.noOrder
  );

  drawCenteredUnderlinedTitle(
    doc,
    'BERITA ACARA LAPANGAN',
    39,
    `Lampiran Foto Kondisi Bus · ${jenisWord} ${input.brand}`
  );

  const damageOrProcess = input.photos.filter((p) => {
    const kat = String(p.kategori || '').toUpperCase();
    return kat === 'KERUSAKAN' || kat === 'PROSES' || kat.includes('KONDISI');
  });
  // Kelompokkan ke 3 kotak berdasarkan tag #1/#2/#3 atau nama sisi; bila tidak ada yang cocok, bagi merata
  const kondisiBuckets: [BAPdfPhoto[], BAPdfPhoto[], BAPdfPhoto[]] = [[], [], []];
  const anyMatchesBucket = damageOrProcess.some((p) => {
    const l = String(p.sisi || '').toLowerCase();
    return (
      l.includes('#1') || l.includes('#2') || l.includes('#3') ||
      l.includes('kondisi 1') || l.includes('kondisi 2') || l.includes('kondisi 3') ||
      l.includes('kanan') || l.includes('belakang') || l.includes('kiri') ||
      l.includes(sides[0].toLowerCase()) || l.includes(sides[1].toLowerCase()) || l.includes(sides[2].toLowerCase())
    );
  });
  if (anyMatchesBucket) {
    damageOrProcess.forEach((p) => {
      kondisiBuckets[bucketByThreeSides(p.sisi, sides)].push(p);
    });
  } else {
    damageOrProcess.forEach((p, idx) => {
      kondisiBuckets[idx % 3].push(p);
    });
  }

  const p2StartY = 50;
  const p2BoxH = 71;
  const p2Gap = 6;
  for (let i = 0; i < 3; i++) {
    const by = p2StartY + i * (p2BoxH + p2Gap);
    const sideHint = sides[i] ? ` — ${sides[i]}` : '';
    const countHint = kondisiBuckets[i].length > 0 ? ` (${kondisiBuckets[i].length} foto)` : '';
    drawSectionBar(doc, boxX, by, boxW, 7, `Lampiran Foto Kondisi Bus #${i + 1}${sideHint}${countHint}`, 'left');
    doc.setDrawColor(30, 41, 59);
    doc.setLineWidth(0.3);
    doc.rect(boxX, by + 7, boxW, p2BoxH - 7);
    await drawPhotosGridBox(doc, kondisiBuckets[i], boxX, by + 7, boxW, p2BoxH - 7, photoMaxDim, photoQuality);
  }

  // ====================== HALAMAN 3: LAMPIRAN FOTO BEFORE & AFTER ======================
  doc.addPage('a4', 'portrait');
  drawPageHeader(
    doc,
    logo,
    `LAMPIRAN BEFORE & AFTER — ${jenisTitleUpper}`,
    `No. Order: ${input.noOrder} · Body: ${input.nomorBody} · Brand: ${input.brand}`,
    3,
    input.noOrder
  );

  drawCenteredUnderlinedTitle(
    doc,
    'BERITA ACARA LAPANGAN',
    39,
    `Lampiran Dokumentasi Foto Before & After · ${jenisWord} ${input.brand}`
  );

  const beforePhotos = input.photos.filter((p) => String(p.kategori || '').toUpperCase() === 'SEBELUM');
  const afterPhotos = input.photos.filter((p) => {
    const kat = String(p.kategori || '').toUpperCase();
    return kat === 'SESUDAH' || kat === 'KOLASE';
  });

  const p3Box1Y = 50;
  const p3BoxH = 108;
  const p3Gap = 7;

  // Box 1: FOTO BEFORE (timestamp tertanam langsung di masing-masing foto, tanpa overlay global di BA)
  drawSectionBar(doc, boxX, p3Box1Y, boxW, 7, `1. FOTO BEFORE (Kondisi Awal Sebelum ${jenisWord})`, 'left');
  doc.setDrawColor(30, 41, 59);
  doc.setLineWidth(0.3);
  doc.rect(boxX, p3Box1Y + 7, boxW, p3BoxH - 7);
  await drawPhotosGridBox(doc, beforePhotos, boxX, p3Box1Y + 7, boxW, p3BoxH - 7, photoMaxDim, photoQuality);

  // Box 2: FOTO AFTER (timestamp tertanam langsung di masing-masing foto, tanpa overlay global di BA)
  const p3Box2Y = p3Box1Y + p3BoxH + p3Gap;
  drawSectionBar(doc, boxX, p3Box2Y, boxW, 7, `2. FOTO AFTER (Hasil Akhir Setelah ${jenisWord})`, 'left');
  doc.setDrawColor(30, 41, 59);
  doc.setLineWidth(0.3);
  doc.rect(boxX, p3Box2Y + 7, boxW, p3BoxH - 7);
  await drawPhotosGridBox(doc, afterPhotos, boxX, p3Box2Y + 7, boxW, p3BoxH - 7, photoMaxDim, photoQuality);

  // Keterangan lokasi saja (tanpa timestamp global dan tanpa GPS)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.0);
  doc.setTextColor(71, 85, 105);
  doc.text(`Lokasi: ${input.depoPool || '-'}`, boxX, 279);

  return doc;
}

/** Generate PDF Berita Acara A4 (3 halaman), target <= 750 KB, batas keras <= 1 MB. */
export async function generateBeritaAcaraPdf(
  input: BAPdfInput
): Promise<{ dataUrl: string; sizeKb: number }> {
  const targetKb = input.targetKb || 750;
  const attempts: Array<{ dim: number; q: number }> = [
    { dim: 800, q: 0.72 },
    { dim: 680, q: 0.58 },
    { dim: 560, q: 0.45 },
    { dim: 460, q: 0.36 },
  ];

  let lastUrl = '';
  let lastKb = 0;

  for (const step of attempts) {
    const doc = await buildDoc(input, step.dim, step.q);
    const dataUrl = doc.output('datauristring');
    const kb = Math.round(estimateDataUrlBytes(dataUrl) / 1024);
    lastUrl = dataUrl;
    lastKb = kb;
    if (kb <= targetKb || (kb <= 1024 && step.dim <= 680)) {
      return { dataUrl, sizeKb: kb };
    }
  }

  return { dataUrl: lastUrl, sizeKb: lastKb };
}
