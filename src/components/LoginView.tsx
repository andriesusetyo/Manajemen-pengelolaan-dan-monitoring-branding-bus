import React, { useState } from 'react';
import { Eye, EyeOff, Lock, ArrowRight } from 'lucide-react';
import { APP_META, IS_DEMO_MODE } from '../config';
import { apiCall, setSessionToken } from '../lib/api';
import type { UserProfile } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

import loginCorridorImage from '../assets/images/login_transit_corridor_1797753778688.jpg';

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
      {/* Panel Visual Arsitektural Transjakarta */}
      <aside className="relative lg:col-span-6 tj-hero text-white overflow-hidden flex flex-col justify-between p-7 pt-[max(2rem,env(safe-area-inset-top,0px))] sm:p-12 lg:p-14 min-h-[270px] lg:min-h-[100dvh]">
        <img
          src={loginCorridorImage}
          alt="Koridor halte Transjakarta saat senja dengan latar gedung Jakarta"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-center"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#061C38]/88 via-[#07264B]/58 to-[#061C38]/92"
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 sm:h-14 sm:w-14 rounded-2xl bg-white/14 backdrop-blur-md border border-white/20 p-1.5 flex items-center justify-center shrink-0">
              <img
                src={APP_META.appLogoUrl}
                alt="Logo Branding Bus Transjakarta"
                className="h-full w-full object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="leading-tight">
              <p className="text-sm font-bold tracking-tight text-white">
                {APP_META.shortName}
              </p>
              <p className="text-xs text-sky-200/90">{APP_META.organization}</p>
            </div>
          </div>
          <div className="lg:hidden">
            <PWAInstallButton
              variant="subtle"
              className="!border-white/30 !bg-white/14 !backdrop-blur-md !text-white hover:!bg-white/22 !text-xs !px-3"
            />
          </div>
        </div>

        <div className="relative z-10 my-8 lg:my-0 max-w-lg">
          <p className="text-xs font-medium tracking-wide text-sky-200 mb-3">
            Sistem Operasional Layanan Bisnis
          </p>
          <h1
            className="text-2xl sm:text-4xl font-bold tracking-tight text-white leading-[1.15]"
            style={{ textWrap: 'balance' }}
          >
            {APP_META.fullName}
          </h1>
          <p className="mt-4 text-sm sm:text-base text-sky-100/90 leading-relaxed max-w-md">
            Kelola order iklan bus, ketersediaan armada per rute, berita acara digital lapangan,
            hingga pemantauan tayang harian dalam satu platform terpadu.
          </p>
        </div>

        <div className="relative z-10 hidden lg:flex items-center flex-wrap gap-x-4 gap-y-2 pt-5 border-t border-white/18 text-xs font-medium text-sky-100/90">
          <span>Pemasangan</span>
          <span aria-hidden="true" className="text-sky-300/60">·</span>
          <span>Pemantauan Tayang</span>
          <span aria-hidden="true" className="text-sky-300/60">·</span>
          <span>Pelepasan</span>
          <span aria-hidden="true" className="text-sky-300/60">·</span>
          <span>Berita Acara Digital</span>
        </div>
      </aside>

      {/* Panel Formulir Login */}
      <main className="lg:col-span-6 flex flex-col justify-center px-5 pt-8 pb-[max(2.5rem,env(safe-area-inset-bottom,0px))] sm:px-12 lg:px-16">
        <div className="w-full max-w-md mx-auto bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-10 shadow-[0_18px_48px_rgba(9,46,87,0.08)]">
          <div className="flex items-start justify-between gap-4 mb-7">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Masuk ke Akun
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Gunakan username dan PIN 6 digit yang diberikan Admin.
              </p>
            </div>
            <span className="h-10 w-10 rounded-xl bg-[#005EA8]/10 text-[#005EA8] flex items-center justify-center shrink-0">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </span>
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
                className="w-full rounded-xl border border-slate-300 bg-slate-50/50 focus:bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 min-h-[46px]"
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
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/50 focus:bg-white px-4 py-2.5 pr-12 text-base font-mono tracking-[0.4em] text-slate-900 placeholder:tracking-normal placeholder:text-slate-400 min-h-[46px] tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 min-h-[40px] min-w-[40px] flex items-center justify-center"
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
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#092E57] to-[#005EA8] px-4 py-3 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-60 transition-all min-h-[48px] shadow-[0_8px_20px_rgba(9,46,87,0.2)]"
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
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden">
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
