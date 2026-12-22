import React, { useMemo, useState } from 'react';
import { BarChart3, ArrowRight, Bus } from 'lucide-react';
import type { BootstrapData, NavSection } from '../../types';
import { formatTanggalID } from '../../lib/utils';

interface ChartSectionProps {
  data: BootstrapData;
  onNavigate: (section: NavSection) => void;
}

interface CircularProgressRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  color: string;
  trackColor?: string;
  label?: string;
  sublabel?: string;
}

/**
 * Animated SVG Circular Progress Ring dinamis mengikuti persentase data asli.
 */
export const CircularProgressRing: React.FC<CircularProgressRingProps> = ({
  percent,
  size = 68,
  strokeWidth = 7,
  color,
  trackColor = '#E2E8F0',
  label,
  sublabel,
}) => {
  const safePct = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (safePct / 100) * circumference;
  const center = size / 2;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      aria-label={label ? `${label}: ${safePct}%` : `${safePct}%`}
    >
      <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full -rotate-90">
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          className="cc-ring-progress"
        />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-sm font-bold text-slate-900 tabular-nums leading-none">
          {safePct}%
        </span>
        {sublabel && (
          <span className="text-[9px] font-medium text-slate-400 mt-0.5 leading-none">
            {sublabel}
          </span>
        )}
      </div>
    </div>
  );
};

// Palet selaras: Deep Navy (#1E3A5F), Teal (#0D9488), Amber (#D97706), Emerald (#059669)
const STATUS_BUCKETS = [
  {
    key: 'AKTIF',
    label: 'Aktif Tayang',
    color: '#0D9488',
    matches: (s: string) => s === 'AKTIF',
  },
  {
    key: 'KEPUTUSAN',
    label: 'Menunggu Keputusan',
    color: '#D97706',
    matches: (s: string) => s === 'MENUNGGU_KEPUTUSAN',
  },
  {
    key: 'TERJADWAL',
    label: 'Proses Pasang / Lepas',
    color: '#1E3A5F',
    matches: (s: string) =>
      ['DIJADWALKAN_PASANG', 'MENUNGGU_PERSETUJUAN', 'MENUNGGU_PELEPASAN', 'DIJADWALKAN_LEPAS'].includes(s),
  },
  {
    key: 'SELESAI',
    label: 'Selesai / Diganti',
    color: '#059669',
    matches: (s: string) => ['DILEPAS', 'DIGANTI'].includes(s),
  },
];

/**
 * Donut ring interaktif status UnitMedia (100% dari data nyata aplikasi).
 */
export const UnitStatusDonut: React.FC<ChartSectionProps> = ({ data, onNavigate }) => {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const { segments, total } = useMemo(() => {
    const activeUnits = data.unitMedia.filter((u) => u.aktif && u.status !== 'DIBATALKAN');
    const totalCount = activeUnits.length;
    const radius = 56;
    const circumference = 2 * Math.PI * radius;

    let cumulative = 0;
    const list = STATUS_BUCKETS.map((bucket) => {
      const count = activeUnits.filter((u) => bucket.matches(u.status)).length;
      const pct = totalCount > 0 ? count / totalCount : 0;
      const dashLength = pct * circumference;
      const dashOffset = -cumulative * circumference;
      cumulative += pct;
      return {
        ...bucket,
        count,
        pct: Math.round(pct * 100),
        dashLength,
        dashOffset,
      };
    });

    return { segments: list, total: totalCount };
  }, [data.unitMedia]);

  const focused = hoveredKey ? segments.find((s) => s.key === hoveredKey) : null;

  return (
    <div className="cc-card card-accent-teal p-5 sm:p-6 flex flex-col justify-between gap-5 h-full">
      <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-base font-bold text-[#0F172A]">Komposisi Unit Media</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Distribusi status seluruh unit branding aktif &amp; riwayat.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('order')}
          className="text-xs font-semibold text-[#1E3A5F] hover:text-[#0D9488] transition-colors whitespace-nowrap shrink-0"
        >
          Lihat Order
        </button>
      </div>

      {total === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center py-8 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4">
          <span className="h-12 w-12 rounded-2xl bg-white text-[#1E3A5F] border border-slate-200 flex items-center justify-center mb-3 shadow-xs">
            <Bus className="h-6 w-6" aria-hidden="true" />
          </span>
          <p className="text-sm font-semibold text-slate-800">Belum ada unit media</p>
          <p className="text-xs text-slate-500 mt-1 max-w-[240px]">
            Tambahkan order dan tetapkan nomor body bus untuk melihat komposisi status secara langsung.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('order')}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E3A5F] transition-colors min-h-[38px]"
          >
            Buat Order Pertama
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-6 my-auto">
          <div className="relative h-44 w-44 shrink-0">
            <svg viewBox="0 0 148 148" className="h-full w-full -rotate-90" aria-label="Grafik komposisi status unit media">
              <circle
                cx="74"
                cy="74"
                r="56"
                fill="none"
                stroke="#F1F5F9"
                strokeWidth="16"
              />
              {segments.map((seg) => {
                if (seg.count === 0) return null;
                const isDimmed = hoveredKey !== null && hoveredKey !== seg.key;
                return (
                  <circle
                    key={seg.key}
                    cx="74"
                    cy="74"
                    r="56"
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={hoveredKey === seg.key ? 19 : 16}
                    strokeDasharray={`${Math.max(seg.dashLength - 2.5, 2)} ${2 * Math.PI * 56}`}
                    strokeDashoffset={seg.dashOffset}
                    strokeLinecap="butt"
                    opacity={isDimmed ? 0.28 : 1}
                    className="transition-all duration-200 cursor-pointer"
                    onMouseEnter={() => setHoveredKey(seg.key)}
                    onMouseLeave={() => setHoveredKey(null)}
                    onClick={() => onNavigate(seg.key === 'KEPUTUSAN' ? 'tayang' : 'order')}
                  />
                );
              })}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3">
              <span className="text-2xl font-bold text-[#0F172A] tabular-nums leading-none">
                {focused ? focused.count : total}
              </span>
              <span className="text-[11px] font-semibold text-slate-500 mt-1.5 leading-tight max-w-[92px] truncate">
                {focused ? focused.label : 'Total Unit'}
              </span>
              {focused && (
                <span className="text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
                  {focused.pct}%
                </span>
              )}
            </div>
          </div>

          <ul className="flex-1 w-full space-y-2 text-sm">
            {segments.map((seg) => {
              const isHighlighted = hoveredKey === seg.key;
              return (
                <li key={seg.key}>
                  <button
                    type="button"
                    onMouseEnter={() => setHoveredKey(seg.key)}
                    onMouseLeave={() => setHoveredKey(null)}
                    onClick={() => onNavigate(seg.key === 'KEPUTUSAN' ? 'tayang' : 'order')}
                    className={`w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors border ${
                      isHighlighted
                        ? 'bg-slate-50 border-slate-200'
                        : 'border-transparent hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-3 w-3 rounded-sm shrink-0"
                        style={{ backgroundColor: seg.color }}
                        aria-hidden="true"
                      />
                      <span className="text-xs font-semibold text-slate-700 truncate">
                        {seg.label}
                      </span>
                    </span>
                    <span className="flex items-baseline gap-2 shrink-0 tabular-nums">
                      <span className="text-sm font-bold text-[#0F172A]">{seg.count}</span>
                      <span className="text-[11px] font-mono text-slate-400 w-9 text-right">
                        {seg.pct}%
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};

/**
 * Grafik batang interaktif hasil verifikasi tayang harian (14 tanggal terbaru dari data nyata).
 * Palet selaras: Teal (Normal), Amber (Anomali), Rose (Ditahan).
 */
export const TayangTrendChart: React.FC<ChartSectionProps> = ({ data, onNavigate }) => {
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);

  const { buckets, maxVal, totalNormal, totalAnomali, totalDitahan, totalAll } = useMemo(() => {
    const byDate = new Map<string, { date: string; normal: number; anomali: number; ditahan: number }>();
    let nAll = 0;
    let aAll = 0;
    let dAll = 0;

    for (const row of data.tayangHarian || []) {
      if (!row.aktif || !row.tanggal) continue;
      const dateKey = String(row.tanggal).slice(0, 10);
      const entry = byDate.get(dateKey) || { date: dateKey, normal: 0, anomali: 0, ditahan: 0 };

      if (row.status === 'DITAHAN') {
        entry.ditahan += 1;
        dAll += 1;
      } else if (row.anomali && row.anomali !== 'NORMAL') {
        entry.anomali += 1;
        aAll += 1;
      } else {
        entry.normal += 1;
        nAll += 1;
      }
      byDate.set(dateKey, entry);
    }

    const sorted = Array.from(byDate.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14);

    const max = sorted.reduce((acc, b) => Math.max(acc, b.normal + b.anomali + b.ditahan), 0);

    return {
      buckets: sorted,
      maxVal: Math.max(max, 1),
      totalNormal: nAll,
      totalAnomali: aAll,
      totalDitahan: dAll,
      totalAll: nAll + aAll + dAll,
    };
  }, [data.tayangHarian]);

  const activeBucket = hoveredDate ? buckets.find((b) => b.date === hoveredDate) : null;
  const activeTotal = activeBucket
    ? activeBucket.normal + activeBucket.anomali + activeBucket.ditahan
    : 0;
  const activeCompliance =
    activeTotal > 0 && activeBucket ? Math.round((activeBucket.normal / activeTotal) * 100) : 0;

  return (
    <div className="cc-card card-accent-blue p-5 sm:p-6 flex flex-col justify-between gap-5 h-full">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-base font-bold text-[#0F172A]">Tren Verifikasi Tayang Harian</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {buckets.length > 0
              ? `${buckets.length} tanggal terakhir · Total ${totalAll} catatan verifikasi.`
              : 'Ringkasan harian normal, anomali, dan tahan tayang.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11px] font-semibold text-slate-600 shrink-0">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#0D9488]" aria-hidden="true" />
            Normal ({totalNormal})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#D97706]" aria-hidden="true" />
            Anomali ({totalAnomali})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#E11D48]" aria-hidden="true" />
            Ditahan ({totalDitahan})
          </span>
        </div>
      </div>

      {buckets.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center py-8 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4">
          <span className="h-12 w-12 rounded-2xl bg-white text-[#0D9488] border border-slate-200 flex items-center justify-center mb-3 shadow-xs">
            <BarChart3 className="h-6 w-6" aria-hidden="true" />
          </span>
          <p className="text-sm font-semibold text-slate-800">Belum ada riwayat verifikasi tayang</p>
          <p className="text-xs text-slate-500 mt-1 max-w-sm">
            Unggah file Dispatch atau Realisasi pada menu Verifikasi Tayang untuk melihat tren harian di sini.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('tayang')}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E3A5F] transition-colors min-h-[38px]"
          >
            Buka Verifikasi Tayang
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Panel Tooltip Informatif (responsive untuk desktop & sentuh HP) */}
          <div className="rounded-xl border border-slate-200/90 bg-slate-50/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs min-h-[42px]">
            {activeBucket ? (
              <>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-700 tabular-nums">
                  <strong className="text-[#0F172A]">{formatTanggalID(activeBucket.date)}</strong>
                  <span className="text-emerald-700 font-semibold">
                    Normal {activeBucket.normal}
                  </span>
                  <span className="text-amber-700 font-semibold">
                    Anomali {activeBucket.anomali}
                  </span>
                  <span className="text-rose-700 font-semibold">
                    Ditahan {activeBucket.ditahan}
                  </span>
                </div>
                <span className="font-mono font-bold text-[#0F172A] tabular-nums whitespace-nowrap">
                  {activeCompliance}% Normal
                </span>
              </>
            ) : (
              <>
                <span className="text-slate-500">
                  Arahkan kursor atau ketuk batang grafik untuk rincian angka per tanggal.
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('tayang')}
                  className="text-xs font-semibold text-[#1E3A5F] hover:text-[#0D9488] transition-colors whitespace-nowrap shrink-0"
                >
                  Buka Matriks
                </button>
              </>
            )}
          </div>

          <div className="overflow-x-auto pb-1">
            <div className="min-w-[320px] flex items-end gap-2 sm:gap-3 h-48 pt-6 border-b border-slate-200 px-1 relative">
              {/* Garis bantu horizontal */}
              <div className="pointer-events-none absolute inset-x-0 top-6 bottom-6 flex flex-col justify-between">
                {[maxVal, Math.ceil(maxVal / 2), 0].map((tick, idx) => (
                  <div key={idx} className="w-full border-t border-dashed border-slate-200/85 relative">
                    <span className="hidden sm:inline-block absolute -top-2.5 right-0 text-[9px] font-mono text-slate-400 bg-white pl-1 tabular-nums">
                      {tick}
                    </span>
                  </div>
                ))}
              </div>

              {buckets.map((b, i) => {
                const totalDay = b.normal + b.anomali + b.ditahan;
                const hNormal = (b.normal / maxVal) * 100;
                const hAnomali = (b.anomali / maxVal) * 100;
                const hDitahan = (b.ditahan / maxVal) * 100;
                const isActive = hoveredDate === b.date;
                const shortDate = b.date.slice(8, 10) + '/' + b.date.slice(5, 7);

                return (
                  <button
                    key={b.date}
                    type="button"
                    onMouseEnter={() => setHoveredDate(b.date)}
                    onMouseLeave={() => setHoveredDate(null)}
                    onFocus={() => setHoveredDate(b.date)}
                    onBlur={() => setHoveredDate(null)}
                    onClick={() => setHoveredDate(isActive ? null : b.date)}
                    className="relative z-10 flex-1 min-w-[22px] h-full flex flex-col items-center justify-end group"
                    aria-label={`${formatTanggalID(b.date)}: ${totalDay} unit (Normal ${b.normal}, Anomali ${b.anomali}, Ditahan ${b.ditahan})`}
                  >
                    {isActive && (
                      <span className="mb-1 text-[10px] font-mono font-bold text-[#0F172A] tabular-nums leading-none">
                        {totalDay}
                      </span>
                    )}
                    <div
                      className={`w-full max-w-[36px] flex flex-col justify-end rounded-t-lg overflow-hidden cc-bar-rise transition-all duration-150 ${
                        isActive
                          ? 'ring-2 ring-[#0D9488]/45 shadow-sm'
                          : hoveredDate
                            ? 'opacity-55'
                            : 'opacity-100'
                      }`}
                      style={{
                        height: `${Math.max((totalDay / maxVal) * 100, 6)}%`,
                        animationDelay: `${i * 25}ms`,
                      }}
                    >
                      {b.ditahan > 0 && (
                        <div
                          className="w-full bg-[#E11D48]"
                          style={{ height: `${(hDitahan / ((totalDay / maxVal) * 100)) * 100}%` }}
                        />
                      )}
                      {b.anomali > 0 && (
                        <div
                          className="w-full bg-[#D97706]"
                          style={{ height: `${(hAnomali / ((totalDay / maxVal) * 100)) * 100}%` }}
                        />
                      )}
                      {b.normal > 0 && (
                        <div
                          className="w-full bg-[#0D9488]"
                          style={{ height: `${(hNormal / ((totalDay / maxVal) * 100)) * 100}%` }}
                        />
                      )}
                    </div>
                    <span
                      className={`mt-2 text-[10px] font-mono tabular-nums whitespace-nowrap ${
                        isActive ? 'text-[#0F172A] font-bold' : 'text-slate-400'
                      }`}
                    >
                      {shortDate}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Distribusi armada nyata berdasarkan Tipe Bus (palet deep navy -> teal).
 */
export const FleetBreakdownBars: React.FC<{ data: BootstrapData }> = ({ data }) => {
  const { items, totalArmada } = useMemo(() => {
    const jenisToTipe = new Map(data.master.JenisBus.map((j) => [j.id, j.tipe_bus_id]));
    const tipeNames = new Map(data.master.TipeBus.map((t) => [t.id, t.nama]));
    const counts = new Map<string, number>();

    let total = 0;
    for (const a of data.master.Armada) {
      if (!a.aktif) continue;
      total += 1;
      const tipeId = jenisToTipe.get(a.jenis_bus_id) || '';
      const label = tipeNames.get(tipeId) || 'Lainnya';
      counts.set(label, (counts.get(label) || 0) + 1);
    }

    const sorted = Array.from(counts.entries())
      .map(([label, count]) => ({
        label,
        count,
        pct: total > 0 ? Math.round((count / total) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return { items: sorted, totalArmada: total };
  }, [data.master.Armada, data.master.JenisBus, data.master.TipeBus]);

  if (items.length === 0) return null;

  return (
    <div className="pt-4 border-t border-slate-100 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold text-[#0F172A]">Distribusi Armada per Tipe Bus</p>
        <span className="text-[11px] font-mono text-slate-500 tabular-nums">{totalArmada} unit</span>
      </div>
      <div className="space-y-3">
        {items.map((item, idx) => (
          <div key={item.label} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="font-medium text-slate-700 truncate">{item.label}</span>
              <span className="font-mono text-slate-700 tabular-nums shrink-0">
                <strong className="text-[#0F172A]">{item.count}</strong>{' '}
                <span className="text-slate-400">({item.pct}%)</span>
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${Math.max(item.pct, 3)}%`,
                  background:
                    idx === 0
                      ? 'linear-gradient(90deg, #0F172A 0%, #1E3A5F 100%)'
                      : idx === 1
                        ? 'linear-gradient(90deg, #1E3A5F 0%, #0D9488 100%)'
                        : idx === 2
                          ? '#0D9488'
                          : '#64748B',
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
