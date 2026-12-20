import React, { useState } from 'react';
import { Eye, EyeOff, Lock, ArrowRight } from 'lucide-react';
import { APP_META, IS_DEMO_MODE } from '../config';
import { apiCall, setSessionToken } from '../lib/api';
import type { UserProfile } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginViewProps {
  onSuccess: (user: UserProfile, token: string) => void;
}

const DEMO_ACCOUNTS = [
  { label: 'Admin', username: 'admin', pin: '123456', note: 'Akses penuh + kelola pengguna & setelan' },
  { label: 'Koordinator', username: 'koordinator', pin: '234567', note: 'Master data, order & persetujuan' },
  { label: 'Petugas', username: 'petugas', pin: '345678', note: 'Tampilan lapangan mobile-first' },
];

export const LoginView: React.FC<LoginViewProps> = ({ onSuccess }) => {
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanUser = username.trim().toLowerCase();
    if (!cleanUser) {
      setError('Masukkan username Anda.');
      return;
    }
    if (!/^\d{6}$/.test(pin)) {
      setError('PIN harus terdiri dari tepat 6 digit angka.');
      return;
    }

    setLoading(true);
    const res = await apiCall<{ token: string; user: UserProfile }>(
      'login',
      { username: cleanUser, pin },
      ''
    );
    setLoading(false);

    if (!res.ok || !res.data) {
      setError(res.error || 'Gagal masuk. Periksa kembali username dan PIN Anda.');
      return;
    }

    setSessionToken(res.data.token);
    onSuccess(res.data.user, res.data.token);
  };

  const handlePinChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
    setPin(digits);
    if (error) setError('');
  };

  const fillDemoAccount = (acct: (typeof DEMO_ACCOUNTS)[number]) => {
    setUsername(acct.username);
    setPin(acct.pin);
    setError('');
  };

  return (
    <div className="min-h-[100dvh] bg-[#EEF2F6] grid grid-cols-1 lg:grid-cols-12 items-stretch">
      {/* Panel Brand Transjakarta */}
      <aside className="relative lg:col-span-6 tj-hero text-white overflow-hidden flex flex-col justify-between p-8 pt-[max(2rem,env(safe-area-inset-top,0px))] sm:p-12 lg:p-16">
        {/* Garis koridor geometris halus mengikuti identitas visual transportasi */}
        <svg
          aria-hidden="true"
          viewBox="0 0 600 600"
          className="pointer-events-none absolute -right-24 -bottom-24 w-[480px] h-[480px] opacity-[0.09]"
          fill="none"
        >
          <circle cx="300" cy="300" r="210" stroke="white" strokeWidth="26" />
          <path d="M120 430 L470 140" stroke="#00A6E6" strokeWidth="22" strokeLinecap="round" />
          <path d="M160 490 Q300 410 495 195" stroke="#F47920" strokeWidth="14" strokeLinecap="round" />
        </svg>

        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <img
              src={APP_META.appLogoUrl}
              alt="Logo Branding Bus Transjakarta"
              className="h-12 w-12 sm:h-14 sm:w-14 object-contain rounded-xl bg-white/10 p-1"
              referrerPolicy="no-referrer"
            />
            <div className="leading-tight">
              <p className="text-sm font-semibold tracking-wide text-white">
                {APP_META.shortName}
              </p>
              <p className="text-xs text-sky-200">{APP_META.organization}</p>
            </div>
          </div>
          <div className="lg:hidden">
            <PWAInstallButton variant="subtle" className="!border-white/30 !bg-white/10 !text-white hover:!bg-white/20 !text-xs !px-3" />
          </div>
        </div>

        <div className="relative z-10 my-10 lg:my-0 max-w-lg">
          <p className="text-xs font-medium tracking-wide text-sky-200 mb-3">
            Sistem Operasional Layanan Bisnis
          </p>
          <h1
            className="text-2xl sm:text-4xl font-bold tracking-tight text-white leading-tight"
            style={{ textWrap: 'balance' }}
          >
            {APP_META.fullName}
          </h1>
          <p className="mt-4 text-sm sm:text-base text-sky-100/90 leading-relaxed max-w-md">
            Kelola order iklan bus, ketersediaan armada per rute, berita acara digital lapangan,
            hingga pemantauan tayang harian dalam satu platform terpadu.
          </p>
        </div>

        <div className="relative z-10 hidden lg:flex items-center gap-3 text-xs text-sky-200/90">
          <span>Pemasangan</span>
          <span aria-hidden="true">·</span>
          <span>Pemantauan Tayang</span>
          <span aria-hidden="true">·</span>
          <span>Pelepasan</span>
          <span aria-hidden="true">·</span>
          <span>Berita Acara Digital</span>
        </div>
      </aside>

      {/* Panel Formulir Login */}
      <main className="lg:col-span-6 flex flex-col justify-center px-6 pt-10 pb-[max(2.5rem,env(safe-area-inset-bottom,0px))] sm:px-12 lg:px-16 bg-white lg:bg-transparent">
        <div className="w-full max-w-md mx-auto lg:bg-white lg:border lg:border-slate-200/90 lg:rounded-2xl lg:p-10 lg:shadow-[0_12px_36px_rgba(9,46,87,0.08)]">
          <div className="flex items-start justify-between gap-4 mb-8">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Masuk ke Akun
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Gunakan username dan PIN 6 digit yang diberikan Admin.
              </p>
            </div>
            <Lock className="h-5 w-5 text-[#005EA8] shrink-0 mt-1" aria-hidden="true" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <div>
              <label
                htmlFor="login-username"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                Username
              </label>
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Contoh: koordinator"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#005EA8] min-h-[46px]"
              />
            </div>

            <div>
              <label
                htmlFor="login-pin"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                PIN 6 Digit
              </label>
              <div className="relative">
                <input
                  id="login-pin"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  autoComplete="current-password"
                  maxLength={6}
                  value={pin}
                  onChange={handlePinChange}
                  placeholder="••••••"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-12 text-base font-mono tracking-[0.4em] text-slate-900 placeholder:tracking-normal placeholder:text-slate-400 focus:border-[#005EA8] min-h-[46px] tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 min-h-[40px] min-w-[40px] flex items-center justify-center"
                  aria-label={showPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
                >
                  {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                Salah PIN 5 kali berturut-turut akan mengunci akun selama 15 menit.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#005EA8] px-4 py-3 text-sm font-semibold text-white hover:bg-[#0B3A6E] disabled:opacity-60 transition-colors min-h-[48px]"
            >
              <span>{loading ? 'Memverifikasi...' : 'Masuk'}</span>
              {!loading && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
            </button>
          </form>

          <div className="mt-5 hidden lg:flex justify-center">
            <PWAInstallButton variant="subtle" />
          </div>

          {IS_DEMO_MODE && (
            <div className="mt-8 pt-6 border-t border-slate-200">
              <p className="text-xs font-semibold text-slate-700 mb-1">
                Mode Demo Aktif
              </p>
              <p className="text-xs text-slate-500 mb-3 leading-relaxed">
                <code className="font-mono text-slate-700">API_URL</code> di{' '}
                <code className="font-mono text-slate-700">src/config.ts</code> masih kosong.
                Pilih akun contoh berikut untuk mencoba aplikasi dengan data di memori:
              </p>
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50">
                {DEMO_ACCOUNTS.map((acct) => (
                  <button
                    key={acct.username}
                    type="button"
                    onClick={() => fillDemoAccount(acct)}
                    className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-white transition-colors min-h-[44px]"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {acct.label}
                        <span className="ml-2 font-mono text-xs text-slate-500">
                          {acct.username}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500">{acct.note}</p>
                    </div>
                    <span className="text-xs font-mono text-[#005EA8] whitespace-nowrap shrink-0 tabular-nums">
                      PIN {acct.pin}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
