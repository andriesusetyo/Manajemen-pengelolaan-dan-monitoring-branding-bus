import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { APP_META } from '../config';
import { getMatriksCellCode, type MatriksHarianResult } from './tayangCalc';
import { sanitizeSpreadsheetCell } from './utils';

const MONTH_ID_LONG = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export function formatBulanID(ym: string): string {
  const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return ym || '-';
  const idx = Number(m[2]) - 1;
  return `${MONTH_ID_LONG[idx] || m[2]} ${m[1]}`;
}

/** Ekspor Matriks Harian Tayang (kolom 1..31 + rincian rute berbeda) ke Excel (.xlsx). */
export function exportMatriksExcel(matriks: MatriksHarianResult) {
  const headers = [
    'No. Body',
    'Brand',
    'Order',
    'Agency',
    'Operator',
    'Media',
    'Rute Order',
    ...matriks.days.map((d) => String(d)),
    'V',
    'T',
    'RB',
    'X',
    'D',
  ];

  const dataRows = matriks.rows.map((r) => [
    sanitizeSpreadsheetCell(r.nomorBody),
    sanitizeSpreadsheetCell(r.brand),
    sanitizeSpreadsheetCell(r.noOrder),
    sanitizeSpreadsheetCell(r.agencyNama),
    sanitizeSpreadsheetCell(r.operatorNama),
    sanitizeSpreadsheetCell(r.mediaNama),
    sanitizeSpreadsheetCell(r.kodeRuteOrder),
    ...matriks.days.map((d) => sanitizeSpreadsheetCell(getMatriksCellCode(r.cells[d], true))),
    r.countVerified,
    r.countHeld,
    r.countRuteBerbeda,
    r.countTidakMuncul,
    r.countDraft,
  ]);

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    [`Matriks Harian Hasil Verifikasi Tayang — ${formatBulanID(matriks.bulan)}`],
    ['Keterangan: V = Terverifikasi, V* = Terverifikasi (ada catatan anomali), T = Ditahan, RB = Rute Berbeda (kode rute dicantumkan), HR = Hanya Realisasi, X = Tidak Muncul, D = Draft Normal'],
    [],
    headers,
    ...dataRows,
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Matriks Harian');

  if (matriks.ruteBerbedaList.length > 0) {
    const rbRows = matriks.ruteBerbedaList.map((item) => [
      item.tanggal,
      sanitizeSpreadsheetCell(item.nomorBody),
      sanitizeSpreadsheetCell(item.brand),
      sanitizeSpreadsheetCell(item.ruteOrder),
      sanitizeSpreadsheetCell(item.ruteLain),
      item.status,
    ]);
    const wsRb = XLSX.utils.aoa_to_sheet([
      ['Tanggal', 'No. Body', 'Brand', 'Rute Order', 'Rute Ditemukan (Berbeda)', 'Status'],
      ...rbRows,
    ]);
    XLSX.utils.book_append_sheet(wb, wsRb, 'Rincian Rute Berbeda');
  }

  XLSX.writeFile(wb, `Matriks_Harian_Tayang_${matriks.bulan}.xlsx`);
}

/** Ekspor Matriks Harian Tayang ke PDF Landscape A4 lengkap dengan legenda & rincian rute berbeda. */
export function exportMatriksPdf(matriks: MatriksHarianResult) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = 297;
  const pageH = 210;
  const marginX = 8;
  const usableW = pageW - marginX * 2;

  const drawHeader = () => {
    doc.setFillColor(11, 58, 110);
    doc.rect(marginX, 8, usableW, 13, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(`MATRIKS HARIAN VERIFIKASI TAYANG — ${formatBulanID(matriks.bulan).toUpperCase()}`, marginX + 4, 14.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(`${APP_META.shortName} · Unit: ${matriks.totals.units} · V: ${matriks.totals.verified} · T: ${matriks.totals.held} · RB: ${matriks.totals.ruteBerbeda} · X: ${matriks.totals.tidakMuncul}`, marginX + 4, 19);
    doc.setTextColor(15, 23, 42);
  };

  const infoColsW = 54; // No.Body + Brand + Rute
  const statColW = 6.5; // V, T, RB, X, D
  const totalStatW = statColW * 5;
  const dayColW = (usableW - infoColsW - totalStatW) / matriks.days.length;

  const drawTableHeader = (y: number) => {
    doc.setFillColor(241, 245, 249);
    doc.rect(marginX, y, usableW, 7, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.rect(marginX, y, usableW, 7);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(30, 41, 59);
    doc.text('No. Body / Brand / Rute', marginX + 1.5, y + 4.5);

    let x = marginX + infoColsW;
    for (const d of matriks.days) {
      if (matriks.weekendDays.has(d)) {
        doc.setFillColor(226, 232, 240);
        doc.rect(x, y, dayColW, 7, 'F');
      }
      doc.rect(x, y, dayColW, 7);
      doc.text(String(d), x + dayColW / 2, y + 4.5, { align: 'center' });
      x += dayColW;
    }

    for (const lbl of ['V', 'T', 'RB', 'X', 'D']) {
      doc.rect(x, y, statColW, 7);
      doc.text(lbl, x + statColW / 2, y + 4.5, { align: 'center' });
      x += statColW;
    }
    return y + 7;
  };

  drawHeader();
  let y = drawTableHeader(24);
  const rowH = 8;

  for (const r of matriks.rows) {
    if (y + rowH > pageH - 18) {
      doc.addPage();
      drawHeader();
      y = drawTableHeader(24);
    }

    doc.setDrawColor(226, 232, 240);
    doc.rect(marginX, y, infoColsW, rowH);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.3);
    doc.text(`${r.nomorBody} · Rute ${r.kodeRuteOrder}`, marginX + 1.5, y + 3.4);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.5);
    doc.setTextColor(71, 85, 105);
    doc.text(doc.splitTextToSize(`${r.brand} (${r.noOrder})`, infoColsW - 3)[0] || '', marginX + 1.5, y + 6.4);

    let x = marginX + infoColsW;
    for (const d of matriks.days) {
      const cell = r.cells[d];
      let bg: [number, number, number] = matriks.weekendDays.has(d) ? [248, 250, 252] : [255, 255, 255];
      let fg: [number, number, number] = [148, 163, 184];
      const code = getMatriksCellCode(cell, false);

      if (cell) {
        if (cell.status === 'TERVERIFIKASI') {
          bg = cell.anomali === 'NORMAL' ? [209, 250, 229] : [204, 251, 241];
          fg = [6, 95, 70];
        } else if (cell.status === 'DITAHAN') {
          bg = [254, 226, 226];
          fg = [153, 27, 27];
        } else if (cell.anomali === 'RUTE_BERBEDA') {
          bg = [254, 243, 199];
          fg = [146, 64, 14];
        } else if (cell.anomali === 'HANYA_REALISASI') {
          bg = [224, 242, 254];
          fg = [7, 89, 133];
        } else if (cell.anomali === 'TIDAK_MUNCUL') {
          bg = [255, 228, 230];
          fg = [159, 18, 57];
        } else {
          bg = [241, 245, 249];
          fg = [51, 65, 85];
        }
      }

      doc.setFillColor(bg[0], bg[1], bg[2]);
      doc.rect(x, y, dayColW, rowH, 'FD');
      if (code) {
        doc.setTextColor(fg[0], fg[1], fg[2]);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.5);
        doc.text(code, x + dayColW / 2, y + (cell?.anomali === 'RUTE_BERBEDA' && cell.rute_lain ? 3.5 : 4.8), {
          align: 'center',
        });
        if (cell?.anomali === 'RUTE_BERBEDA' && cell.rute_lain) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(4.1);
          doc.text(cell.rute_lain.slice(0, 5), x + dayColW / 2, y + 6.5, { align: 'center' });
        }
      }
      x += dayColW;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6);
    doc.setTextColor(15, 23, 42);
    const statVals = [r.countVerified, r.countHeld, r.countRuteBerbeda, r.countTidakMuncul, r.countDraft];
    for (const v of statVals) {
      doc.rect(x, y, statColW, rowH);
      doc.text(String(v), x + statColW / 2, y + 4.8, { align: 'center' });
      x += statColW;
    }
    y += rowH;
  }

  // Legenda ringkas
  y += 4;
  if (y > pageH - 16) {
    doc.addPage();
    drawHeader();
    y = 26;
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Legenda: V = Terverifikasi Normal · V* = Terverifikasi dgn Anomali · T = Ditahan · RB = Rute Berbeda (lihat rincian di bawah) · HR = Hanya Realisasi · X = Tidak Muncul · D = Draft Normal',
    marginX,
    y + 2
  );

  // Rincian kode rute berbeda
  if (matriks.ruteBerbedaList.length > 0) {
    y += 7;
    if (y > pageH - 22) {
      doc.addPage();
      drawHeader();
      y = 26;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(146, 64, 14);
    doc.text(`Rincian Rute Berbeda (${matriks.ruteBerbedaList.length} temuan):`, marginX, y);
    y += 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.3);
    doc.setTextColor(30, 41, 59);
    for (const item of matriks.ruteBerbedaList) {
      if (y > pageH - 10) {
        doc.addPage();
        drawHeader();
        y = 26;
      }
      doc.text(
        `- ${item.tanggal} | ${item.nomorBody} (${item.brand}) | Rute Order: ${item.ruteOrder} -> Ditemukan di rute: ${item.ruteLain} [${item.status}]`,
        marginX + 2,
        y
      );
      y += 3.6;
    }
  }

  doc.save(`Matriks_Harian_Tayang_${matriks.bulan}.pdf`);
}
