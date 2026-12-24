import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { APP_META } from '../config';
import type { BootstrapData } from '../types';
import { calcAvailability, UNIT_STATUS_LABEL } from './availability';
import { downscaleDataUrl, loadImageFromDataUrl } from './imageProcessor';
import { buildUnitProgressList, formatAnomaliText } from './tayangCalc';
import { formatTanggalID, sanitizeSpreadsheetCell } from './utils';

export type ReportId =
  | 'agency_order'
  | 'rincian_harian'
  | 'rekap_bulanan'
  | 'okupansi_media'
  | 'arsip_ba'
  | 'anomali_tahan'
  | 'evaluasi_operator';

export interface ReportFilter {
  orderId: string;
  operatorId: string;
  bulan: string; // YYYY-MM
  tglMulai: string; // YYYY-MM-DD
  tglSelesai: string; // YYYY-MM-DD
}

export interface ReportDef {
  id: ReportId;
  title: string;
  description: string;
  category: 'Agency' | 'Internal' | 'Operator';
}

export const REPORT_DEFS: ReportDef[] = [
  {
    id: 'agency_order',
    title: '1. Laporan Tayang Agency per Order',
    description: 'Ringkasan capaian tayang per bus/brand untuk dikirim ke agency, lengkap dengan lampiran foto Before–After.',
    category: 'Agency',
  },
  {
    id: 'rincian_harian',
    title: '2. Rincian Harian Tayang',
    description: 'Detail operasional harian setiap unit media (sumber data, trip, durasi jadwal, anomali, dan status verifikasi).',
    category: 'Internal',
  },
  {
    id: 'rekap_bulanan',
    title: '3. Rekap Bulanan Tayang',
    description: 'Akumulasi hari tayang terverifikasi, hari ditahan, dan hari tidak muncul per bus dalam bulan terpilih.',
    category: 'Internal',
  },
  {
    id: 'okupansi_media',
    title: '4. Okupansi Media & Kuota Renop',
    description: 'Perbandingan kuota Renop, unit terisi, dan sisa slot tersedia per rute, tipe bus, dan jenis media.',
    category: 'Internal',
  },
  {
    id: 'arsip_ba',
    title: '5. Arsip Berita Acara',
    description: 'Daftar lengkap BA pemasangan dan pelepasan beserta status persetujuan, depo, mitra, dan jumlah foto.',
    category: 'Internal',
  },
  {
    id: 'anomali_tahan',
    title: '6. Daftar Anomali & Tahan Tayang',
    description: 'Seluruh baris harian beranomali atau yang ditahan koordinator beserta alasan dan catatan.',
    category: 'Internal',
  },
  {
    id: 'evaluasi_operator',
    title: '7. Evaluasi per Operator',
    description: 'Rekap kunjungan gagal, penggantian bus aktif, hari tidak muncul, dan rute berbeda untuk evaluasi operator.',
    category: 'Operator',
  },
];

export interface ReportTableResult {
  title: string;
  subtitle: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  filenameBase: string;
}

function formatJamFromMenit(menit: number): string {
  if (!menit || menit <= 0) return '0j';
  const j = Math.floor(menit / 60);
  const m = menit % 60;
  return m > 0 ? `${j}j ${m}m` : `${j}j`;
}

export function buildReportTable(
  reportId: ReportId,
  data: BootstrapData,
  filter: ReportFilter
): ReportTableResult {
  const { master, orders, barisOrders, unitMedia, tugas, kunjunganGagal, beritaAcara, foto } = data;
  const tayangHarian = data.tayangHarian || [];
  const penggantian = data.penggantian || [];

  const orderMap = new Map(orders.map((o) => [o.id, o]));
  const boMap = new Map(barisOrders.map((b) => [b.id, b]));
  const armadaMap = new Map(master.Armada.map((a) => [a.id, a]));
  const jbMap = new Map(master.JenisBus.map((j) => [j.id, j]));
  const opMap = new Map(master.Operator.map((o) => [o.id, o.nama]));
  const ruteMap = new Map(master.Rute.map((r) => [r.id, r]));
  const mediaMap = new Map(master.Media.map((m) => [m.id, m.nama]));
  const depoMap = new Map(master.DepoPool.map((d) => [d.id, d.nama]));
  const alasanMap = new Map(master.AlasanPerubahan.map((a) => [a.id, a.nama]));
  const agencyMap = new Map(master.Agency.map((a) => [a.id, a.nama]));
  const umMap = new Map(unitMedia.map((u) => [u.id, u]));

  const operatorNameFilter = filter.operatorId ? opMap.get(filter.operatorId) || '' : '';

  const inDateRange = (dt: string) => {
    const d = String(dt || '').slice(0, 10);
    if (filter.tglMulai && d < filter.tglMulai) return false;
    if (filter.tglSelesai && d > filter.tglSelesai) return false;
    return true;
  };

  if (reportId === 'agency_order') {
    const list = buildUnitProgressList(data).filter((p) => {
      if (filter.orderId) {
        const bo = boMap.get(p.unit.baris_order_id);
        if (!bo || bo.order_id !== filter.orderId) return false;
      }
      if (operatorNameFilter && p.operatorNama !== operatorNameFilter) return false;
      return true;
    });
    const ordLabel = filter.orderId ? orderMap.get(filter.orderId)?.no_order || '-' : 'Semua Order';
    return {
      title: 'Laporan Tayang Agency per Order',
      subtitle: `Order: ${ordLabel}${operatorNameFilter ? ` · Operator: ${operatorNameFilter}` : ''}`,
      headers: ['No. Order', 'Agency', 'Brand', 'No. Body', 'Rute', 'Media', 'Mulai Tayang', 'Terverifikasi', 'Target', '%', 'Status'],
      rows: list.map((p) => [
        p.noOrder,
        p.agencyNama,
        p.brand,
        p.nomorBody,
        p.ruteLabel,
        p.mediaNama,
        p.unit.tanggal_mulai_tayang ? formatTanggalID(p.unit.tanggal_mulai_tayang) : '-',
        p.verifiedDays,
        p.target ?? 'Periode',
        p.target ? `${p.percent}%` : '-',
        UNIT_STATUS_LABEL[p.unit.status],
      ]),
      filenameBase: `Laporan_Agency_${ordLabel.replace(/[^A-Za-z0-9-]/g, '_')}`,
    };
  }

  if (reportId === 'rincian_harian') {
    const rows = tayangHarian
      .filter((t) => t.aktif && inDateRange(t.tanggal))
      .filter((t) => {
        const um = umMap.get(t.unit_media_id);
        const bo = um ? boMap.get(um.baris_order_id) : undefined;
        if (filter.orderId && bo?.order_id !== filter.orderId) return false;
        if (filter.operatorId) {
          const bus = um ? armadaMap.get(um.armada_id) : undefined;
          const jb = bus ? jbMap.get(bus.jenis_bus_id) : undefined;
          if (jb?.operator_id !== filter.operatorId) return false;
        }
        return true;
      })
      .sort((a, b) => String(b.tanggal ?? '').localeCompare(String(a.tanggal ?? '')));

    return {
      title: 'Rincian Harian Tayang',
      subtitle: `Periode: ${filter.tglMulai || 'Awal'} s/d ${filter.tglSelesai || 'Sekarang'}`,
      headers: ['Tanggal', 'No. Body', 'Brand', 'Rute', 'Sumber', 'Trip', 'Durasi', 'Rute Lain', 'Anomali', 'Status'],
      rows: rows.map((t) => {
        const um = umMap.get(t.unit_media_id);
        const bo = um ? boMap.get(um.baris_order_id) : undefined;
        const bus = um ? armadaMap.get(um.armada_id) : undefined;
        const rt = bo ? ruteMap.get(bo.rute_id) : undefined;
        return [
          t.tanggal,
          bus?.nomor_body || '-',
          bo?.brand || '-',
          rt?.kode_rute || '-',
          t.sumber,
          t.jumlah_trip,
          formatJamFromMenit(t.durasi_menit),
          t.rute_lain || '-',
          formatAnomaliText(t.anomali, t.rute_lain),
          t.status,
        ];
      }),
      filenameBase: `Rincian_Harian_Tayang_${filter.bulan || 'Semua'}`,
    };
  }

  if (reportId === 'rekap_bulanan') {
    const prefix = filter.bulan || '';
    const agg = new Map<string, { verified: number; draft: number; held: number; tidakMuncul: number; trip: number }>();
    for (const t of tayangHarian) {
      if (!t.aktif) continue;
      if (prefix && !String(t.tanggal).startsWith(prefix)) continue;
      const cur = agg.get(t.unit_media_id) || { verified: 0, draft: 0, held: 0, tidakMuncul: 0, trip: 0 };
      if (t.status === 'TERVERIFIKASI') {
        cur.verified += 1;
        cur.trip += Number(t.jumlah_trip || 0);
      } else if (t.status === 'DITAHAN') {
        cur.held += 1;
      } else {
        cur.draft += 1;
      }
      if (t.anomali === 'TIDAK_MUNCUL') cur.tidakMuncul += 1;
      agg.set(t.unit_media_id, cur);
    }

    const rows = Array.from(agg.entries())
      .filter(([umId]) => {
        const um = umMap.get(umId);
        const bo = um ? boMap.get(um.baris_order_id) : undefined;
        if (filter.orderId && bo?.order_id !== filter.orderId) return false;
        if (filter.operatorId) {
          const bus = um ? armadaMap.get(um.armada_id) : undefined;
          const jb = bus ? jbMap.get(bus.jenis_bus_id) : undefined;
          if (jb?.operator_id !== filter.operatorId) return false;
        }
        return true;
      })
      .map(([umId, v]) => {
        const um = umMap.get(umId);
        const bo = um ? boMap.get(um.baris_order_id) : undefined;
        const ord = bo ? orderMap.get(bo.order_id) : undefined;
        const bus = um ? armadaMap.get(um.armada_id) : undefined;
        const jb = bus ? jbMap.get(bus.jenis_bus_id) : undefined;
        const op = jb ? opMap.get(jb.operator_id) || '-' : '-';
        return [
          ord?.no_order || '-',
          bo?.brand || '-',
          bus?.nomor_body || '-',
          op,
          um ? mediaMap.get(um.media_id) || '-' : '-',
          v.verified,
          v.draft,
          v.held,
          v.tidakMuncul,
          v.trip,
        ];
      });

    return {
      title: 'Rekap Bulanan Tayang',
      subtitle: `Bulan: ${prefix || 'Semua Bulan'}`,
      headers: ['No. Order', 'Brand', 'No. Body', 'Operator', 'Media', 'Terverifikasi', 'Draft', 'Ditahan', 'Tidak Muncul', 'Total Trip'],
      rows,
      filenameBase: `Rekap_Bulanan_Tayang_${prefix || 'Semua'}`,
    };
  }

  if (reportId === 'okupansi_media') {
    const out: Array<Array<string | number>> = [];
    for (const rt of master.Rute.filter((r) => r.aktif)) {
      for (const tb of master.TipeBus.filter((t) => t.aktif)) {
        for (const md of master.Media.filter((m) => m.aktif)) {
          const av = calcAvailability(master, barisOrders, unitMedia, rt.id, tb.id, md.id);
          if (av.totalRenop === 0 && av.terisi === 0) continue;
          const pct = av.totalRenop > 0 ? Math.round((av.terisi / av.totalRenop) * 100) : 0;
          out.push([
            `${rt.kode_rute} — ${rt.nama_rute}`,
            tb.nama,
            md.nama,
            av.totalRenop,
            av.terisi,
            av.tersedia,
            `${pct}%`,
          ]);
        }
      }
    }
    return {
      title: 'Okupansi Media & Kuota Renop',
      subtitle: `Per tanggal ${formatTanggalID(new Date().toISOString())}`,
      headers: ['Rute', 'Tipe Bus', 'Media', 'Kuota Renop', 'Terisi', 'Tersedia', 'Okupansi'],
      rows: out,
      filenameBase: 'Okupansi_Media_Renop',
    };
  }

  if (reportId === 'arsip_ba') {
    const tugasMap = new Map(tugas.map((t) => [t.id, t]));
    const rows = beritaAcara
      .filter((b) => b.aktif && inDateRange(b.tanggal))
      .filter((b) => {
        const t = tugasMap.get(b.tugas_id);
        const bo = t ? boMap.get(t.baris_order_id) : undefined;
        if (filter.orderId && bo?.order_id !== filter.orderId) return false;
        return true;
      })
      .sort((a, b) => String(b.tanggal ?? '').localeCompare(String(a.tanggal ?? '')))
      .map((b) => {
        const t = tugasMap.get(b.tugas_id);
        const bo = t ? boMap.get(t.baris_order_id) : undefined;
        const ord = bo ? orderMap.get(bo.order_id) : undefined;
        const bus = t ? armadaMap.get(t.armada_id)?.nomor_body || '-' : '-';
        const fCount = foto.filter((f) => f.aktif && f.tugas_id === b.tugas_id).length;
        return [
          b.tanggal,
          ord?.no_order || '-',
          ord ? agencyMap.get(ord.agency_id) || '-' : '-',
          bo?.brand || '-',
          bus,
          b.jenis,
          b.depo_pool || (t ? depoMap.get(t.depo_pool_id) || '-' : '-'),
          b.nama_mitra || '-',
          fCount,
          b.status,
          b.disetujui_oleh || '-',
        ];
      });
    return {
      title: 'Arsip Berita Acara Digital',
      subtitle: `Total dokumen: ${rows.length} BA`,
      headers: ['Tanggal', 'No. Order', 'Agency', 'Brand', 'No. Body', 'Jenis', 'Depo', 'Mitra', 'Foto', 'Status', 'Penyetuju'],
      rows,
      filenameBase: `Arsip_Berita_Acara_${filter.bulan || 'Semua'}`,
    };
  }

  if (reportId === 'anomali_tahan') {
    const rows = tayangHarian
      .filter((t) => t.aktif && inDateRange(t.tanggal) && (t.anomali !== 'NORMAL' || t.status === 'DITAHAN'))
      .filter((t) => {
        const um = umMap.get(t.unit_media_id);
        const bo = um ? boMap.get(um.baris_order_id) : undefined;
        if (filter.orderId && bo?.order_id !== filter.orderId) return false;
        if (filter.operatorId) {
          const bus = um ? armadaMap.get(um.armada_id) : undefined;
          const jb = bus ? jbMap.get(bus.jenis_bus_id) : undefined;
          if (jb?.operator_id !== filter.operatorId) return false;
        }
        return true;
      })
      .sort((a, b) => String(b.tanggal ?? '').localeCompare(String(a.tanggal ?? '')))
      .map((t) => {
        const um = umMap.get(t.unit_media_id);
        const bo = um ? boMap.get(um.baris_order_id) : undefined;
        const bus = um ? armadaMap.get(um.armada_id) : undefined;
        const jb = bus ? jbMap.get(bus.jenis_bus_id) : undefined;
        return [
          t.tanggal,
          bus?.nomor_body || '-',
          jb ? opMap.get(jb.operator_id) || '-' : '-',
          bo?.brand || '-',
          formatAnomaliText(t.anomali, t.rute_lain),
          t.rute_lain || '-',
          t.status,
          t.alasan_id ? alasanMap.get(t.alasan_id) || t.alasan_id : '-',
          t.catatan || '-',
        ];
      });

    return {
      title: 'Daftar Anomali & Tahan Tayang',
      subtitle: `Total temuan: ${rows.length} baris`,
      headers: ['Tanggal', 'No. Body', 'Operator', 'Brand', 'Anomali', 'Rute Lain', 'Status', 'Alasan', 'Catatan'],
      rows,
      filenameBase: `Anomali_Tahan_Tayang_${filter.bulan || 'Semua'}`,
    };
  }

  // 7. Evaluasi per Operator
  const tugasMap = new Map(tugas.map((t) => [t.id, t]));
  const ops = master.Operator.filter((o) => o.aktif).filter((o) =>
    filter.operatorId ? o.id === filter.operatorId : true
  );
  const rows = ops.map((op) => {
    const busIds = new Set(
      master.Armada.filter((a) => jbMap.get(a.jenis_bus_id)?.operator_id === op.id).map((a) => a.id)
    );
    const gagalCount = kunjunganGagal.filter((kg) => {
      if (!kg.aktif || !inDateRange(kg.tanggal)) return false;
      const t = tugasMap.get(kg.tugas_id);
      return t ? busIds.has(t.armada_id) : false;
    }).length;
    const gantiCount = penggantian.filter((pg) => {
      if (!pg.aktif || !inDateRange(pg.tanggal_penggantian)) return false;
      const um = umMap.get(pg.unit_lama_id);
      return um ? busIds.has(um.armada_id) : false;
    }).length;
    const tidakMunculCount = tayangHarian.filter((th) => {
      if (!th.aktif || !inDateRange(th.tanggal) || th.anomali !== 'TIDAK_MUNCUL') return false;
      const um = umMap.get(th.unit_media_id);
      return um ? busIds.has(um.armada_id) : false;
    }).length;
    const ruteBedaCount = tayangHarian.filter((th) => {
      if (!th.aktif || !inDateRange(th.tanggal) || th.anomali !== 'RUTE_BERBEDA') return false;
      const um = umMap.get(th.unit_media_id);
      return um ? busIds.has(um.armada_id) : false;
    }).length;
    const totalIsu = gagalCount + gantiCount + tidakMunculCount + ruteBedaCount;
    return [op.nama, busIds.size, gagalCount, gantiCount, tidakMunculCount, ruteBedaCount, totalIsu];
  });

  return {
    title: 'Evaluasi Kinerja per Operator',
    subtitle: `Periode: ${filter.tglMulai || 'Awal'} s/d ${filter.tglSelesai || 'Sekarang'}`,
    headers: ['Operator', 'Jumlah Armada', 'Kunjungan Gagal', 'Ganti Bus Aktif', 'Tidak Muncul', 'Rute Berbeda', 'Total Catatan'],
    rows,
    filenameBase: `Evaluasi_Operator_${filter.bulan || 'Semua'}`,
  };
}

export function exportReportExcel(table: ReportTableResult) {
  const safeHeaders = table.headers.map((h) => sanitizeSpreadsheetCell(h));
  const safeRows = table.rows.map((r) =>
    r.map((cell) => (typeof cell === 'number' ? cell : sanitizeSpreadsheetCell(cell)))
  );
  const sheetData = [safeHeaders, ...safeRows];
  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Laporan');
  XLSX.writeFile(wb, `${table.filenameBase}.xlsx`);
}

let cachedLogo: string | null = null;
async function getLogo(): Promise<string | null> {
  if (cachedLogo) return cachedLogo;
  try {
    const res = await fetch(APP_META.baLogoUrl);
    if (!res.ok) return null;
    const blob = await res.blob();
    const url = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(new Error('gagal logo'));
      r.readAsDataURL(blob);
    });
    cachedLogo = url;
    return url;
  } catch {
    return null;
  }
}

export async function exportReportPdf(
  reportId: ReportId,
  table: ReportTableResult,
  data: BootstrapData,
  filter: ReportFilter
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  const logo = await getLogo();
  const pageW = 297;
  const pageH = 210;
  const marginX = 12;

  const drawHeader = (pageNo: number) => {
    doc.setFillColor(15, 72, 128);
    doc.rect(0, 0, pageW, 4, 'F');
    doc.setFillColor(244, 121, 32);
    doc.rect(pageW - 60, 0, 60, 4, 'F');
    if (logo) {
      try {
        doc.addImage(logo, 'PNG', marginX, 7, 26, 9.5);
      } catch {
        // skip
      }
    }
    const tx = logo ? marginX + 30 : marginX;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 72, 128);
    doc.text(table.title, tx, 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(`${table.subtitle} · Dicetak ${formatTanggalID(new Date().toISOString(), true)}`, tx, 16.5);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(marginX, 20, pageW - marginX, 20);
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(`Branding Armada Transjakarta · Halaman ${pageNo}`, pageW - marginX, pageH - 6, { align: 'right' });
  };

  let pageNo = 1;
  drawHeader(pageNo);

  const usableW = pageW - marginX * 2;
  const colW = usableW / Math.max(1, table.headers.length);
  let y = 25;

  const drawTableHeader = () => {
    doc.setFillColor(221, 232, 244);
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.2);
    doc.rect(marginX, y, usableW, 7.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(15, 23, 42);
    table.headers.forEach((h, i) => {
      const txt = doc.splitTextToSize(String(h), colW - 2.5)[0] || String(h);
      doc.text(txt, marginX + i * colW + 1.5, y + 5);
    });
    y += 7.5;
  };

  drawTableHeader();

  if (table.rows.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Tidak ada data pada filter yang dipilih.', pageW / 2, y + 12, { align: 'center' });
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    table.rows.forEach((row, rIdx) => {
      if (y + 6.5 > pageH - 12) {
        doc.addPage('a4', 'landscape');
        pageNo += 1;
        drawHeader(pageNo);
        y = 25;
        drawTableHeader();
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.8);
      }
      if (rIdx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(marginX, y, usableW, 6.2, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.line(marginX, y + 6.2, pageW - marginX, y + 6.2);
      doc.setTextColor(30, 41, 59);
      row.forEach((cell, i) => {
        const str = String(cell ?? '-');
        const clipped = doc.splitTextToSize(str, colW - 2.5)[0] || str;
        doc.text(clipped, marginX + i * colW + 1.5, y + 4.3);
      });
      y += 6.2;
    });
  }

  // Lampiran foto Before–After khusus Laporan Agency per Order (jika ada foto lokal/base64)
  if (reportId === 'agency_order') {
    const relevantTugasIds = new Set(
      data.tugas
        .filter((t) => {
          if (!t.aktif) return false;
          if (!filter.orderId) return true;
          const bo = data.barisOrders.find((b) => b.id === t.baris_order_id);
          return bo?.order_id === filter.orderId;
        })
        .map((t) => t.id)
    );
    const attached = data.foto.filter(
      (f) =>
        f.aktif &&
        relevantTugasIds.has(f.tugas_id) &&
        ['SEBELUM', 'SESUDAH', 'KOLASE'].includes(String(f.kategori).toUpperCase()) &&
        f.url.startsWith('data:image/')
    );

    if (attached.length > 0) {
      doc.addPage('a4', 'landscape');
      pageNo += 1;
      drawHeader(pageNo);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 72, 128);
      doc.text('Lampiran Dokumentasi Foto Before & After', marginX, 27);

      const cols = 3;
      const cw = (usableW - 8) / cols;
      const ch = 66;
      let px = marginX;
      let py = 32;
      for (const f of attached.slice(0, 6)) {
        try {
          const small = await downscaleDataUrl(f.url, 640, 0.65);
          const img = await loadImageFromDataUrl(small);
          const ratio = img.width / Math.max(1, img.height);
          let dw = cw - 4;
          let dh = dw / ratio;
          if (dh > ch - 10) {
            dh = ch - 10;
            dw = dh * ratio;
          }
          doc.setDrawColor(203, 213, 225);
          doc.rect(px, py, cw, ch);
          doc.addImage(small, 'JPEG', px + (cw - dw) / 2, py + 2, dw, dh);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7);
          doc.setTextColor(30, 41, 59);
          doc.text(`${f.kategori} · ${f.sisi}`, px + 2, py + ch - 3);
        } catch {
          // skip unloaded photo
        }
        px += cw + 4;
        if (px + cw > pageW - marginX + 1) {
          px = marginX;
          py += ch + 5;
        }
      }
    }
  }

  doc.save(`${table.filenameBase}.pdf`);
}
