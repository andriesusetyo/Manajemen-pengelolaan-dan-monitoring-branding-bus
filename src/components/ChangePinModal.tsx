import React, { useState } from 'react';
import { ShieldAlert, LogOut } from 'lucide-react';
import { apiCall } from '../lib/api';
import type { UserProfile } from '../types';

interface ChangePinModalProps {
  user: UserProfile;
  forced?: boolean;
  onSuccess: (updated: UserProfile) => void;
  onClose?: () => void;
  onLogout?: () => void;
}

export const ChangePinModal: React.FC<ChangePinModalProps> = ({
  user,
  forced = false,
  onSuccess,
  onClose,
  onLogout,
}) => {
  const [pinLama, setPinLama] = useState('');
  const [pinBaru, setPinBaru] = useState('');
  const [konfirmasi, setKonfirmasi] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(pinLama) || !/^\d{6}$/.test(pinBaru)) {
      setError('PIN lama dan PIN baru harus 6 digit angka.');
      return;
    }
    if (pinBaru !== konfirmasi) {
      setError('Konfirmasi PIN baru tidak sama.');
      return;
    }
    if (pinLama === pinBaru) {
      setError('PIN baru harus berbeda dari PIN lama.');
      return;
    }

    setLoading(true);
    const res = await apiCall<UserProfile>('changePin', {
      pin_lama: pinLama,
      pin_baru: pinBaru,
    });
    setLoading(false);

    if (!res.ok || !res.data) {
      setError(res.error || 'Gagal memperbarui PIN.');
      return;
    }
    onSuccess(res.data);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 modal-safe-pad backdrop-blur-xs">
      <div className="w-full max-w-md max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-2xl">
        <div className="flex items-start gap-3 mb-5">
          <ShieldAlert className="h-6 w-6 text-[#F47920] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {forced ? 'Wajib Ganti PIN Awal' : 'Ganti PIN Akun'}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {forced
                ? `Demi keamanan, akun ${user.username} wajib mengganti PIN sementara sebelum mengakses aplikasi.`
                : `Masukkan PIN lama dan buat PIN 6 digit baru untuk ${user.username}.`}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="cp-lama" className="block text-sm font-medium text-slate-800 mb-1">
              PIN Saat Ini
            </label>
            <input
              id="cp-lama"
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pinLama}
              onChange={(e) => setPinLama(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base font-mono tracking-[0.3em] min-h-[44px]"
              placeholder="••••••"
            />
          </div>

          <div>
            <label htmlFor="cp-baru" className="block text-sm font-medium text-slate-800 mb-1">
              PIN Baru (6 digit)
            </label>
            <input
              id="cp-baru"
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pinBaru}
              onChange={(e) => setPinBaru(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base font-mono tracking-[0.3em] min-h-[44px]"
              placeholder="••••••"
            />
          </div>

          <div>
            <label htmlFor="cp-konfirm" className="block text-sm font-medium text-slate-800 mb-1">
              Ulangi PIN Baru
            </label>
            <input
              id="cp-konfirm"
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={konfirmasi}
              onChange={(e) => setKonfirmasi(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base font-mono tracking-[0.3em] min-h-[44px]"
              placeholder="••••••"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            {forced && onLogout ? (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 min-h-[44px] mr-auto"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Keluar
              </button>
            ) : (
              onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 min-h-[44px]"
                >
                  Batal
                </button>
              )
            )}
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-[#005EA8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B3A6E] disabled:opacity-60 min-h-[44px]"
            >
              {loading ? 'Menyimpan...' : 'Simpan PIN Baru'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
