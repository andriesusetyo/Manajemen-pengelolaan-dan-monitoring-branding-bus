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

  // Metrik operasional
  const runningOrders = orders.filter((o) => o.aktif && o.status === 'BERJALAN').length;
  const activeBusIds = new Set(
    unitMedia.filter((u) => u.aktif && u.status === 'AKTIF').map((u) => u.armada_id)
  );
  const needDecisionCount = unitMedia.filter((u) => u.aktif && u.status === 'MENUNGGU_KEPUTUSAN').length;
  const baWaitingCount = tugas.filter((t) => t.aktif && t.status === 'BA_DIKIRIM').length;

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
      sub: 'kontrak aktif saat ini',
      icon: ClipboardList,
      iconClass: 'bg-[#005EA8]/10 text-[#005EA8]',
      valueClass: 'text-slate-900',
      action: () => onNavigate('order'),
    },
    {
      label: 'Bus Sedang Tayang',
      value: activeBusIds.size,
      sub: `dari ${activeArmada} armada terdaftar`,
      icon: Bus,
      iconClass: 'bg-emerald-50 text-emerald-700',
      valueClass: 'text-slate-900',
      action: () => onNavigate('order'),
    },
    {
      label: 'Perlu Keputusan',
      value: needDecisionCount,
      sub: 'unit menunggu tindak lanjut',
      icon: AlertTriangle,
      iconClass: needDecisionCount > 0 ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-500',
      valueClass: needDecisionCount > 0 ? 'text-amber-700' : 'text-slate-900',
      action: () => onNavigate('tayang'),
    },
    {
      label: 'BA Menunggu Persetujuan',
      value: baWaitingCount,
      sub: 'berita acara dikirim petugas',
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
      {/* Hero Banner Command Dashboard */}
      <section className="relative overflow-hidden rounded-2xl tj-hero text-white p-6 sm:p-8 shadow-[0_14px_34px_rgba(9,46,87,0.16)]">
        <svg
          aria-hidden="true"
          viewBox="0 0 600 260"
          className="pointer-events-none absolute -right-8 -bottom-10 w-[340px] sm:w-[440px] h-auto opacity-[0.14]"
          fill="none"
        >
          <circle cx="470" cy="180" r="145" stroke="white" strokeWidth="20" />
          <path d="M120 245 L510 40" stroke="#5FD0FF" strokeWidth="18" strokeLinecap="round" />
          <path d="M230 250 Q380 175 560 95" stroke="#F47920" strokeWidth="12" strokeLinecap="round" />
        </svg>

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-sky-200 mb-2">
              {PERAN_LABEL[user.peran]}
              {user.bidang ? ` · ${user.bidang}` : ''}
              {user.nik ? ` · NIK ${user.nik}` : ''}
              {IS_DEMO_MODE ? ' · Mode Demo' : ''}
            </p>
            <h2
              className="text-2xl sm:text-3xl font-bold text-white tracking-tight leading-tight"
              style={{ textWrap: 'balance' }}
            >
              Selamat datang, {user.nama}
            </h2>
            <p className="mt-2.5 text-sm text-sky-100/90 leading-relaxed max-w-xl">
              {isFieldOnly
                ? `Anda memiliki ${myActiveTasks.length} tugas aktif yang perlu dikerjakan atau dilaporkan bila ada kendala kunjungan di depo.`
                : 'Ringkasan operasional branding armada bus, status berita acara lapangan, dan pemantauan tayang harian.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            {!isFieldOnly ? (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('order')}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#0B3A6E] hover:bg-sky-50 transition-colors min-h-[44px] whitespace-nowrap shadow-xs"
                >
                  <ClipboardList className="h-4 w-4" aria-hidden="true" />
                  Kelola Order
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('tayang')}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/20 transition-colors min-h-[44px] whitespace-nowrap"
                >
                  Verifikasi Tayang
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('tugas')}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#0B3A6E] hover:bg-sky-50 transition-colors min-h-[44px] whitespace-nowrap shadow-xs"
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
                    <span className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${card.iconClass}`}>
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <ArrowUpRight
                      className="h-4 w-4 text-slate-300 group-hover:text-[#005EA8] transition-colors shrink-0"
                      aria-hidden="true"
                    />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500">{card.label}</p>
                    <p className={`mt-1 text-2xl sm:text-3xl font-bold tabular-nums tracking-tight ${card.valueClass}`}>
                      {card.value}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">{card.sub}</p>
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
      ) : (
        <section className="rounded-2xl tj-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-slate-900">Tugas Aktif Anda</h3>
            <button
              type="button"
              onClick={() => onNavigate('tugas')}
              className="text-xs font-semibold text-[#005EA8] hover:underline whitespace-nowrap"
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
                  className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 rounded-lg px-2 -mx-2 transition-colors min-h-[60px]"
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
              <li className="py-8 text-center text-sm text-slate-500">
                <CheckCircle2 className="h-7 w-7 text-emerald-600 mx-auto mb-2" aria-hidden="true" />
                Tidak ada tugas aktif untuk Anda saat ini.
              </li>
            )}
          </ul>
        </section>
      )}

      {/* Dua Kolom: Perlu Tindak Lanjut & Status Sistem + Akses Cepat */}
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
              <div className="py-6 flex items-center gap-3 text-sm text-slate-600">
                <span className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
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
                      <span className="h-8 w-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shrink-0 mt-0.5">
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
                      <span className="h-8 w-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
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
            <div className="pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <p className="text-xl font-bold text-[#0B3A6E] tabular-nums">{activeArmada}</p>
                <p className="text-xs text-slate-500">Armada Master</p>
              </div>
              <div>
                <p className="text-xl font-bold text-[#0B3A6E] tabular-nums">{activeRute}</p>
                <p className="text-xs text-slate-500">Rute Aktif</p>
              </div>
              <div>
                <p className="text-xl font-bold text-[#0B3A6E] tabular-nums">{totalRenop}</p>
                <p className="text-xs text-slate-500">Total Renop</p>
              </div>
              <div>
                <p className="text-xl font-bold text-[#0B3A6E] tabular-nums">{activeMediaCount}</p>
                <p className="text-xs text-slate-500">Jenis Media</p>
              </div>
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
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-600 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#005EA8] shrink-0" aria-hidden="true" />
                  Sumber Data
                </dt>
                <dd className="font-semibold text-slate-900">
                  {IS_DEMO_MODE ? 'Demo (Memori)' : 'Google Sheets'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-600 flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-[#005EA8] shrink-0" aria-hidden="true" />
                  Penyimpanan Persisten
                </dt>
                <dd className="font-medium text-slate-900">
                  {persistentGranted ? 'Aktif' : 'Standar Browser'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-600 flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4 text-[#005EA8] shrink-0" aria-hidden="true" />
                  Cache Lokal
                </dt>
                <dd className="font-medium text-slate-900 tabular-nums text-right">
                  {cacheUpdatedAt ? formatTanggalID(cacheUpdatedAt, true) : 'Baru saja'}
                </dd>
              </div>
              {user.peran === 'ADMIN' && (
                <div className="py-2.5 flex items-center justify-between gap-4">
                  <dt className="text-slate-600 flex items-center gap-2">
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
              <p className="text-xs font-medium text-slate-500 mb-2.5">Akses Cepat</p>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: 'Master Data', icon: Database, id: 'master' as NavSection },
                  { label: 'Verifikasi Tayang', icon: MonitorPlay, id: 'tayang' as NavSection },
                  { label: 'Laporan', icon: FileBarChart2, id: 'laporan' as NavSection },
                  { label: 'Audit Log', icon: History, id: 'audit' as NavSection },
                ].map((link) => {
                  const Icon = link.icon;
                  return (
                    <button
                      key={link.id}
                      type="button"
                      onClick={() => onNavigate(link.id)}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-white hover:border-[#005EA8]/40 hover:text-[#0B3A6E] transition-colors min-h-[42px]"
                    >
                      <Icon className="h-4 w-4 text-[#005EA8] shrink-0" aria-hidden="true" />
                      <span className="truncate">{link.label}</span>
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
