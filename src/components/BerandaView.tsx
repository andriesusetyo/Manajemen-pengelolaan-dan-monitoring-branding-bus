import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  ClipboardList,
  Database,
  ShieldCheck,
  Smartphone,
  Users,
  FileSpreadsheet,
  CalendarClock,
  AlertTriangle,
  Bus,
  FileCheck2,
  MonitorPlay,
  FileBarChart2,
  History,
  CheckCircle2,
  Clock,
  CheckSquare,
  Activity,
  Filter,
  UploadCloud,
} from 'lucide-react';
import { IS_DEMO_MODE } from '../config';
import type { BootstrapData, NavSection } from '../types';
import { diffDaysISO, isOrderOpenStatus, todayWIB, TUGAS_STATUS_LABEL } from '../lib/availability';
import { formatTanggalID, PERAN_LABEL } from '../lib/utils';
import {
  CircularProgressRing,
  FleetBreakdownBars,
  TayangTrendChart,
  UnitStatusDonut,
} from './dashboard/DashboardCharts';

import heroBusImage from '../assets/images/hero_transjakarta_command_1797753778512.jpg';

interface BerandaViewProps {
  data: BootstrapData;
  cacheUpdatedAt: string | null;
  persistentGranted: boolean;
  pendingQueueCount?: number;
  onNavigate: (section: NavSection) => void;
}

type PriorityKind = 'ALL' | 'TERLAMBAT' | 'BA_MENUNGGU' | 'KEPUTUSAN' | 'LEWAT_AKHIR';

interface PriorityItem {
  id: string;
  kind: Exclude<PriorityKind, 'ALL'>;
  badgeLabel: string;
  badgeTone: 'rose' | 'amber';
  code: string;
  title: string;
  subtitle: string;
  ageLabel: string;
  ageTone: 'rose' | 'amber';
  actionLabel: string;
  target: NavSection;
  sortWeight: number;
}

export const BerandaView: React.FC<BerandaViewProps> = ({
  data,
  cacheUpdatedAt,
  persistentGranted,
  pendingQueueCount = 0,
  onNavigate,
}) => {
  const { user, master, orders, barisOrders, unitMedia, tugas, lastUploadDate } = data;
  const beritaAcara = data.beritaAcara || [];
  const tayangHarian = data.tayangHarian || [];
  const today = todayWIB();
  const isFieldOnly = user.peran === 'PETUGAS';
  const [priorityFilter, setPriorityFilter] = useState<PriorityKind>('ALL');

  // Metrik operasional nyata
  const activeOrders = orders.filter((o) => o.aktif);
  const runningOrders = activeOrders.filter((o) => isOrderOpenStatus(o.status)).length;
  const completedOrders = activeOrders.filter((o) => o.status === 'SELESAI').length;
  const totalOrdersCount = activeOrders.length;
  const totalOrdersDenom = Math.max(totalOrdersCount, 1);

  const activeUnits = unitMedia.filter((u) => u.aktif);
  const activeBusIds = new Set(
    activeUnits.filter((u) => u.status === 'AKTIF').map((u) => u.armada_id)
  );
  const needDecisionUnits = activeUnits.filter((u) => u.status === 'MENUNGGU_KEPUTUSAN');
  const needDecisionCount = needDecisionUnits.length;
  const totalUnitsDenom = Math.max(activeUnits.length, 1);

  const activeTugas = tugas.filter((t) => t.aktif);
  const nonCancelledTugas = activeTugas.filter((t) => t.status !== 'DIBATALKAN');
  const approvedTugasCount = nonCancelledTugas.filter((t) => t.status === 'DISETUJUI').length;
  const baWaitingTugas = activeTugas.filter((t) => t.status === 'BA_DIKIRIM');
  const baWaitingCount = baWaitingTugas.length;

  const activeBA = beritaAcara.filter((b) => b.aktif);
  const approvedBACount = activeBA.filter((b) => b.status === 'DISETUJUI').length;
  const waitingBACount = activeBA.filter((b) => b.status === 'BA_DIKIRIM').length;

  const activeTayang = tayangHarian.filter((r) => r.aktif);
  const normalTayangCount = activeTayang.filter(
    (r) => r.status !== 'DITAHAN' && (!r.anomali || r.anomali === 'NORMAL')
  ).length;
  const heldTayangCount = activeTayang.filter((r) => r.status === 'DITAHAN').length;

  const overdueTugas = activeTugas.filter(
    (t) =>
      t.tanggal_jadwal < today &&
      ['DIJADWALKAN', 'BERLANGSUNG', 'PERLU_REVISI'].includes(t.status)
  );

  const overdueLines = barisOrders.filter((b) => {
    if (!b.aktif || b.tanggal_akhir >= today) return false;
    return activeUnits.some(
      (u) => u.baris_order_id === b.id && !['DILEPAS', 'DIGANTI', 'DIBATALKAN'].includes(u.status)
    );
  });

  // Metrik master data
  const activeArmada = master.Armada.filter((a) => a.aktif).length;
  const activeRute = master.Rute.filter((r) => r.aktif).length;
  const totalRenop = master.Renop.filter((r) => r.aktif).reduce(
    (sum, r) => sum + Number(r.jumlah || 0),
    0
  );
  const activeMediaCount = master.Media.filter((m) => m.aktif).length;

  // Tugas belum selesai untuk Petugas
  const myActiveTasks = activeTugas
    .filter((t) => !['DISETUJUI', 'DIBATALKAN'].includes(t.status))
    .sort((a, b) => a.tanggal_jadwal.localeCompare(b.tanggal_jadwal));
  const myDueTodayCount = myActiveTasks.filter((t) => t.tanggal_jadwal === today).length;
  const myRevisionCount = myActiveTasks.filter((t) => t.status === 'PERLU_REVISI').length;
  const myBaSentCount = myActiveTasks.filter((t) => t.status === 'BA_DIKIRIM').length;
  const myCompletedCount = approvedTugasCount;
  const myTotalCount = nonCancelledTugas.length;
  const myProgressPct = myTotalCount > 0 ? Math.round((myCompletedCount / myTotalCount) * 100) : 0;

  const myTotalDenom = Math.max(myTotalCount, 1);
  const fieldKpis = [
    {
      label: 'Tugas Aktif',
      value: myActiveTasks.length,
      pctLabel: `${myDueTodayCount} hari ini`,
      pctTone: myDueTodayCount > 0 ? 'bg-teal-50 text-teal-800' : 'bg-slate-100 text-slate-600',
      sub: `${myTotalCount} total tugas lapangan`,
      icon: CalendarClock,
      iconClass: 'bg-teal-50 text-[#0D9488]',
      valueClass: 'text-[#0F172A]',
      barColor: '#0D9488',
      ratio: Math.round((myActiveTasks.length / myTotalDenom) * 100),
      accentClass: 'card-accent-teal',
      action: () => onNavigate('tugas'),
    },
    {
      label: 'Tugas Terlambat',
      value: overdueTugas.length,
      pctLabel: overdueTugas.length > 0 ? 'Prioritas' : 'Aman',
      pctTone:
        overdueTugas.length > 0 ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700',
      sub: overdueTugas.length > 0 ? 'Lewat tanggal jadwal' : 'Tidak ada yang terlambat',
      icon: AlertTriangle,
      iconClass:
        overdueTugas.length > 0 ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600',
      valueClass: overdueTugas.length > 0 ? 'text-rose-700' : 'text-[#0F172A]',
      barColor: overdueTugas.length > 0 ? '#E11D48' : '#10B981',
      ratio: Math.round((overdueTugas.length / myTotalDenom) * 100),
      accentClass: overdueTugas.length > 0 ? 'card-accent-rose' : 'card-accent-emerald',
      action: () => onNavigate('tugas'),
    },
    {
      label: 'Revisi & Menunggu BA',
      value: myRevisionCount + myBaSentCount,
      pctLabel: myRevisionCount > 0 ? `${myRevisionCount} revisi` : `${myBaSentCount} BA`,
      pctTone:
        myRevisionCount > 0
          ? 'bg-rose-50 text-rose-700'
          : myBaSentCount > 0
            ? 'bg-amber-50 text-amber-800'
            : 'bg-slate-100 text-slate-600',
      sub: `${myRevisionCount} perlu revisi · ${myBaSentCount} BA dikirim`,
      icon: FileCheck2,
      iconClass:
        myRevisionCount + myBaSentCount > 0
          ? 'bg-amber-50 text-amber-700'
          : 'bg-slate-100 text-slate-600',
      valueClass: myRevisionCount > 0 ? 'text-amber-700' : 'text-[#0F172A]',
      barColor: '#D97706',
      ratio: Math.round(((myRevisionCount + myBaSentCount) / myTotalDenom) * 100),
      accentClass:
        myRevisionCount > 0
          ? 'card-accent-rose'
          : myBaSentCount > 0
            ? 'card-accent-amber'
            : 'card-accent-slate',
      action: () => onNavigate('tugas'),
    },
    {
      label: 'Tugas Selesai',
      value: myCompletedCount,
      pctLabel: `${myProgressPct}%`,
      pctTone: 'bg-emerald-50 text-emerald-700',
      sub: `Disetujui dari ${myTotalCount} tugas`,
      icon: CheckCircle2,
      iconClass: 'bg-emerald-50 text-emerald-600',
      valueClass: 'text-[#0F172A]',
      barColor: '#10B981',
      ratio: myProgressPct,
      accentClass: 'card-accent-emerald',
      action: () => onNavigate('tugas'),
    },
  ];

  const armadaMap = useMemo(
    () => new Map(master.Armada.map((a) => [a.id, a.nomor_body])),
    [master.Armada]
  );
  const depoMap = useMemo(
    () => new Map(master.DepoPool.map((d) => [d.id, d.nama])),
    [master.DepoPool]
  );
  const mediaMap = useMemo(
    () => new Map(master.Media.map((m) => [m.id, m.nama])),
    [master.Media]
  );
  const boMap = useMemo(
    () => new Map(barisOrders.map((b) => [b.id, b])),
    [barisOrders]
  );
  const orderMap = useMemo(
    () => new Map(orders.map((o) => [o.id, o])),
    [orders]
  );

  // 4 Kartu KPI Utama (palet Navy / Teal / Amber / Rose / Emerald)
  const primaryKpis = [
    {
      label: 'Order Berjalan',
      value: runningOrders,
      pctLabel:
        totalOrdersCount > 0
          ? `${Math.round((runningOrders / totalOrdersDenom) * 100)}% aktif`
          : '0 order',
      pctTone: 'bg-slate-100 text-[#1E3A5F]',
      sub: `dari ${totalOrdersCount} total order (${completedOrders} selesai)`,
      ratio: totalOrdersCount > 0 ? Math.min((runningOrders / totalOrdersDenom) * 100, 100) : 0,
      barColor: '#1E3A5F',
      icon: ClipboardList,
      iconClass: 'bg-[#1E3A5F]/10 text-[#1E3A5F]',
      valueClass: 'text-[#0F172A]',
      accentClass: 'card-accent-blue',
      action: () => onNavigate('order'),
    },
    {
      label: 'Bus Sedang Tayang',
      value: activeBusIds.size,
      pctLabel:
        activeArmada > 0
          ? `${Math.round((activeBusIds.size / activeArmada) * 100)}% armada`
          : '0 armada',
      pctTone: 'bg-teal-50 text-teal-800',
      sub: activeArmada > 0 ? `dari ${activeArmada} master armada` : 'unit aktif di rute',
      ratio: activeArmada > 0 ? Math.min((activeBusIds.size / activeArmada) * 100, 100) : 0,
      barColor: '#0D9488',
      icon: Bus,
      iconClass: 'bg-teal-50 text-[#0D9488]',
      valueClass: 'text-[#0F172A]',
      accentClass: 'card-accent-teal',
      action: () => onNavigate('order'),
    },
    {
      label: 'Perlu Keputusan',
      value: needDecisionCount,
      pctLabel:
        needDecisionCount > 0
          ? `${Math.round((needDecisionCount / totalUnitsDenom) * 100)}% unit`
          : 'Aman',
      pctTone: needDecisionCount > 0 ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-700',
      sub: 'perpanjangan / stop / ganti unit',
      ratio: activeUnits.length > 0 ? Math.min((needDecisionCount / totalUnitsDenom) * 100, 100) : 0,
      barColor: needDecisionCount > 0 ? '#D97706' : '#059669',
      icon: AlertTriangle,
      iconClass:
        needDecisionCount > 0 ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700',
      valueClass: needDecisionCount > 0 ? 'text-amber-700' : 'text-[#0F172A]',
      accentClass: needDecisionCount > 0 ? 'card-accent-amber' : 'card-accent-emerald',
      action: () => onNavigate('tayang'),
    },
    {
      label: 'BA Menunggu Tinjauan',
      value: baWaitingCount,
      pctLabel:
        baWaitingCount > 0
          ? `${Math.round((baWaitingCount / Math.max(activeTugas.length, 1)) * 100)}% tugas`
          : 'Terkendali',
      pctTone: baWaitingCount > 0 ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700',
      sub: 'berita acara dikirim petugas',
      ratio:
        activeTugas.length > 0
          ? Math.min((baWaitingCount / Math.max(activeTugas.length, 1)) * 100, 100)
          : 0,
      barColor: baWaitingCount > 0 ? '#E11D48' : '#059669',
      icon: FileCheck2,
      iconClass:
        baWaitingCount > 0 ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-700',
      valueClass: baWaitingCount > 0 ? 'text-rose-700' : 'text-[#0F172A]',
      accentClass: baWaitingCount > 0 ? 'card-accent-rose' : 'card-accent-emerald',
      action: () => onNavigate('persetujuan'),
    },
  ];

  // 4 Kartu Status Modul dengan CircularProgressRing (100% data asli)
  const moduleSummaryCards = [
    {
      key: 'order',
      title: 'Order',
      percent: totalOrdersCount > 0 ? Math.round((runningOrders / totalOrdersDenom) * 100) : 0,
      sublabel: 'Berjalan',
      color: '#1E3A5F',
      icon: ClipboardList,
      statLine: `${runningOrders} berjalan · ${completedOrders} selesai`,
      detail: `${overdueLines.length} baris lewat tanggal akhir`,
      detailTone: overdueLines.length > 0 ? 'text-rose-600' : 'text-emerald-700',
      cta: 'Kelola Order',
      accentClass: 'card-accent-blue',
      target: 'order' as NavSection,
    },
    {
      key: 'tugas',
      title: 'Tugas Lapangan',
      percent:
        nonCancelledTugas.length > 0
          ? Math.round((approvedTugasCount / nonCancelledTugas.length) * 100)
          : 0,
      sublabel: 'Selesai',
      color: '#0D9488',
      icon: CheckSquare,
      statLine: `${approvedTugasCount} / ${nonCancelledTugas.length} tugas disetujui`,
      detail:
        overdueTugas.length > 0 ? `${overdueTugas.length} tugas terlambat` : 'Tidak ada yang terlambat',
      detailTone: overdueTugas.length > 0 ? 'text-rose-600' : 'text-emerald-700',
      cta: 'Buka Tugas',
      accentClass: 'card-accent-teal',
      target: 'tugas' as NavSection,
    },
    {
      key: 'ba',
      title: 'Persetujuan BA',
      percent: activeBA.length > 0 ? Math.round((approvedBACount / activeBA.length) * 100) : 0,
      sublabel: 'Setuju',
      color: baWaitingCount > 0 || waitingBACount > 0 ? '#D97706' : '#059669',
      icon: FileCheck2,
      statLine:
        activeBA.length > 0
          ? `${approvedBACount} / ${activeBA.length} BA disetujui`
          : 'Belum ada BA tersimpan',
      detail:
        baWaitingCount > 0
          ? `${baWaitingCount} BA menunggu tinjauan`
          : 'Semua BA sudah ditinjau',
      detailTone: baWaitingCount > 0 ? 'text-amber-700' : 'text-emerald-700',
      cta: 'Tinjau BA',
      accentClass: baWaitingCount > 0 || waitingBACount > 0 ? 'card-accent-amber' : 'card-accent-emerald',
      target: 'persetujuan' as NavSection,
    },
    {
      key: 'tayang',
      title: 'Tayang & Kepatuhan',
      percent:
        activeTayang.length > 0
          ? Math.round((normalTayangCount / activeTayang.length) * 100)
          : activeArmada > 0
            ? Math.round((activeBusIds.size / activeArmada) * 100)
            : 0,
      sublabel: activeTayang.length > 0 ? 'Normal' : 'Unit',
      color: heldTayangCount > 0 ? '#E11D48' : '#059669',
      icon: Activity,
      statLine:
        activeTayang.length > 0
          ? `${normalTayangCount} / ${activeTayang.length} catatan normal`
          : `${activeBusIds.size} bus aktif tayang`,
      detail:
        activeTayang.length > 0
          ? heldTayangCount > 0
            ? `${heldTayangCount} catatan ditahan`
            : lastUploadDate
              ? `Unggah terakhir ${formatTanggalID(lastUploadDate)}`
              : 'Kepatuhan terpantau baik'
          : lastUploadDate
            ? `Unggah terakhir ${formatTanggalID(lastUploadDate)}`
            : 'Menunggu unggahan harian',
      detailTone: heldTayangCount > 0 ? 'text-rose-600' : 'text-slate-500',
      cta: 'Cek Tayang',
      accentClass: heldTayangCount > 0 ? 'card-accent-rose' : 'card-accent-emerald',
      target: 'tayang' as NavSection,
    },
  ];

  // Daftar terpadu Isu & Prioritas dari data nyata
  const priorityItems = useMemo<PriorityItem[]>(() => {
    const items: PriorityItem[] = [];

    for (const t of overdueTugas) {
      const days = diffDaysISO(today, t.tanggal_jadwal);
      const bo = boMap.get(t.baris_order_id);
      items.push({
        id: `t-over-${t.id}`,
        kind: 'TERLAMBAT',
        badgeLabel: 'Terlambat',
        badgeTone: 'rose',
        code: armadaMap.get(t.armada_id) || t.armada_id,
        title: `${t.jenis === 'PEMASANGAN' ? 'Pemasangan' : 'Pelepasan'} ${bo?.brand || 'Branding'}`,
        subtitle: `Jadwal ${formatTanggalID(t.tanggal_jadwal)} · ${depoMap.get(t.depo_pool_id) || 'Depo belum dipilih'}`,
        ageLabel: `+${days} hari`,
        ageTone: 'rose',
        actionLabel: 'Jadwal Ulang',
        target: 'tugas',
        sortWeight: 1000 + days,
      });
    }

    for (const t of baWaitingTugas) {
      const days = Math.max(0, diffDaysISO(today, t.tanggal_jadwal));
      const bo = boMap.get(t.baris_order_id);
      items.push({
        id: `ba-wait-${t.id}`,
        kind: 'BA_MENUNGGU',
        badgeLabel: 'BA Menunggu',
        badgeTone: 'amber',
        code: armadaMap.get(t.armada_id) || t.armada_id,
        title: `Validasi BA ${t.jenis === 'PEMASANGAN' ? 'Pemasangan' : 'Pelepasan'} · ${bo?.brand || '-'}`,
        subtitle: `Jadwal ${formatTanggalID(t.tanggal_jadwal)} · ${depoMap.get(t.depo_pool_id) || '-'}`,
        ageLabel: days > 0 ? `${days} hari lalu` : 'Hari ini',
        ageTone: 'amber',
        actionLabel: 'Tinjau BA',
        target: 'persetujuan',
        sortWeight: 700 + days,
      });
    }

    for (const u of needDecisionUnits) {
      const bo = boMap.get(u.baris_order_id);
      items.push({
        id: `um-dec-${u.id}`,
        kind: 'KEPUTUSAN',
        badgeLabel: 'Perlu Keputusan',
        badgeTone: 'amber',
        code: armadaMap.get(u.armada_id) || u.armada_id,
        title: `${bo?.brand || 'Unit Media'} · ${mediaMap.get(u.media_id) || 'Media'}`,
        subtitle: `Target ${u.target_tayang ?? '-'} tayang · Tentukan perpanjang / stop / ganti`,
        ageLabel: 'Menunggu',
        ageTone: 'amber',
        actionLabel: 'Putuskan',
        target: 'tayang',
        sortWeight: 600,
      });
    }

    for (const b of overdueLines) {
      const days = diffDaysISO(today, b.tanggal_akhir);
      const ord = orderMap.get(b.order_id);
      items.push({
        id: `bo-over-${b.id}`,
        kind: 'LEWAT_AKHIR',
        badgeLabel: 'Lewat Akhir',
        badgeTone: 'rose',
        code: ord?.no_order || b.order_id.slice(0, 8),
        title: `Masa tayang berakhir: ${b.brand}`,
        subtitle: `Akhir patokan ${formatTanggalID(b.tanggal_akhir)} · ${b.jumlah_unit} unit${b.target_tayang ? ` · Target ${b.target_tayang}` : ''}`,
        ageLabel: `+${days} hari`,
        ageTone: 'rose',
        actionLabel: 'Lihat Order',
        target: 'order',
        sortWeight: 500 + days,
      });
    }

    return items.sort((a, b) => b.sortWeight - a.sortWeight);
  }, [
    overdueTugas,
    baWaitingTugas,
    needDecisionUnits,
    overdueLines,
    today,
    armadaMap,
    depoMap,
    mediaMap,
    boMap,
    orderMap,
  ]);

  const filterCounts = useMemo(
    () => ({
      ALL: priorityItems.length,
      TERLAMBAT: overdueTugas.length,
      BA_MENUNGGU: baWaitingTugas.length,
      KEPUTUSAN: needDecisionUnits.length,
      LEWAT_AKHIR: overdueLines.length,
    }),
    [
      priorityItems.length,
      overdueTugas.length,
      baWaitingTugas.length,
      needDecisionUnits.length,
      overdueLines.length,
    ]
  );

  const filteredPriority = useMemo(() => {
    if (priorityFilter === 'ALL') return priorityItems;
    return priorityItems.filter((item) => item.kind === priorityFilter);
  }, [priorityItems, priorityFilter]);

  const visiblePriority = filteredPriority.slice(0, 12);

  const priorityTabs: { id: PriorityKind; label: string; count: number }[] = [
    { id: 'ALL', label: 'Semua', count: filterCounts.ALL },
    { id: 'TERLAMBAT', label: 'Terlambat', count: filterCounts.TERLAMBAT },
    { id: 'BA_MENUNGGU', label: 'BA Menunggu', count: filterCounts.BA_MENUNGGU },
    { id: 'KEPUTUSAN', label: 'Keputusan', count: filterCounts.KEPUTUSAN },
    { id: 'LEWAT_AKHIR', label: 'Lewat Akhir', count: filterCounts.LEWAT_AKHIR },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Banner Berfoto Arsitektural Transjakarta */}
      <section className="relative overflow-hidden rounded-2xl tj-hero text-white min-h-[210px] sm:min-h-[235px] flex items-end shadow-[0_18px_40px_rgba(6,28,56,0.22)]">
        <img
          src={heroBusImage}
          alt="Bus Transjakarta melaju di koridor Jakarta saat senja"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-center sm:object-[center_62%]"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
        {/* Scrim terukur untuk kontras tinggi >= 4.5:1 di sisi teks */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#061C38]/96 via-[#082D57]/84 to-[#092E57]/38"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#061C38]/75 via-transparent to-[#061C38]/20"
        />

        <div className="relative z-10 w-full p-6 sm:p-8 lg:p-9 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-sky-200/95 mb-2">
              {PERAN_LABEL[user.peran]}
              {user.bidang ? ` · ${user.bidang}` : ''}
              {user.nik ? ` · NIK ${user.nik}` : ''}
              {IS_DEMO_MODE ? ' · Mode Demo' : ''}
            </p>
            <h2
              className="text-2xl sm:text-3xl lg:text-[34px] font-bold text-white tracking-tight leading-tight"
              style={{ textWrap: 'balance' }}
            >
              Selamat datang, {user.nama}
            </h2>
            <p className="mt-2.5 text-sm text-sky-100/90 leading-relaxed max-w-xl">
              {isFieldOnly
                ? `Anda memiliki ${myActiveTasks.length} tugas aktif yang siap dikerjakan atau dilaporkan bila ada kendala kunjungan di depo.`
                : 'Pantau seluruh operasional branding armada bus, validasi berita acara lapangan, dan verifikasi tayang harian dalam satu layar kendali.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            {!isFieldOnly ? (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('order')}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#0B3A6E] hover:bg-sky-50 transition-colors min-h-[44px] whitespace-nowrap shadow-md"
                >
                  <ClipboardList className="h-4 w-4" aria-hidden="true" />
                  Kelola Order
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('tayang')}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/12 backdrop-blur-md px-4 py-2.5 text-sm font-medium text-white hover:bg-white/22 transition-colors min-h-[44px] whitespace-nowrap"
                >
                  Verifikasi Tayang
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('tugas')}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#0B3A6E] hover:bg-sky-50 transition-colors min-h-[44px] whitespace-nowrap shadow-md"
              >
                Buka Tugas Saya
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Konten Executive Command Center di Bawah Hero Banner */}
      {!isFieldOnly ? (
        <>
          {/* 1. Empat Kartu KPI Utama (sedikit naik/overlap tipis di desktop tanpa mengganggu mobile) */}
          <section
            aria-label="Ringkasan indikator utama"
            className="mt-0 lg:-mt-6 relative z-20 lg:px-3"
          >
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {primaryKpis.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.label}
                    type="button"
                    onClick={card.action}
                    className={`group text-left cc-card-hover ${card.accentClass} p-4 sm:p-5 flex flex-col justify-between gap-3.5`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <span
                        className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 ${card.iconClass}`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span
                        className={`inline-flex items-center rounded-lg px-2 py-1 text-[10px] font-semibold tabular-nums whitespace-nowrap ${card.pctTone}`}
                      >
                        {card.pctLabel}
                      </span>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-end justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-500 truncate">
                            {card.label}
                          </p>
                          <p
                            className={`mt-1 text-2xl sm:text-3xl font-bold tabular-nums tracking-tight leading-none ${card.valueClass}`}
                          >
                            {card.value}
                          </p>
                        </div>
                        <ArrowUpRight
                          className="h-4 w-4 text-slate-300 group-hover:text-[#0D9488] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0 mb-1"
                          aria-hidden="true"
                        />
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${card.value > 0 ? Math.max(card.ratio, 8) : 0}%`,
                            backgroundColor: card.barColor,
                          }}
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">{card.sub}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Ringkasan Status Modul dengan Animated Circular Progress Ring */}
          <section aria-label="Status modul operasional" className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-1 px-0.5">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A] tracking-tight">
                  Ringkasan Status Modul
                </h3>
                <p className="text-xs text-slate-500">
                  Persentase capaian langsung dari data aktif di seluruh modul operasional.
                </p>
              </div>
              {lastUploadDate && (
                <p className="text-[11px] font-medium text-slate-500 tabular-nums">
                  Verifikasi tayang terakhir:{' '}
                  <span className="font-semibold text-[#1E3A5F]">
                    {formatTanggalID(lastUploadDate)}
                  </span>
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
              {moduleSummaryCards.map((mod) => {
                const Icon = mod.icon;
                return (
                  <div
                    key={mod.key}
                    className={`cc-card-hover ${mod.accentClass} p-4 sm:p-5 flex flex-col justify-between gap-4`}
                  >
                    <div className="flex items-center gap-4">
                      <CircularProgressRing
                        percent={mod.percent}
                        size={72}
                        strokeWidth={7}
                        color={mod.color}
                        label={mod.title}
                        sublabel={mod.sublabel}
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5">
                          <Icon className="h-3.5 w-3.5 text-[#1E3A5F] shrink-0" aria-hidden="true" />
                          <h4 className="text-sm font-bold text-[#0F172A] truncate">{mod.title}</h4>
                        </div>
                        <p className="text-xs font-medium text-slate-700 tabular-nums leading-snug">
                          {mod.statLine}
                        </p>
                        <p className={`text-[11px] font-medium leading-snug ${mod.detailTone}`}>
                          {mod.detail}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onNavigate(mod.target)}
                      className="w-full inline-flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs font-semibold text-[#1E3A5F] hover:bg-[#0F172A] hover:border-[#0F172A] hover:text-white transition-colors min-h-[42px]"
                    >
                      <span>{mod.cta}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 3. Area Visualisasi Grafik (Navy - Teal - Amber - Rose) */}
          <section
            aria-label="Visualisasi operasional"
            className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
          >
            <div className="lg:col-span-7">
              <TayangTrendChart data={data} onNavigate={onNavigate} />
            </div>
            <div className="lg:col-span-5">
              <UnitStatusDonut data={data} onNavigate={onNavigate} />
            </div>
          </section>

          {/* 4. Tabel / Daftar Isu & Prioritas dengan Filter Cepat */}
          <section
            aria-label="Daftar isu dan prioritas"
            className={`cc-card ${priorityItems.length > 0 ? 'card-accent-rose' : 'card-accent-emerald'} overflow-hidden`}
          >
            <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-[#0F172A]">
                    Daftar Isu &amp; Prioritas
                  </h3>
                  <span
                    className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                      priorityItems.length > 0
                        ? 'bg-rose-50 text-rose-700'
                        : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {priorityItems.length} item
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tugas terlambat, BA menunggu tinjauan, unit perlu keputusan, dan order melewati tanggal akhir.
                </p>
              </div>

              <div
                className="flex items-center gap-1.5 overflow-x-auto pb-1 xl:pb-0"
                role="tablist"
                aria-label="Filter prioritas"
              >
                <Filter className="h-3.5 w-3.5 text-slate-400 shrink-0 mr-1 hidden sm:inline" aria-hidden="true" />
                {priorityTabs.map((tab) => {
                  const isActive = priorityFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setPriorityFilter(tab.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors min-h-[38px] shrink-0 border ${
                        isActive
                          ? 'bg-[#0F172A] text-white border-[#0F172A] shadow-xs'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-[#0F172A]'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono tabular-nums leading-none ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : tab.count > 0 && (tab.id === 'TERLAMBAT' || tab.id === 'LEWAT_AKHIR')
                              ? 'bg-rose-100 text-rose-700'
                              : tab.count > 0 && (tab.id === 'BA_MENUNGGU' || tab.id === 'KEPUTUSAN')
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-200/80 text-slate-600'
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {visiblePriority.length === 0 ? (
              <div className="p-8 sm:p-10 flex flex-col sm:flex-row items-center justify-center text-center sm:text-left gap-4">
                <span className="h-12 w-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-bold text-[#0F172A]">
                    {priorityFilter === 'ALL'
                      ? 'Seluruh operasional terkendali'
                      : 'Tidak ada item pada kategori filter ini'}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {priorityFilter === 'ALL'
                      ? 'Tidak ada tugas terlambat, BA menunggu tinjauan, unit perlu keputusan, maupun order lewat tanggal akhir.'
                      : 'Pilih tab "Semua" untuk melihat antrean prioritas lainnya.'}
                  </p>
                </div>
              </div>
            ) : (
              <>
                {/* Tabel Eksekutif untuk Desktop & Tablet (md+) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-5">Status</th>
                        <th className="py-3 px-4">Armada / Order</th>
                        <th className="py-3 px-4">Uraian Prioritas</th>
                        <th className="py-3 px-4">Keterangan Waktu</th>
                        <th className="py-3 px-5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visiblePriority.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/90 transition-colors">
                          <td className="py-3.5 px-5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                                item.badgeTone === 'rose'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {item.badgeTone === 'rose' ? (
                                <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              ) : (
                                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              )}
                              {item.badgeLabel}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="font-mono text-xs font-bold text-[#0F172A] bg-slate-100 rounded-md px-2 py-1">
                              {item.code}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 min-w-[240px]">
                            <p className="font-semibold text-[#0F172A] leading-snug">{item.title}</p>
                            <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                              {item.subtitle}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`text-xs font-bold tabular-nums ${
                                item.ageTone === 'rose' ? 'text-rose-700' : 'text-amber-700'
                              }`}
                            >
                              {item.ageLabel}
                            </span>
                          </td>
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onNavigate(item.target)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#1E3A5F] hover:bg-[#0F172A] hover:border-[#0F172A] hover:text-white transition-colors min-h-[36px]"
                            >
                              {item.actionLabel}
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Daftar Kartu Responsif untuk Mobile (< md) */}
                <ul className="md:hidden divide-y divide-slate-100">
                  {visiblePriority.map((item) => (
                    <li key={item.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold ${
                              item.badgeTone === 'rose'
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {item.badgeLabel}
                          </span>
                          <span className="font-mono text-xs font-bold text-[#0F172A] bg-slate-100 rounded-md px-1.5 py-0.5">
                            {item.code}
                          </span>
                        </div>
                        <span
                          className={`text-xs font-bold tabular-nums whitespace-nowrap shrink-0 ${
                            item.ageTone === 'rose' ? 'text-rose-700' : 'text-amber-700'
                          }`}
                        >
                          {item.ageLabel}
                        </span>
                      </div>

                      <div>
                        <p className="text-sm font-semibold text-[#0F172A] leading-snug">
                          {item.title}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 leading-snug">{item.subtitle}</p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onNavigate(item.target)}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-[#1E3A5F] hover:bg-[#0F172A] hover:border-[#0F172A] hover:text-white transition-colors min-h-[44px]"
                      >
                        {item.actionLabel}
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>

                {filteredPriority.length > visiblePriority.length && (
                  <div className="px-5 py-3 bg-slate-50/80 border-t border-slate-100 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Menampilkan <strong className="text-[#0F172A]">{visiblePriority.length}</strong>{' '}
                      dari <strong className="text-[#0F172A]">{filteredPriority.length}</strong>{' '}
                      item prioritas.
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate(
                          priorityFilter === 'BA_MENUNGGU'
                            ? 'persetujuan'
                            : priorityFilter === 'KEPUTUSAN'
                              ? 'tayang'
                              : priorityFilter === 'LEWAT_AKHIR'
                                ? 'order'
                                : 'tugas'
                        )
                      }
                      className="font-semibold text-[#0D9488] hover:text-[#1E3A5F] transition-colors"
                    >
                      Lihat semua di modul terkait
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </>
      ) : (
        /* Tampilan Khusus Petugas Lapangan dengan KPI & Konten Sesuai Proses Bisnis */
        <>
          <section
            aria-label="Ringkasan indikator petugas lapangan"
            className="mt-0 lg:-mt-6 relative z-20 lg:px-3"
          >
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {fieldKpis.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.label}
                    type="button"
                    onClick={card.action}
                    className={`group text-left cc-card-hover ${card.accentClass} p-4 sm:p-5 flex flex-col justify-between gap-3.5`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <span
                        className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 ${card.iconClass}`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span
                        className={`inline-flex items-center rounded-lg px-2 py-1 text-[10px] font-semibold tabular-nums whitespace-nowrap ${card.pctTone}`}
                      >
                        {card.pctLabel}
                      </span>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-end justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-500 truncate">
                            {card.label}
                          </p>
                          <p
                            className={`mt-1 text-2xl sm:text-3xl font-bold tabular-nums tracking-tight leading-none ${card.valueClass}`}
                          >
                            {card.value}
                          </p>
                        </div>
                        <ArrowUpRight
                          className="h-4 w-4 text-slate-300 group-hover:text-[#0D9488] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0 mb-1"
                          aria-hidden="true"
                        />
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${card.value > 0 ? Math.max(card.ratio, 8) : 0}%`,
                            backgroundColor: card.barColor,
                          }}
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">{card.sub}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="cc-card card-accent-teal p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-4">
                <CircularProgressRing
                  percent={myProgressPct}
                  size={68}
                  strokeWidth={7}
                  color="#0D9488"
                  label="Progres Tugas"
                  sublabel="Selesai"
                />
                <div>
                  <h3 className="text-base font-bold text-[#0F172A]">Tugas Aktif Anda</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {myCompletedCount} selesai dari {myTotalCount} tugas · {overdueTugas.length} terlambat.
                  </p>
                </div>
              </div>
            <button
              type="button"
              onClick={() => onNavigate('tugas')}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1E3A5F] transition-colors min-h-[44px] whitespace-nowrap shrink-0"
            >
              Lihat Semua Tugas
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <ul className="divide-y divide-slate-100">
            {myActiveTasks.slice(0, 6).map((t) => {
              const isOverdue = t.tanggal_jadwal < today;
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate('tugas')}
                    className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/90 rounded-xl px-3 -mx-3 transition-colors min-h-[68px]"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-sm font-bold text-[#0F172A]">
                        {armadaMap.get(t.armada_id) || t.armada_id}
                        <span className="ml-2 font-sans text-xs font-semibold text-[#1E3A5F]">
                          {t.jenis}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {boMap.get(t.baris_order_id)?.brand || '-'} ·{' '}
                        {depoMap.get(t.depo_pool_id) || '-'}
                      </p>
                    </div>
                    <div className="text-right text-xs shrink-0 space-y-1">
                      <p className="font-semibold text-[#0F172A] tabular-nums">
                        {formatTanggalID(t.tanggal_jadwal)}
                      </p>
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          isOverdue
                            ? 'bg-rose-50 text-rose-700'
                            : t.status === 'BA_DIKIRIM'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-teal-50 text-teal-800'
                        }`}
                      >
                        {TUGAS_STATUS_LABEL[t.status]}
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
            {myActiveTasks.length === 0 && (
              <li className="py-10 text-center text-sm text-slate-500">
                <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto mb-2" aria-hidden="true" />
                Tidak ada tugas aktif untuk Anda saat ini.
              </li>
            )}
          </ul>
          </section>
        </>
      )}

      {/* 5. Ringkasan Armada Master + Informasi Sistem & Akses Cepat */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {!isFieldOnly && (
          <div className="lg:col-span-7 cc-card card-accent-indigo p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div>
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-bold text-[#0F172A]">Profil Armada &amp; Master Data</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Kapasitas master aktif dan sebaran armada per tipe bus.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('master')}
                  className="text-xs font-semibold text-[#1E3A5F] hover:text-[#0D9488] transition-colors whitespace-nowrap shrink-0"
                >
                  Kelola Master
                </button>
              </div>

              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'Armada Master', value: activeArmada },
                  { label: 'Rute Aktif', value: activeRute },
                  { label: 'Total Renop', value: totalRenop },
                  { label: 'Jenis Media', value: activeMediaCount },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl bg-slate-50/90 border border-slate-200/80 px-3.5 py-3"
                  >
                    <p className="text-2xl font-bold text-[#0F172A] tabular-nums leading-none">
                      {stat.value}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500 mt-1.5">{stat.label}</p>
                  </div>
                ))}
              </div>
            </div>

            <FleetBreakdownBars data={data} />
          </div>
        )}

        <div
          className={`${
            !isFieldOnly ? 'lg:col-span-5' : 'lg:col-span-12'
          } cc-card card-accent-blue p-5 sm:p-6 flex flex-col justify-between gap-5`}
        >
          <div>
            <div className="pb-3 border-b border-slate-100 mb-2">
              <h3 className="text-base font-bold text-[#0F172A]">Informasi Sistem</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Status koneksi penyimpanan lokal dan server.
              </p>
            </div>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="py-3 flex items-center justify-between gap-4">
                <dt className="text-slate-600 flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-[#0D9488] shrink-0" aria-hidden="true" />
                  Sumber Data
                </dt>
                <dd className="font-semibold text-[#0F172A]">
                  {IS_DEMO_MODE ? 'Demo (Memori)' : 'Google Sheets'}
                </dd>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <dt className="text-slate-600 flex items-center gap-2.5">
                  <Smartphone className="h-4 w-4 text-[#1E3A5F] shrink-0" aria-hidden="true" />
                  Penyimpanan Persisten
                </dt>
                <dd
                  className={`font-semibold ${
                    persistentGranted ? 'text-emerald-700' : 'text-slate-800'
                  }`}
                >
                  {persistentGranted ? 'Aktif' : 'Standar Browser'}
                </dd>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <dt className="text-slate-600 flex items-center gap-2.5">
                  <FileSpreadsheet className="h-4 w-4 text-[#1E3A5F] shrink-0" aria-hidden="true" />
                  Cache Lokal
                </dt>
                <dd className="font-medium text-[#0F172A] tabular-nums text-right">
                  {cacheUpdatedAt ? formatTanggalID(cacheUpdatedAt, true) : 'Baru saja'}
                </dd>
              </div>
              {!isFieldOnly ? (
                <div className="py-3 flex items-center justify-between gap-4">
                  <dt className="text-slate-600 flex items-center gap-2.5">
                    <MonitorPlay className="h-4 w-4 text-[#0D9488] shrink-0" aria-hidden="true" />
                    Data Tayang Terakhir
                  </dt>
                  <dd
                    className={`font-medium tabular-nums text-right ${
                      lastUploadDate ? 'text-[#0F172A]' : 'text-amber-700'
                    }`}
                  >
                    {lastUploadDate ? formatTanggalID(lastUploadDate) : 'Belum ada'}
                  </dd>
                </div>
              ) : (
                <div className="py-3 flex items-center justify-between gap-4">
                  <dt className="text-slate-600 flex items-center gap-2.5">
                    <UploadCloud
                      className={`h-4 w-4 shrink-0 ${
                        pendingQueueCount > 0 ? 'text-amber-600' : 'text-emerald-600'
                      }`}
                      aria-hidden="true"
                    />
                    Antrean Unggah Offline
                  </dt>
                  <dd
                    className={`font-semibold tabular-nums text-right ${
                      pendingQueueCount > 0 ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {pendingQueueCount > 0 ? `${pendingQueueCount} item menunggu` : 'Semua terkirim'}
                  </dd>
                </div>
              )}
              {user.peran === 'ADMIN' && (
                <div className="py-3 flex items-center justify-between gap-4">
                  <dt className="text-slate-600 flex items-center gap-2.5">
                    <Users className="h-4 w-4 text-[#1E3A5F] shrink-0" aria-hidden="true" />
                    Akun Terdaftar
                  </dt>
                  <dd className="font-semibold text-[#0F172A] tabular-nums">
                    {data.pengguna ? data.pengguna.length : 0} pengguna
                  </dd>
                </div>
              )}
            </dl>
          </div>

          {!isFieldOnly ? (
            <div className="pt-4 border-t border-slate-100">
              <p className="text-xs font-bold text-[#0F172A] mb-3">Akses Cepat</p>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  {
                    label: 'Master Data',
                    sub: 'Armada, rute & media',
                    icon: Database,
                    id: 'master' as NavSection,
                  },
                  {
                    label: 'Verifikasi Tayang',
                    sub: 'Impor & matriks',
                    icon: MonitorPlay,
                    id: 'tayang' as NavSection,
                  },
                  {
                    label: 'Laporan',
                    sub: '7 format Excel/PDF',
                    icon: FileBarChart2,
                    id: 'laporan' as NavSection,
                  },
                  {
                    label: 'Audit Log',
                    sub: 'Riwayat aktivitas',
                    icon: History,
                    id: 'audit' as NavSection,
                  },
                ].map((link) => {
                  const Icon = link.icon;
                  return (
                    <button
                      key={link.id}
                      type="button"
                      onClick={() => onNavigate(link.id)}
                      className="group text-left rounded-xl border border-slate-200 bg-slate-50/75 p-3 hover:bg-white hover:border-[#0D9488]/45 hover:shadow-xs transition-all min-h-[70px]"
                    >
                      <Icon
                        className="h-4 w-4 text-[#1E3A5F] group-hover:text-[#0D9488] transition-colors mb-2"
                        aria-hidden="true"
                      />
                      <p className="text-xs font-semibold text-[#0F172A] truncate">{link.label}</p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">{link.sub}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="pt-4 border-t border-slate-100">
              <p className="text-xs font-bold text-[#0F172A] mb-3">Akses Cepat Lapangan</p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigate('tugas')}
                  className="group text-left rounded-xl border border-slate-200 bg-slate-50/75 p-3 hover:bg-white hover:border-[#0D9488]/45 hover:shadow-xs transition-all min-h-[70px]"
                >
                  <CalendarClock
                    className="h-4 w-4 text-[#1E3A5F] group-hover:text-[#0D9488] transition-colors mb-2"
                    aria-hidden="true"
                  />
                  <p className="text-xs font-semibold text-[#0F172A] truncate">Tugas Saya</p>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {myActiveTasks.length} tugas aktif
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('antrean')}
                  className="group text-left rounded-xl border border-slate-200 bg-slate-50/75 p-3 hover:bg-white hover:border-[#0D9488]/45 hover:shadow-xs transition-all min-h-[70px]"
                >
                  <UploadCloud
                    className="h-4 w-4 text-[#1E3A5F] group-hover:text-[#0D9488] transition-colors mb-2"
                    aria-hidden="true"
                  />
                  <p className="text-xs font-semibold text-[#0F172A] truncate">Antrean Unggah</p>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {pendingQueueCount > 0 ? `${pendingQueueCount} menunggu kirim` : 'Sinkronisasi offline'}
                  </p>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
