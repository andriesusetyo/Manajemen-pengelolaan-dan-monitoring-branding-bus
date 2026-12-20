import React from 'react';
import {
  ArrowRight,
  ClipboardList,
  Database,
  ShieldCheck,
  Smartphone,
  Users,
  FileSpreadsheet,
  CalendarClock,
  AlertTriangle,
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

  // Metrik operasional Beranda Koordinator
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

  // Tugas belum selesai untuk Petugas
  const myActiveTasks = tugas
    .filter((t) => t.aktif && !['DISETUJUI', 'DIBATALKAN'].includes(t.status))
    .sort((a, b) => a.tanggal_jadwal.localeCompare(b.tanggal_jadwal));

  const armadaMap = new Map(master.Armada.map((a) => [a.id, a.nomor_body]));
  const depoMap = new Map(master.DepoPool.map((d) => [d.id, d.nama]));
  const boMap = new Map(barisOrders.map((b) => [b.id, b]));

  return (
    <div className="space-y-8">
      {/* Banner Sambutan */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#005EA8] mb-2">
            Tahap 4 · Monitoring Tayang, Keputusan & Laporan · {IS_DEMO_MODE ? 'Mode Demo' : 'Google Sheets'}
          </p>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight" style={{ textWrap: 'balance' }}>
            Selamat datang, {user.nama}
          </h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Peran aktif: <strong className="text-slate-900">{PERAN_LABEL[user.peran]}</strong>
            {user.bidang ? ` · ${user.bidang}` : ''}
            {user.nik ? ` · NIK ${user.nik}` : ''}.{' '}
            {isFieldOnly
              ? `Anda memiliki ${myActiveTasks.length} tugas aktif yang perlu ditangani atau dilaporkan bila terjadi kunjungan gagal.`
              : 'Pantau ringkasan order, bus aktif, tugas terlambat, dan kelengkapan data unggahan dari satu layar.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 shrink-0">
          {!isFieldOnly ? (
            <>
              <button
                type="button"
                onClick={() => onNavigate('order')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#005EA8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0B3A6E] transition-colors min-h-[44px] whitespace-nowrap"
              >
                <ClipboardList className="h-4 w-4" aria-hidden="true" />
                Kelola Order
              </button>
              <button
                type="button"
                onClick={() => onNavigate('ketersediaan')}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors min-h-[44px] whitespace-nowrap"
              >
                Cek Ketersediaan
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('tugas')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#005EA8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0B3A6E] transition-colors min-h-[44px] whitespace-nowrap"
            >
              Buka Tugas Saya
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </section>

      {/* Kartu Operasional Beranda Koordinator / Petugas */}
      {!isFieldOnly ? (
        <section aria-label="Ringkasan operasional">
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
            {[
              { label: 'Order Berjalan', value: runningOrders, sub: 'aktif', action: () => onNavigate('order') },
              { label: 'Bus Aktif', value: activeBusIds.size, sub: 'sedang tayang', action: () => onNavigate('order') },
              { label: 'Perlu Keputusan', value: needDecisionCount, sub: 'unit media', warn: needDecisionCount > 0, action: () => onNavigate('tayang') },
              { label: 'Lewat Tgl Akhir', value: overdueLines.length, sub: 'baris order', warn: overdueLines.length > 0, action: () => onNavigate('order') },
              { label: 'BA Menunggu', value: baWaitingCount, sub: 'persetujuan', warn: baWaitingCount > 0, action: () => onNavigate('persetujuan') },
              { label: 'Tugas Terlambat', value: overdueTugas.length, sub: 'perlu jadwal ulang', warn: overdueTugas.length > 0, action: () => onNavigate('tugas') },
              {
                label: 'Data Terakhir',
                value: lastUploadDate ? formatTanggalID(lastUploadDate) : 'Belum ada',
                sub: 'unggahan tayang',
                isText: true,
                warn: !lastUploadDate,
                action: () => onNavigate('tayang'),
              },
            ].map((card) => (
              <button
                key={card.label}
                type="button"
                onClick={card.action}
                className="text-left rounded-xl border border-slate-200 bg-white px-4 py-4 hover:border-[#005EA8]/50 transition-colors"
              >
                <p className="text-xs font-medium text-slate-500">{card.label}</p>
                <p
                  className={`mt-1.5 font-bold tabular-nums ${
                    card.isText ? 'text-sm leading-8' : 'text-2xl'
                  } ${card.warn ? 'text-[#F47920]' : 'text-slate-900'}`}
                >
                  {card.value}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">{card.sub}</p>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-slate-900">Tugas Aktif Anda</h3>
            <button
              type="button"
              onClick={() => onNavigate('tugas')}
              className="text-xs font-semibold text-[#005EA8] hover:underline"
            >
              Lihat semua
            </button>
          </div>
          <ul className="divide-y divide-slate-100">
            {myActiveTasks.slice(0, 5).map((t) => (
              <li key={t.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                <div>
                  <p className="font-mono font-bold text-slate-900">
                    {armadaMap.get(t.armada_id) || t.armada_id}{' '}
                    <span className="font-sans text-xs font-semibold text-[#0B3A6E]">{t.jenis}</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    {boMap.get(t.baris_order_id)?.brand || '-'} · {depoMap.get(t.depo_pool_id) || '-'}
                  </p>
                </div>
                <div className="text-right text-xs">
                  <p className="font-medium text-slate-900 tabular-nums">{formatTanggalID(t.tanggal_jadwal)}</p>
                  <p className={t.tanggal_jadwal < today ? 'text-red-700 font-semibold' : 'text-slate-500'}>
                    {TUGAS_STATUS_LABEL[t.status]}
                  </p>
                </div>
              </li>
            ))}
            {myActiveTasks.length === 0 && (
              <li className="py-6 text-center text-sm text-slate-500">
                Tidak ada tugas aktif untuk Anda saat ini.
              </li>
            )}
          </ul>
        </section>
      )}

      {/* Dua Kolom: Perlu Tindak Lanjut & Ringkasan Sistem */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-slate-900">Perlu Tindak Lanjut</h3>
            {!isFieldOnly && (
              <button
                type="button"
                onClick={() => onNavigate('tugas')}
                className="text-xs font-semibold text-[#005EA8] hover:underline"
              >
                Buka Tugas & Jadwal
              </button>
            )}
          </div>

          {overdueTugas.length === 0 && overdueLines.length === 0 ? (
            <p className="text-sm text-slate-600 py-2">
              Tidak ada tugas terlambat atau baris order yang melewati tanggal akhir saat ini.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {overdueTugas.map((t) => (
                <li key={t.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <CalendarClock className="h-4 w-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="font-medium text-slate-900">
                        Tugas terlambat: <span className="font-mono">{armadaMap.get(t.armada_id)}</span> ({t.jenis})
                      </p>
                      <p className="text-xs text-slate-500">
                        Jadwal {formatTanggalID(t.tanggal_jadwal)} · {depoMap.get(t.depo_pool_id) || '-'}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-red-700 tabular-nums whitespace-nowrap">
                    +{diffDaysISO(today, t.tanggal_jadwal)} hari
                  </span>
                </li>
              ))}
              {overdueLines.map((b) => (
                <li key={b.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="font-medium text-slate-900">
                        Lewat tanggal akhir: {b.brand}
                      </p>
                      <p className="text-xs text-slate-500">
                        Akhir patokan {formatTanggalID(b.tanggal_akhir)} ·{' '}
                        {b.target_tayang ? `Target ${b.target_tayang} tayang` : 'Order periode'}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-amber-800 tabular-nums whitespace-nowrap">
                    +{diffDaysISO(today, b.tanggal_akhir)} hari
                  </span>
                </li>
              ))}
            </ul>
          )}

          {!isFieldOnly && (
            <div className="pt-4 border-t border-slate-100 grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg bg-slate-50 py-3 px-2">
                <p className="text-lg font-bold text-slate-900 tabular-nums">{activeArmada}</p>
                <p className="text-[11px] text-slate-500">Armada Master</p>
              </div>
              <div className="rounded-lg bg-slate-50 py-3 px-2">
                <p className="text-lg font-bold text-slate-900 tabular-nums">{activeRute}</p>
                <p className="text-[11px] text-slate-500">Rute Aktif</p>
              </div>
              <div className="rounded-lg bg-slate-50 py-3 px-2">
                <p className="text-lg font-bold text-slate-900 tabular-nums">{totalRenop}</p>
                <p className="text-[11px] text-slate-500">Total Renop</p>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="text-base font-bold text-slate-900 mb-4">Status Perangkat & Akses Cepat</h3>
          <dl className="divide-y divide-slate-100 text-sm">
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-slate-600 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#005EA8] shrink-0" aria-hidden="true" />
                Mode Data
              </dt>
              <dd className="font-medium text-slate-900">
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
                Cache Master Lokal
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

          {!isFieldOnly && (
            <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onNavigate('master')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[40px]"
              >
                <Database className="h-3.5 w-3.5" aria-hidden="true" />
                Master Data
              </button>
              <button
                type="button"
                onClick={() => onNavigate('audit')}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[40px]"
              >
                Audit Log
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
