import React, { useState } from 'react';
import {
  LayoutDashboard,
  Database,
  ClipboardList,
  Grid2x2,
  CalendarClock,
  FileCheck2,
  MonitorPlay,
  FileBarChart2,
  Users,
  Settings,
  History,
  UploadCloud,
  LogOut,
  KeyRound,
  Menu,
  X,
  WifiOff,
  RefreshCw,
  BookOpen,
} from 'lucide-react';
import { APP_META, IS_DEMO_MODE } from '../config';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type { NavSection, UserProfile } from '../types';
import { formatTanggalID, PERAN_LABEL } from '../lib/utils';
import { PWAInstallButton } from './PWAInstallButton';

interface NavItem {
  id: NavSection;
  label: string;
  shortLabel: string;
  subtitle: string;
  group: 'Utama' | 'Operasional' | 'Monitoring' | 'Sistem';
  icon: React.ComponentType<{ className?: string }>;
  roles: Array<'ADMIN' | 'KOORDINATOR' | 'PETUGAS'>;
  stage?: string;
}

const NAV_GROUPS: Array<NavItem['group']> = ['Utama', 'Operasional', 'Monitoring', 'Sistem'];

const NAV_ITEMS: NavItem[] = [
  { id: 'beranda', label: 'Beranda', shortLabel: 'Beranda', subtitle: 'Ringkasan operasional branding armada.', group: 'Utama', icon: LayoutDashboard, roles: ['ADMIN', 'KOORDINATOR', 'PETUGAS'] },
  { id: 'master', label: 'Master Data', shortLabel: 'Master', subtitle: 'Kelola armada, rute, renop, jenis media & kategori kustom, agency, serta referensi operasional.', group: 'Utama', icon: Database, roles: ['ADMIN', 'KOORDINATOR'] },
  { id: 'order', label: 'Order', shortLabel: 'Order', subtitle: 'Buat kontrak iklan, kelola baris order, dan tetapkan nomor body armada.', group: 'Operasional', icon: ClipboardList, roles: ['ADMIN', 'KOORDINATOR'] },
  { id: 'ketersediaan', label: 'Ketersediaan', shortLabel: 'Kuota', subtitle: 'Pantau sisa kuota media per rute dan tipe bus berdasarkan renop aktif.', group: 'Operasional', icon: Grid2x2, roles: ['ADMIN', 'KOORDINATOR'] },
  { id: 'tugas', label: 'Tugas & Jadwal', shortLabel: 'Tugas', subtitle: 'Atur jadwal pemasangan atau pelepasan lapangan dan pantau progres berita acara.', group: 'Operasional', icon: CalendarClock, roles: ['ADMIN', 'KOORDINATOR', 'PETUGAS'] },
  { id: 'antrean', label: 'Antrean Unggah', shortLabel: 'Antrean', subtitle: 'Kirim ulang foto dan berita acara yang tersimpan saat perangkat berada di luar jangkauan sinyal.', group: 'Operasional', icon: UploadCloud, roles: ['ADMIN', 'PETUGAS'] },
  { id: 'persetujuan', label: 'Persetujuan BA', shortLabel: 'BA', subtitle: 'Tinjau foto, checklist, tanda tangan, dan PDF Berita Acara sebelum mengaktifkan masa tayang.', group: 'Monitoring', icon: FileCheck2, roles: ['ADMIN', 'KOORDINATOR'] },
  { id: 'tayang', label: 'Verifikasi Tayang', shortLabel: 'Tayang', subtitle: 'Cocokkan data dispatch dan realisasi harian, tinjau matriks bulanan, serta ambil keputusan tayang.', group: 'Monitoring', icon: MonitorPlay, roles: ['ADMIN', 'KOORDINATOR'] },
  { id: 'laporan', label: 'Laporan', shortLabel: 'Laporan', subtitle: 'Pratinjau dan unduh 7 format laporan operasional dalam bentuk Excel atau PDF.', group: 'Monitoring', icon: FileBarChart2, roles: ['ADMIN', 'KOORDINATOR'] },
  { id: 'audit', label: 'Audit Log', shortLabel: 'Audit', subtitle: 'Jejak riwayat perubahan data dan keputusan penting secara kronologis.', group: 'Sistem', icon: History, roles: ['ADMIN', 'KOORDINATOR'] },
  { id: 'pengguna', label: 'Pengguna', shortLabel: 'Pengguna', subtitle: 'Kelola akun Admin, Koordinator, dan Petugas Lapangan beserta reset PIN keamanan.', group: 'Sistem', icon: Users, roles: ['ADMIN'] },
  { id: 'setelan', label: 'Setelan', shortLabel: 'Setelan', subtitle: 'Atur parameter operasional, koneksi backend Apps Script, dan salin kode Code.gs.', group: 'Sistem', icon: Settings, roles: ['ADMIN'] },
  { id: 'panduan', label: 'Panduan', shortLabel: 'Panduan', subtitle: 'Manual book langkah demi langkah per proses bisnis dan role pengguna, lengkap dengan unduhan PDF.', group: 'Sistem', icon: BookOpen, roles: ['ADMIN', 'KOORDINATOR', 'PETUGAS'] },
];

interface AppShellProps {
  user: UserProfile;
  active: NavSection;
  onNavigate: (section: NavSection) => void;
  onLogout: () => void;
  onOpenChangePin: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  pendingQueueCount?: number;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  user,
  active,
  onNavigate,
  onLogout,
  onOpenChangePin,
  onRefresh,
  refreshing,
  pendingQueueCount = 0,
  children,
}) => {
  const isOnline = useOnlineStatus();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(user.peran));
  const groupedItems = NAV_GROUPS.map((group) => ({
    group,
    items: visibleItems.filter((item) => item.group === group),
  })).filter((g) => g.items.length > 0);

  // Bottom nav mobile: 4 tab utama yang paling sering dipakai
  const mobileBottomItems =
    user.peran === 'PETUGAS'
      ? visibleItems.slice(0, 3)
      : [
          visibleItems.find((i) => i.id === 'beranda')!,
          visibleItems.find((i) => i.id === 'order')!,
          visibleItems.find((i) => i.id === 'tayang')!,
          visibleItems.find((i) => i.id === (user.peran === 'ADMIN' ? 'master' : 'laporan'))!,
        ].filter(Boolean);

  const activeItem = NAV_ITEMS.find((n) => n.id === active);
  const todayLabel = formatTanggalID(new Date().toISOString());
  const initials = (user.nama || user.username || 'U')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');

  const handleSelect = (id: NavSection) => {
    onNavigate(id);
    setDrawerOpen(false);
  };

  const navButtonClass = (isActive: boolean) =>
    `w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-sm transition-all min-h-[42px] whitespace-nowrap ${
      isActive
        ? 'bg-white/15 text-white font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
        : 'text-sky-100/80 hover:bg-white/8 hover:text-white font-medium'
    }`;

  const renderSidebarNav = () => (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Navigasi utama">
      {groupedItems.map(({ group, items }) => (
        <div key={group} className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-medium text-sky-200/60 tracking-wide">
            {group}
          </p>
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={navButtonClass(isActive)}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#5FD0FF]' : 'text-sky-200/65'}`}
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    {item.id === 'tugas' && user.peran === 'PETUGAS' ? 'Tugas Saya' : item.label}
                  </span>
                </span>
                {item.id === 'antrean' && pendingQueueCount > 0 ? (
                  <span className="text-[11px] font-mono font-bold text-[#FFAD66] shrink-0 tabular-nums">
                    {pendingQueueCount}
                  </span>
                ) : item.stage ? (
                  <span className="text-[11px] font-mono text-sky-200/50 shrink-0">{item.stage}</span>
                ) : null}
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-[100dvh] flex">
      {/* Sidebar Desktop — Deep Transjakarta Navy */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 tj-sidebar text-white z-30 shadow-[4px_0_24px_rgba(9,46,87,0.12)]">
        <div className="flex items-center gap-3 px-5 h-16 border-b border-white/10 shrink-0">
          <div className="h-9 w-9 rounded-xl bg-white/12 p-1 flex items-center justify-center shrink-0">
            <img
              src={APP_META.appLogoUrl}
              alt="Logo Branding Armada"
              className="h-full w-full object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate tracking-tight">
              {APP_META.shortName}
            </p>
            <p className="text-[11px] text-sky-200/75 truncate">
              {IS_DEMO_MODE ? 'Transjakarta · Mode Demo' : 'Transjakarta · Layanan Bisnis'}
            </p>
          </div>
        </div>

        {renderSidebarNav()}

        <div className="border-t border-white/10 p-4 space-y-3 shrink-0 bg-black/10">
          <PWAInstallButton
            variant="subtle"
            className="w-full !text-xs !bg-white/10 !border-white/20 !text-white hover:!bg-white/18"
          />
          <div className="flex items-center gap-2.5 px-1">
            <div className="h-9 w-9 rounded-xl bg-[#0077C8]/70 text-white text-xs font-bold flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">{user.nama}</p>
              <p className="text-xs text-sky-200/75 truncate">
                {PERAN_LABEL[user.peran]} · <span className="font-mono">{user.username}</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenChangePin}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-2.5 py-2 text-xs font-medium text-sky-50 hover:bg-white/16 transition-colors min-h-[38px]"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              PIN
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-300/25 bg-red-500/18 px-2.5 py-2 text-xs font-medium text-red-100 hover:bg-red-500/30 transition-colors min-h-[38px]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Keluar
            </button>
          </div>
        </div>
      </aside>

      {/* Drawer Navigasi Mobile */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] tj-sidebar text-white h-[100dvh] flex flex-col shadow-2xl">
            <div className="pt-safe border-b border-white/10 shrink-0">
              <div className="flex items-center justify-between px-4 h-14">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-8 w-8 rounded-lg bg-white/12 p-1 flex items-center justify-center shrink-0">
                    <img
                      src={APP_META.appLogoUrl}
                      alt="Logo"
                      className="h-full w-full object-contain"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <span className="text-sm font-bold text-white truncate">{APP_META.shortName}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="rounded-lg p-2 text-sky-100 hover:bg-white/12 min-h-[44px] min-w-[44px] flex items-center justify-center"
                  aria-label="Tutup menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {renderSidebarNav()}

            <div className="border-t border-white/10 px-4 pt-4 pb-safe space-y-3 bg-black/15 shrink-0">
              <PWAInstallButton
                variant="subtle"
                className="w-full !bg-white/12 !border-white/20 !text-white hover:!bg-white/20"
              />
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-[#0077C8]/75 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {initials}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{user.nama}</p>
                  <p className="text-xs text-sky-200/75 truncate">
                    {PERAN_LABEL[user.peran]} · {user.username}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenChangePin();
                  }}
                  className="flex-1 rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-xs font-medium text-white min-h-[44px]"
                >
                  Ganti PIN
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  className="flex-1 rounded-lg border border-red-300/30 bg-red-500/20 px-3 py-2 text-xs font-medium text-red-100 min-h-[44px]"
                >
                  Keluar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Area Konten Utama */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar dengan safe-area top inset */}
        <header className="sticky top-0 z-20 pt-safe bg-white/92 backdrop-blur-md border-b border-slate-200/85">
          <div className="h-[52px] lg:h-16 px-4 lg:px-8 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="lg:hidden -ml-2 rounded-lg p-2 text-slate-700 hover:bg-slate-100 min-h-[44px] min-w-[44px] flex items-center justify-center"
                aria-label="Buka menu navigasi"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-base lg:text-lg font-bold text-slate-900 truncate whitespace-nowrap tracking-tight">
                  {activeItem
                    ? activeItem.id === 'tugas' && user.peran === 'PETUGAS'
                      ? 'Tugas Saya'
                      : activeItem.label
                    : APP_META.shortName}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <span className="hidden md:inline text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap">
                {todayLabel}
              </span>
              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 disabled:opacity-60 min-h-[36px] whitespace-nowrap shrink-0 transition-colors"
                title="Muat ulang data dari server"
              >
                <RefreshCw className={`h-3.5 w-3.5 text-[#005EA8] ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span className="hidden sm:inline">Muat Ulang</span>
              </button>
            </div>
          </div>
        </header>

        {/* Peringatan offline hanya muncul saat benar-benar offline */}
        {!isOnline && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 lg:px-8 py-2 text-xs text-amber-900 flex items-center gap-2">
            <WifiOff className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>
              Sedang offline. Menampilkan data cache lokal terakhir dari perangkat.
            </span>
          </div>
        )}

        <main className="flex-1 px-4 py-5 lg:px-8 lg:py-7 main-safe-pb max-w-[1440px] w-full mx-auto">
          <div key={active} className="animate-page-in space-y-5">
            {active !== 'beranda' && activeItem && (() => {
              const PageIcon = activeItem.icon;
              const pageTitle =
                activeItem.id === 'tugas' && user.peran === 'PETUGAS'
                  ? 'Tugas Saya'
                  : activeItem.label;
              return (
                <div className="rounded-2xl tj-card px-5 py-4 sm:px-6 sm:py-5 flex items-center gap-4">
                  <span className="h-11 w-11 sm:h-12 sm:w-12 rounded-xl bg-gradient-to-br from-[#092E57] to-[#0077C8] text-white flex items-center justify-center shrink-0 shadow-[0_6px_16px_rgba(9,46,87,0.18)]">
                    <PageIcon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-slate-400 flex items-center gap-1.5">
                      <span>{APP_META.shortName}</span>
                      <span aria-hidden="true">/</span>
                      <span>{activeItem.group}</span>
                    </p>
                    <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight truncate">
                      {pageTitle}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                      {activeItem.subtitle}
                    </p>
                  </div>
                </div>
              );
            })()}
            {children}
          </div>
        </main>
      </div>

      {/* Bottom Tab Bar Mobile dengan safe-area-inset-bottom agar tidak tertutup navigasi HP */}
      <nav
        aria-label="Navigasi bawah"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-6px_24px_rgba(9,46,87,0.08)] pb-safe-nav"
      >
        <div
          className="grid h-[58px] items-center px-1"
          style={{ gridTemplateColumns: `repeat(${mobileBottomItems.length}, minmax(0, 1fr))` }}
        >
          {mobileBottomItems.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`relative flex flex-col items-center justify-center gap-1 h-full min-h-[44px] rounded-xl transition-colors ${
                  isActive ? 'text-[#005EA8]' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <span
                  className={`flex items-center justify-center rounded-lg px-3 py-1 transition-colors ${
                    isActive ? 'bg-[#005EA8]/12' : ''
                  }`}
                >
                  <Icon className="h-[19px] w-[19px]" aria-hidden="true" />
                </span>
                <span className={`text-[11px] leading-none ${isActive ? 'font-semibold' : 'font-medium'}`}>
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
