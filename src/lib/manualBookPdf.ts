import { jsPDF } from 'jspdf';
import { APP_META } from '../config';
import type { UserRole } from '../types';
import { loadImageFromDataUrl } from './imageProcessor';
import {
  ACCESS_MATRIX,
  MANUAL_SECTIONS,
  STATUS_DICTIONARY,
  TROUBLESHOOTING_ITEMS,
  WORKFLOW_STAGES,
  type ManualRoleSection,
  type ManualTabId,
} from './manualBook';
import { formatTanggalID } from './utils';

async function loadLogoPngDataUrl(): Promise<string | null> {
  try {
    const img = await loadImageFromDataUrl(APP_META.baLogoUrl);
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 300;
    canvas.height = img.naturalHeight || 110;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export interface ExportManualPdfOptions {
  scope: 'ACTIVE_ROLE' | 'ALL_ALLOWED';
  role: UserRole;
  activeTab: ManualTabId;
}

export async function exportManualBookPdf({
  scope,
  role,
  activeTab,
}: ExportManualPdfOptions): Promise<string> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 15;
  const usableW = pageW - marginX * 2;
  const bottomLimit = pageH - 16;

  const logo = await loadLogoPngDataUrl();
  const printedAt = formatTanggalID(new Date().toISOString(), true);

  let pageNo = 1;
  let y = 26;

  const drawHeaderFooter = (subtitle: string) => {
    doc.setFillColor(15, 72, 128);
    doc.rect(0, 0, pageW, 4, 'F');
    doc.setFillColor(244, 121, 32);
    doc.rect(pageW - 56, 0, 56, 4, 'F');

    let tx = marginX;
    if (logo) {
      try {
        doc.addImage(logo, 'PNG', marginX, 7, 25, 9);
        tx = marginX + 29;
      } catch {
        tx = marginX;
      }
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 72, 128);
    doc.text(`Manual Book — ${APP_META.shortName}`, tx, 11.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(`${subtitle} · Dicetak ${printedAt}`, tx, 15.8);

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(marginX, 19.5, pageW - marginX, 19.5);

    doc.setFontSize(7.2);
    doc.setTextColor(148, 163, 184);
    doc.text(`${APP_META.organization} · Halaman ${pageNo}`, pageW - marginX, pageH - 7, { align: 'right' });
    doc.text('Panduan Operasional Aplikasi', marginX, pageH - 7);
  };

  const subtitle =
    scope === 'ALL_ALLOWED'
      ? role === 'PETUGAS'
        ? 'Panduan Petugas Lapangan'
        : 'Panduan Lengkap Semua Role'
      : `Panduan ${activeTab === 'umum' ? 'Dasar & Alur' : activeTab === 'status' ? 'Kamus Status' : activeTab === 'bantuan' ? 'Troubleshooting' : `Role ${activeTab}`}`;

  const ensureSpace = (needed: number) => {
    if (y + needed <= bottomLimit) return;
    doc.addPage('a4', 'portrait');
    pageNo += 1;
    drawHeaderFooter(subtitle);
    y = 26;
  };

  const writeWrapped = (
    text: string,
    x: number,
    width: number,
    fontSize: number,
    color: [number, number, number] = [51, 65, 85],
    style: 'normal' | 'bold' | 'italic' = 'normal',
    lineHeight = 4.2
  ) => {
    doc.setFont('helvetica', style);
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(text, width) as string[];
    for (const line of lines) {
      ensureSpace(lineHeight + 1);
      doc.text(line, x, y);
      y += lineHeight;
    }
  };

  const drawSectionHeading = (title: string, badge?: string) => {
    ensureSpace(14);
    y += 2;
    doc.setFillColor(235, 243, 250);
    doc.setDrawColor(180, 206, 232);
    doc.setLineWidth(0.25);
    doc.rect(marginX, y - 5, usableW, 8.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(9, 46, 87);
    doc.text(title, marginX + 3, y + 0.6);

    if (badge) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(0, 94, 168);
      doc.text(badge, pageW - marginX - 3, y + 0.6, { align: 'right' });
    }
    y += 8.5;
  };

  const renderRoleSection = (section: ManualRoleSection) => {
    drawSectionHeading(section.title, section.badge);
    writeWrapped(section.description, marginX, usableW, 8.5, [71, 85, 105], 'italic', 4.1);
    y += 2;

    for (let i = 0; i < section.groups.length; i++) {
      const group = section.groups[i];
      ensureSpace(16);
      const heading = group.menu
        ? `${i + 1}. ${group.title}  [${group.menu}]`
        : `${i + 1}. ${group.title}`;
      writeWrapped(heading, marginX, usableW, 9.5, [15, 23, 42], 'bold', 4.6);
      writeWrapped(group.summary, marginX + 2, usableW - 2, 8, [71, 85, 105], 'normal', 3.9);
      y += 0.8;

      group.steps.forEach((step, idx) => {
        writeWrapped(`${idx + 1}) ${step}`, marginX + 4, usableW - 4, 8.2, [30, 41, 59], 'normal', 4.0);
      });

      if (group.note) {
        y += 1;
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.8);
        const noteLines = doc.splitTextToSize(`Catatan: ${group.note}`, usableW - 6) as string[];
        const boxH = noteLines.length * 3.7 + 3.8;
        ensureSpace(boxH + 2);
        doc.setFillColor(255, 247, 237);
        doc.setDrawColor(253, 186, 116);
        doc.rect(marginX + 2, y - 3.2, usableW - 2, boxH, 'FD');
        doc.setTextColor(154, 52, 18);
        for (const line of noteLines) {
          doc.text(line, marginX + 4, y + 0.1);
          y += 3.7;
        }
        y += 1.6;
      }
      y += 3;
    }
  };

  drawHeaderFooter(subtitle);

  // Pilih bagian yang akan diekspor
  const sectionsToRender: ManualRoleSection[] = [];
  if (scope === 'ALL_ALLOWED') {
    const order: ManualTabId[] =
      role === 'PETUGAS'
        ? ['umum', 'PETUGAS']
        : role === 'KOORDINATOR'
        ? ['umum', 'KOORDINATOR', 'PETUGAS']
        : ['umum', 'ADMIN', 'KOORDINATOR', 'PETUGAS'];
    for (const id of order) {
      const sec = MANUAL_SECTIONS.find((s) => s.id === id);
      if (sec) sectionsToRender.push(sec);
    }
  } else {
    const sec = MANUAL_SECTIONS.find((s) => s.id === activeTab);
    if (sec) sectionsToRender.push(sec);
  }

  // Ringkasan Alur & Matriks Hak Akses jika mencakup Panduan Dasar / Semua Role
  if (scope === 'ALL_ALLOWED' || activeTab === 'umum') {
    drawSectionHeading('Alur Proses Bisnis End-to-End', '8 Tahap');
    for (const st of WORKFLOW_STAGES) {
      ensureSpace(10);
      writeWrapped(
        `${st.step}. ${st.title} (${st.actor}) — ${st.detail}`,
        marginX + 1,
        usableW - 1,
        8.2,
        [30, 41, 59],
        'normal',
        4.0
      );
    }
    y += 3;

    if (role !== 'PETUGAS') {
      drawSectionHeading('Matriks Hak Akses Menu per Role');
      const cols = [58, 40, 42, 40];
      const headers = ['Menu / Modul', 'Admin', 'Koordinator', 'Petugas'];
      ensureSpace(10);
      doc.setFillColor(221, 232, 244);
      doc.rect(marginX, y - 4, usableW, 6.2, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(15, 23, 42);
      let cx = marginX + 2;
      headers.forEach((h, idx) => {
        doc.text(h, cx, y + 0.3);
        cx += cols[idx];
      });
      y += 6.2;

      ACCESS_MATRIX.forEach((row, rIdx) => {
        ensureSpace(6);
        if (rIdx % 2 === 1) {
          doc.setFillColor(248, 250, 252);
          doc.rect(marginX, y - 3.6, usableW, 5.4, 'F');
        }
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.4);
        doc.setTextColor(30, 41, 59);
        let rx = marginX + 2;
        [row.menu, row.admin, row.koordinator, row.petugas].forEach((val, idx) => {
          doc.text(val, rx, y);
          rx += cols[idx];
        });
        y += 5.4;
      });
      y += 4;
    }
  }

  // Render bagian panduan role
  for (const sec of sectionsToRender) {
    renderRoleSection(sec);
  }

  // Render Kamus Status
  if (scope === 'ALL_ALLOWED' || activeTab === 'status') {
    drawSectionHeading('Kamus Status Penting');
    for (const grp of STATUS_DICTIONARY) {
      ensureSpace(10);
      writeWrapped(grp.title, marginX, usableW, 9, [15, 23, 42], 'bold', 4.4);
      for (const item of grp.items) {
        writeWrapped(`• ${item.code}: ${item.meaning}`, marginX + 2, usableW - 2, 7.9, [51, 65, 85], 'normal', 3.9);
      }
      y += 2;
    }
  }

  // Render Troubleshooting
  if (scope === 'ALL_ALLOWED' || activeTab === 'bantuan') {
    drawSectionHeading('Panduan Kendala Umum (Troubleshooting)');
    for (const t of TROUBLESHOOTING_ITEMS) {
      ensureSpace(10);
      writeWrapped(`• ${t.issue}`, marginX + 1, usableW - 1, 8.3, [15, 23, 42], 'bold', 4.0);
      writeWrapped(`  Solusi: ${t.solution}`, marginX + 3, usableW - 3, 8, [51, 65, 85], 'normal', 3.9);
      y += 1.2;
    }
  }

  const slug =
    scope === 'ALL_ALLOWED'
      ? role === 'PETUGAS'
        ? 'petugas'
        : 'lengkap'
      : activeTab.toLowerCase();
  const filename = `manual_book_branding_armada_${slug}.pdf`;
  doc.save(filename);
  return filename;
}
