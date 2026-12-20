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
} from 'lucide-react';
import { APP_META, IS_DEMO_MODE } from '../config';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type { NavSection, UserProfile } from '../types';
import { PERAN_LABEL } from '../lib/utils';
import { PWAInstallButton } from './PWAInstallButton';

interface NavItem {
  id: NavSection;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Array<'ADMIN' | 'KOORDINATOR' | 'PETUGAS'>;
  stage?: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'beranda', label: 'Beranda', shortLabel: 'Beranda', icon: LayoutDashboard, roles: ['ADMIN', 'KOORDINATOR', 'PETUGAS'] },
  { id: 'master', label: 'Master Data', shortLabel: 'Master', icon: Database, roles: ['ADMIN', 'KOORDINATOR'] },
  { id: 'order', label: 'Order', shortLabel: 'Order', icon: ClipboardList, roles: ['ADMIN', 'KOORDINATOR'] },
  { id: 'ketersediaan', label: 'Ketersediaan', shortLabel: 'Kuota', icon: Grid2x2, roles: ['ADMIN', 'KOORDINATOR'] },
  { id: 'tugas', label: 'Tugas & Jadwal', shortLabel: 'Tugas', icon: CalendarClock, roles: ['ADMIN', 'KOORDINATOR', 'PETUGAS'] },
  { id: 'antrean', label: 'Antrean Unggah', shortLabel: 'Antrean', icon: UploadCloud, roles: ['ADMIN', 'PETUGAS'] },
  { id: 'persetujuan', label: 'Persetujuan BA', shortLabel: 'BA', icon: FileCheck2, roles: ['ADMIN', 'KOORDINATOR'] },
  { id: 'tayang', label: 'Verifikasi Tayang', shortLabel: 'Tayang', icon: MonitorPlay, roles: ['ADMIN', 'KOORDINATOR'] },
  { id: 'laporan', label: 'Laporan', shortLabel: 'Laporan', icon: FileBarChart2, roles: ['ADMIN', 'KOORDINATOR'] },
  { id: 'audit', label: 'Audit Log', shortLabel: 'Audit', icon: History, roles: ['ADMIN', 'KOORDINATOR'] },
  { id: 'pengguna', label: 'Pengguna', shortLabel: 'Pengguna', icon: Users, roles: ['ADMIN'] },
  { id: 'setelan', label: 'Setelan', shortLabel: 'Setelan', icon: Settings, roles: ['ADMIN'] },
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
  // Bottom nav mobile: 4 tab utama agar ringkas & jempol nyaman
  const mobileBottomItems =
    user.peran === 'PETUGAS'
      ? visibleItems.slice(0, 3)
      : [
          visibleItems.find((i) => i.id === 'beranda')!,
          visibleItems.find((i) => i.id === 'master')!,
          visibleItems.find((i) => i.id === 'order')!,
          visibleItems.find((i) => i.id === (user.peran === 'ADMIN' ? 'setelan' : 'audit'))!,
        ].filter(Boolean);

  const activeItem = NAV_ITEMS.find((n) => n.id === active);

  const handleSelect = (id: NavSection) => {
    onNavigate(id);
    setDrawerOpen(false);
  };

  const navButtonClass = (isActive: boolean) =>
    `w-full flex items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors min-h-[42px] whitespace-nowrap ${
      isActive
        ? 'bg-[#005EA8]/10 text-[#0B3A6E] font-semibold'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
    }`;

  return (
    <div className="min-h-screen bg-[#F4F7FA] flex">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="flex items-center gap-3 px-5 h-16 border-b border-slate-200 shrink-0">
          <img
            src={APP_META.appLogoUrl}
            alt="Logo Branding Armada"
            className="h-9 w-9 object-contain shrink-0"
            referrerPolicy="no-referrer"
          />
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#0F4880] truncate">{APP_META.shortName}</p>
            <p className="text-[11px] text-slate-500 truncate">
              {IS_DEMO_MODE ? 'Transjakarta · Demo' : 'Transjakarta'}
            </p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5" aria-label="Navigasi utama">
          {visibleItems.map((item) => {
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
                    className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#005EA8]' : 'text-slate-400'}`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.id === 'tugas' && user.peran === 'PETUGAS' ? 'Tugas Saya' : item.label}</span>
                </span>
                {item.id === 'antrean' && pendingQueueCount > 0 ? (
                  <span className="text-[11px] font-mono font-bold text-[#F47920] shrink-0">{pendingQueueCount}</span>
                ) : item.stage ? (
                  <span className="text-[11px] font-mono text-slate-400 shrink-0">{item.stage}</span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 space-y-3 shrink-0">
          <PWAInstallButton variant="subtle" className="w-full !text-xs" />
          <div className="px-1">
            <p className="text-sm font-semibold text-slate-900 truncate">{user.nama}</p>
            <p className="text-xs text-slate-500 truncate">
              {PERAN_LABEL[user.peran]} · <span className="font-mono">{user.username}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenChangePin}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[38px]"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              PIN
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-red-700 hover:bg-red-50 min-h-[38px]"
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
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col shadow-xl">
            <div className="flex items-center justify-between px-4 h-14 border-b border-slate-200">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={APP_META.appLogoUrl}
                  alt="Logo"
                  className="h-8 w-8 object-contain"
                  referrerPolicy="no-referrer"
                />
                <span className="text-sm font-bold text-[#0F4880] truncate">{APP_META.shortName}</span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 min-h-[44px] min-w-[44px] flex items-center justify-center"
                aria-label="Tutup menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
              {visibleItems.map((item) => {
                const Icon = item.icon;
                const isActive = active === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={navButtonClass(isActive)}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{item.id === 'tugas' && user.peran === 'PETUGAS' ? 'Tugas Saya' : item.label}</span>
                    </span>
                    {item.id === 'antrean' && pendingQueueCount > 0 ? (
                      <span className="text-[11px] font-mono font-bold text-[#F47920]">{pendingQueueCount}</span>
                    ) : item.stage ? (
                      <span className="text-[11px] font-mono text-slate-400">{item.stage}</span>
                    ) : null}
                  </button>
                );
              })}
            </nav>

            <div className="border-t border-slate-200 p-4 space-y-3 pb-safe">
              <PWAInstallButton variant="solid" className="w-full" />
              <div>
                <p className="text-sm font-semibold text-slate-900">{user.nama}</p>
                <p className="text-xs text-slate-500">
                  {PERAN_LABEL[user.peran]} · {user.username}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenChangePin();
                  }}
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 min-h-[44px]"
                >
                  Ganti PIN
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  className="flex-1 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 min-h-[44px]"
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
        {/* Top Bar (ringkas 52px di mobile, 64px di desktop) */}
        <header className="sticky top-0 z-20 h-[52px] lg:h-16 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden -ml-2 rounded-lg p-2 text-slate-600 hover:bg-slate-100 min-h-[44px] min-w-[44px] flex items-center justify-center"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-base lg:text-lg font-bold text-slate-900 truncate whitespace-nowrap">
              {activeItem
                ? activeItem.id === 'tugas' && user.peran === 'PETUGAS'
                  ? 'Tugas Saya'
                  : activeItem.label
                : APP_META.shortName}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 min-h-[36px] whitespace-nowrap shrink-0"
              title="Muat ulang data dari server"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span className="hidden sm:inline">Muat Ulang</span>
            </button>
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

        <main className="flex-1 px-4 py-5 lg:px-8 lg:py-7 pb-24 lg:pb-10 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Bottom Tab Bar Mobile (60px, +52px header = 112px <= 15% tinggi layar mobile 844px) */}
      <nav
        aria-label="Navigasi bawah"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-xs border-t border-slate-200 pb-safe"
      >
        <div
          className="grid h-[60px] items-center"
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
                className={`flex flex-col items-center justify-center gap-0.5 h-full min-h-[44px] transition-colors ${
                  isActive ? 'text-[#005EA8]' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="text-[11px] font-medium leading-none">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
