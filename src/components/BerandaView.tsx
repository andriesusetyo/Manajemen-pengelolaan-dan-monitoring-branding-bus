import React from 'react';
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
} from 'lucide-react';
import { IS_DEMO_MODE } from '../config';
import type { BootstrapData, NavSection } from '../types';
import { diffDaysISO, todayWIB, TUGAS_STATUS_LABEL } from '../lib/availability';
import { formatTanggalID, PERAN_LABEL } from '../lib/utils';
import {
  FleetBreakdownBars,
  TayangTrendChart,
  UnitStatusDonut,
} from './dashboard/DashboardCharts';

import heroBusImage from '../assets/images/hero_transjakarta_command_1797753778512.jpg';

interface BerandaViewProps {
  data: BootstrapData;
  cacheUpdatedAt: string | null;
  persistentGranted: boolean;
  onNavigate: (section: NavSection) => void;
}

export const BerandaView: React.FC<BerandaViewProps> = ({
  data,
  cacheUpdatedAt,
  persistentGranted,
  onNavigate,
}) => {
  const { user, master, orders, barisOrders, unitMedia, tugas, lastUploadDate } = data;
  const today = todayWIB();
  const isFieldOnly = user.peran === 'PETUGAS';

  // Metrik operasional nyata
  const runningOrders = orders.filter((o) => o.aktif && o.status === 'BERJALAN').length;
  const totalOrders = Math.max(orders.filter((o) => o.aktif).length, 1);
  const activeBusIds = new Set(
    unitMedia.filter((u) => u.aktif && u.status === 'AKTIF').map((u) => u.armada_id)
  );
  const needDecisionCount = unitMedia.filter((u) => u.aktif && u.status === 'MENUNGGU_KEPUTUSAN').length;
  const baWaitingCount = tugas.filter((t) => t.aktif && t.status === 'BA_DIKIRIM').length;
  const totalUnits = Math.max(unitMedia.filter((u) => u.aktif).length, 1);

  const overdueTugas = tugas.filter(
    (t) =>
      t.aktif &&
      t.tanggal_jadwal < today &&
      ['DIJADWALKAN', 'BERLANGSUNG', 'PERLU_REVISI'].includes(t.status)
  );

  const overdueLines = barisOrders.filter((b) => {
    if (!b.aktif || b.tanggal_akhir >= today) return false;
    return unitMedia.some(
      (u) => u.aktif && u.baris_order_id === b.id && !['DILEPAS', 'DIGANTI'].includes(u.status)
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
  const myActiveTasks = tugas
    .filter((t) => t.aktif && !['DISETUJUI', 'DIBATALKAN'].includes(t.status))
    .sort((a, b) => a.tanggal_jadwal.localeCompare(b.tanggal_jadwal));

  const armadaMap = new Map(master.Armada.map((a) => [a.id, a.nomor_body]));
  const depoMap = new Map(master.DepoPool.map((d) => [d.id, d.nama]));
  const boMap = new Map(barisOrders.map((b) => [b.id, b]));

  const primaryKpis = [
    {
      label: 'Order Berjalan',
      value: runningOrders,
      sub: `dari ${orders.filter((o) => o.aktif).length} total order`,
      ratio: Math.min((runningOrders / totalOrders) * 100, 100),
      barColor: '#005EA8',
      icon: ClipboardList,
      iconClass: 'bg-[#005EA8]/10 text-[#005EA8]',
      valueClass: 'text-slate-900',
      action: () => onNavigate('order'),
    },
    {
      label: 'Bus Sedang Tayang',
      value: activeBusIds.size,
      sub: activeArmada > 0 ? `${Math.round((activeBusIds.size / activeArmada) * 100)}% dari master armada` : 'unit aktif di rute',
      ratio: activeArmada > 0 ? Math.min((activeBusIds.size / activeArmada) * 100, 100) : 0,
      barColor: '#059669',
      icon: Bus,
      iconClass: 'bg-emerald-50 text-emerald-700',
      valueClass: 'text-slate-900',
      action: () => onNavigate('order'),
    },
    {
      label: 'Perlu Keputusan',
      value: needDecisionCount,
      sub: 'perpanjangan / stop / ganti',
      ratio: Math.min((needDecisionCount / totalUnits) * 100, 100),
      barColor: '#D97706',
      icon: AlertTriangle,
      iconClass: needDecisionCount > 0 ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-500',
      valueClass: needDecisionCount > 0 ? 'text-amber-700' : 'text-slate-900',
      action: () => onNavigate('tayang'),
    },
    {
      label: 'BA Menunggu Persetujuan',
      value: baWaitingCount,
      sub: 'berita acara dikirim petugas',
      ratio: Math.min((baWaitingCount / Math.max(tugas.filter((t) => t.aktif).length, 1)) * 100, 100),
      barColor: '#F47920',
      icon: FileCheck2,
      iconClass: baWaitingCount > 0 ? 'bg-[#F47920]/12 text-[#C85A0D]' : 'bg-slate-100 text-slate-500',
      valueClass: baWaitingCount > 0 ? 'text-[#C85A0D]' : 'text-slate-900',
      action: () => onNavigate('persetujuan'),
    },
  ];

  const secondaryKpis = [
    {
      label: 'Lewat Tanggal Akhir',
      value: `${overdueLines.length} baris`,
      sub: 'perlu pelepasan atau perpanjangan',
      warn: overdueLines.length > 0,
      action: () => onNavigate('order'),
    },
    {
      label: 'Tugas Terlambat',
      value: `${overdueTugas.length} tugas`,
      sub: 'perlu dijadwalkan ulang',
      warn: overdueTugas.length > 0,
      action: () => onNavigate('tugas'),
    },
    {
      label: 'Data Tayang Terakhir',
      value: lastUploadDate ? formatTanggalID(lastUploadDate) : 'Belum ada',
      sub: 'unggahan verifikasi harian',
      warn: !lastUploadDate,
      action: () => onNavigate('tayang'),
    },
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

      {/* KPI Utama + Strip Sekunder */}
      {!isFieldOnly ? (
        <>
          <section aria-label="Ringkasan operasional" className="space-y-3">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {primaryKpis.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.label}
                    type="button"
                    onClick={card.action}
                    className="group text-left rounded-2xl tj-card-interactive p-4 sm:p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 ${card.iconClass}`}>
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <ArrowUpRight
                        className="h-4 w-4 text-slate-300 group-hover:text-[#005EA8] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0"
                        aria-hidden="true"
                      />
                    </div>
                    <div className="space-y-2">
                      <div>
                        <p className="text-xs font-medium text-slate-500">{card.label}</p>
                        <p className={`mt-1 text-2xl sm:text-3xl font-bold tabular-nums tracking-tight ${card.valueClass}`}>
                          {card.value}
                        </p>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${card.value > 0 ? Math.max(card.ratio, 8) : 0}%`,
                            backgroundColor: card.barColor,
                          }}
                        />
                      </div>
                      <p className="text-[11px] text-slate-400">{card.sub}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {secondaryKpis.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.action}
                  className="text-left rounded-xl tj-card-interactive px-4 py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-500 truncate">{item.label}</p>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">{item.sub}</p>
                  </div>
                  <span
                    className={`text-sm sm:text-base font-bold tabular-nums whitespace-nowrap shrink-0 ${
                      item.warn ? 'text-[#C85A0D]' : 'text-slate-900'
                    }`}
                  >
                    {item.value}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* Baris Visualisasi Data Nyata */}
          <section aria-label="Visualisasi operasional" className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-7">
              <TayangTrendChart data={data} onNavigate={onNavigate} />
            </div>
            <div className="lg:col-span-5">
              <UnitStatusDonut data={data} onNavigate={onNavigate} />
            </div>
          </section>
        </>
      ) : (
        <section className="rounded-2xl tj-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-900">Tugas Aktif Anda</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Ketuk tugas untuk melihat detail atau mulai pengisian berita acara.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tugas')}
              className="text-xs font-semibold text-[#005EA8] hover:underline whitespace-nowrap shrink-0"
            >
              Lihat semua
            </button>
          </div>
          <ul className="divide-y divide-slate-100">
            {myActiveTasks.slice(0, 6).map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => onNavigate('tugas')}
                  className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 rounded-xl px-3 -mx-3 transition-colors min-h-[64px]"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-bold text-slate-900">
                      {armadaMap.get(t.armada_id) || t.armada_id}
                      <span className="ml-2 font-sans text-xs font-medium text-[#0B3A6E]">
                        {t.jenis}
                      </span>
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {boMap.get(t.baris_order_id)?.brand || '-'} · {depoMap.get(t.depo_pool_id) || '-'}
                    </p>
                  </div>
                  <div className="text-right text-xs shrink-0">
                    <p className="font-semibold text-slate-900 tabular-nums">{formatTanggalID(t.tanggal_jadwal)}</p>
                    <p className={t.tanggal_jadwal < today ? 'text-red-700 font-semibold' : 'text-slate-500'}>
                      {TUGAS_STATUS_LABEL[t.status]}
                    </p>
                  </div>
                </button>
              </li>
            ))}
            {myActiveTasks.length === 0 && (
              <li className="py-10 text-center text-sm text-slate-500">
                <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto mb-2" aria-hidden="true" />
                Tidak ada tugas aktif untuk Anda saat ini.
              </li>
            )}
          </ul>
        </section>
      )}

      {/* Dua Kolom: Perlu Tindak Lanjut & Distribusi Armada + Informasi Sistem */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 rounded-2xl tj-card p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Perlu Tindak Lanjut</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Prioritas jadwal terlambat dan masa tayang berakhir.
                </p>
              </div>
              {!isFieldOnly && (
                <button
                  type="button"
                  onClick={() => onNavigate('tugas')}
                  className="text-xs font-semibold text-[#005EA8] hover:underline whitespace-nowrap shrink-0"
                >
                  Buka Tugas
                </button>
              )}
            </div>

            {overdueTugas.length === 0 && overdueLines.length === 0 ? (
              <div className="py-5 flex items-center gap-3.5 text-sm text-slate-600">
                <span className="h-11 w-11 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-semibold text-slate-900">Semua jadwal terkendali</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tidak ada tugas terlambat atau baris order melewati tanggal akhir saat ini.
                  </p>
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {overdueTugas.map((t) => (
                  <li key={t.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="h-9 w-9 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0 mt-0.5">
                        <CalendarClock className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 truncate">
                          Tugas terlambat: <span className="font-mono">{armadaMap.get(t.armada_id)}</span> ({t.jenis})
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Jadwal {formatTanggalID(t.tanggal_jadwal)} · {depoMap.get(t.depo_pool_id) || '-'}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-red-700 tabular-nums whitespace-nowrap shrink-0">
                      +{diffDaysISO(today, t.tanggal_jadwal)} hari
                    </span>
                  </li>
                ))}
                {overdueLines.map((b) => (
                  <li key={b.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="h-9 w-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                        <Clock className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 truncate">
                          Lewat tanggal akhir: {b.brand}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Akhir patokan {formatTanggalID(b.tanggal_akhir)} ·{' '}
                          {b.target_tayang ? `Target ${b.target_tayang} tayang` : 'Order periode'}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-amber-800 tabular-nums whitespace-nowrap shrink-0">
                      +{diffDaysISO(today, b.tanggal_akhir)} hari
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {!isFieldOnly && (
            <div className="space-y-4">
              <div className="pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <p className="text-2xl font-bold text-[#0B3A6E] tabular-nums">{activeArmada}</p>
                  <p className="text-xs text-slate-500">Armada Master</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-[#0B3A6E] tabular-nums">{activeRute}</p>
                  <p className="text-xs text-slate-500">Rute Aktif</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-[#0B3A6E] tabular-nums">{totalRenop}</p>
                  <p className="text-xs text-slate-500">Total Renop</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-[#0B3A6E] tabular-nums">{activeMediaCount}</p>
                  <p className="text-xs text-slate-500">Jenis Media</p>
                </div>
              </div>
              <FleetBreakdownBars data={data} />
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-2xl tj-card p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="pb-3 border-b border-slate-100 mb-3">
              <h3 className="text-base font-bold text-slate-900">Informasi Sistem</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Status koneksi penyimpanan lokal dan server.
              </p>
            </div>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="py-3 flex items-center justify-between gap-4">
                <dt className="text-slate-600 flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-[#005EA8] shrink-0" aria-hidden="true" />
                  Sumber Data
                </dt>
                <dd className="font-semibold text-slate-900">
                  {IS_DEMO_MODE ? 'Demo (Memori)' : 'Google Sheets'}
                </dd>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <dt className="text-slate-600 flex items-center gap-2.5">
                  <Smartphone className="h-4 w-4 text-[#005EA8] shrink-0" aria-hidden="true" />
                  Penyimpanan Persisten
                </dt>
                <dd className="font-medium text-slate-900">
                  {persistentGranted ? 'Aktif' : 'Standar Browser'}
                </dd>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <dt className="text-slate-600 flex items-center gap-2.5">
                  <FileSpreadsheet className="h-4 w-4 text-[#005EA8] shrink-0" aria-hidden="true" />
                  Cache Lokal
                </dt>
                <dd className="font-medium text-slate-900 tabular-nums text-right">
                  {cacheUpdatedAt ? formatTanggalID(cacheUpdatedAt, true) : 'Baru saja'}
                </dd>
              </div>
              {user.peran === 'ADMIN' && (
                <div className="py-3 flex items-center justify-between gap-4">
                  <dt className="text-slate-600 flex items-center gap-2.5">
                    <Users className="h-4 w-4 text-[#005EA8] shrink-0" aria-hidden="true" />
                    Akun Terdaftar
                  </dt>
                  <dd className="font-medium text-slate-900 tabular-nums">
                    {data.pengguna ? data.pengguna.length : 0} pengguna
                  </dd>
                </div>
              )}
            </dl>
          </div>

          {!isFieldOnly && (
            <div className="pt-4 border-t border-slate-100">
              <p className="text-xs font-semibold text-slate-700 mb-3">Akses Cepat</p>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { label: 'Master Data', sub: 'Armada, rute & media', icon: Database, id: 'master' as NavSection },
                  { label: 'Verifikasi Tayang', sub: 'Impor & matriks', icon: MonitorPlay, id: 'tayang' as NavSection },
                  { label: 'Laporan', sub: '7 format Excel/PDF', icon: FileBarChart2, id: 'laporan' as NavSection },
                  { label: 'Audit Log', sub: 'Riwayat aktivitas', icon: History, id: 'audit' as NavSection },
                ].map((link) => {
                  const Icon = link.icon;
                  return (
                    <button
                      key={link.id}
                      type="button"
                      onClick={() => onNavigate(link.id)}
                      className="group text-left rounded-xl border border-slate-200 bg-slate-50/70 p-3 hover:bg-white hover:border-[#005EA8]/40 hover:shadow-xs transition-all min-h-[68px]"
                    >
                      <Icon className="h-4 w-4 text-[#005EA8] mb-2" aria-hidden="true" />
                      <p className="text-xs font-semibold text-slate-900 group-hover:text-[#0B3A6E] truncate">
                        {link.label}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">{link.sub}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
