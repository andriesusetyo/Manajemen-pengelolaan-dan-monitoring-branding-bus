import React, { useState } from 'react';
import { Plus, KeyRound, Unlock, Pencil, Power, X, Copy, Check } from 'lucide-react';
import type { UserProfile, UserRole } from '../../types';
import { apiCall } from '../../lib/api';
import { formatTanggalID, PERAN_LABEL } from '../../lib/utils';
import { ConfirmModal } from '../ConfirmModal';
import { SearchableSelect } from '../SearchableSelect';

interface PenggunaViewProps {
  currentUser: UserProfile;
  users: UserProfile[];
  onUpdated: (users: UserProfile[]) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const PenggunaView: React.FC<PenggunaViewProps> = ({
  currentUser,
  users,
  onUpdated,
  onNotify,
}) => {
  const [editing, setEditing] = useState<Partial<UserProfile> | null>(null);
  const [saving, setSaving] = useState(false);
  const [tempPinInfo, setTempPinInfo] = useState<{ username: string; pin: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [pendingResetUser, setPendingResetUser] = useState<UserProfile | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    const res = await apiCall<UserProfile | { user: UserProfile; pin_sementara: string }>(
      'saveUser',
      { item: editing }
    );
    setSaving(false);

    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal menyimpan pengguna.');
      return;
    }

    if ('pin_sementara' in res.data) {
      onUpdated([...users, res.data.user]);
      setTempPinInfo({ username: res.data.user.username, pin: res.data.pin_sementara });
      setCopied(false);
      onNotify('success', 'Pengguna baru berhasil dibuat.');
    } else {
      const updatedUser = res.data;
      onUpdated(users.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
      onNotify('success', 'Data pengguna berhasil diperbarui.');
    }
    setEditing(null);
  };

  const handleResetPin = async (target: UserProfile) => {
    setPendingResetUser(null);
    const res = await apiCall<{ pin_sementara: string; user: UserProfile }>('resetUserPin', {
      id: target.id,
    });
    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal mereset PIN.');
      return;
    }
    onUpdated(users.map((u) => (u.id === res.data!.user.id ? res.data!.user : u)));
    setTempPinInfo({ username: target.username, pin: res.data.pin_sementara });
    setCopied(false);
    onNotify('success', `PIN ${target.username} berhasil direset.`);
  };

  const handleUnlock = async (target: UserProfile) => {
    const res = await apiCall<UserProfile>('unlockUser', { id: target.id });
    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal membuka kunci akun.');
      return;
    }
    onUpdated(users.map((u) => (u.id === res.data!.id ? res.data! : u)));
    onNotify('success', `Akun ${target.username} berhasil dibuka kuncinya.`);
  };

  const handleToggleActive = async (target: UserProfile) => {
    const nextAktif = !target.aktif;
    const res = await apiCall<UserProfile>('setUserActive', {
      id: target.id,
      aktif: nextAktif,
    });
    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal mengubah status akun.');
      return;
    }
    onUpdated(users.map((u) => (u.id === res.data!.id ? res.data! : u)));
    onNotify('success', nextAktif ? 'Akun diaktifkan.' : 'Akun dinonaktifkan.');
  };

  const copyPin = async () => {
    if (!tempPinInfo) return;
    try {
      await navigator.clipboard.writeText(`Username: ${tempPinInfo.username}\nPIN Sementara: ${tempPinInfo.pin}`);
      setCopied(true);
    } catch {
      onNotify('info', 'Salin manual PIN sementara dari kotak yang tampil.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          Kelola akun Admin, Koordinator, dan Petugas Lapangan. PIN awal acak wajib diganti saat login pertama.
        </p>
        <button
          type="button"
          onClick={() =>
            setEditing({
              nama: '',
              username: '',
              peran: '' as UserRole,
              nik: '',
              bidang: 'Operasional Lapangan',
            })
          }
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#005EA8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B3A6E] min-h-[42px]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tambah Pengguna
        </button>
      </div>

      {/* Kotak tampil sekali untuk PIN sementara */}
      {tempPinInfo && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-amber-950">PIN Sementara (Catat Sekarang)</h3>
            <p className="text-xs text-amber-900 mt-1">
              Username: <strong className="font-mono">{tempPinInfo.username}</strong> · PIN:{' '}
              <strong className="font-mono text-base tracking-wider">{tempPinInfo.pin}</strong>.
              PIN ini hanya ditampilkan sekali dan wajib diganti saat login pertama.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={copyPin}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 min-h-[38px]"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Disalin' : 'Salin'}
            </button>
            <button
              type="button"
              onClick={() => setTempPinInfo(null)}
              className="rounded-lg px-3 py-2 text-xs font-medium text-amber-900 hover:bg-amber-100 min-h-[38px]"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white card-accent-indigo overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Nama & Username</th>
                <th className="py-3 px-4">Peran</th>
                <th className="py-3 px-4">NIK / Bidang</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const locked =
                  u.terkunci_sampai && new Date(u.terkunci_sampai).getTime() > Date.now();
                return (
                  <tr key={u.id} className={`hover:bg-slate-50/70 ${u.aktif ? '' : 'opacity-60'}`}>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{u.nama}</div>
                      <div className="text-xs font-mono text-slate-500">{u.username}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                      {PERAN_LABEL[u.peran]}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      <span className="font-mono">{u.nik || '-'}</span> · {u.bidang || '-'}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      {!u.aktif ? (
                        <span className="text-slate-500">Nonaktif</span>
                      ) : locked ? (
                        <span className="text-red-700 font-semibold">
                          Terkunci s.d. {formatTanggalID(u.terkunci_sampai, true)}
                        </span>
                      ) : u.wajib_ganti_pin ? (
                        <span className="text-amber-700 font-medium">Wajib ganti PIN</span>
                      ) : (
                        <span className="text-emerald-700 font-medium">Aktif</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {locked && (
                          <button
                            type="button"
                            onClick={() => handleUnlock(u)}
                            title="Buka kunci akun"
                            aria-label="Buka kunci akun"
                            className="rounded-md p-2 text-amber-700 hover:bg-amber-50 min-h-[36px] min-w-[36px] flex items-center justify-center"
                          >
                            <Unlock className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPendingResetUser(u)}
                          title="Reset PIN"
                          aria-label="Reset PIN"
                          className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-[#005EA8] min-h-[36px] min-w-[36px] flex items-center justify-center"
                        >
                          <KeyRound className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditing({ ...u })}
                          title="Edit pengguna"
                          aria-label="Edit pengguna"
                          className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-[#005EA8] min-h-[36px] min-w-[36px] flex items-center justify-center"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        {u.id !== currentUser.id && (
                          <button
                            type="button"
                            onClick={() => handleToggleActive(u)}
                            title={u.aktif ? 'Nonaktifkan' : 'Aktifkan kembali'}
                            aria-label={u.aktif ? 'Nonaktifkan akun' : 'Aktifkan akun'}
                            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-red-700 min-h-[36px] min-w-[36px] flex items-center justify-center"
                          >
                            <Power className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 modal-safe-pad backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                {editing.id ? 'Edit Pengguna' : 'Tambah Pengguna Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Nama Lengkap</label>
                <input
                  required
                  type="text"
                  value={editing.nama || ''}
                  onChange={(e) => setEditing({ ...editing, nama: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Username</label>
                <input
                  required
                  type="text"
                  autoCapitalize="none"
                  value={editing.username || ''}
                  onChange={(e) => setEditing({ ...editing, username: e.target.value.toLowerCase().replace(/\s/g, '') })}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Peran</label>
                <SearchableSelect
                  required
                  value={editing.peran || ''}
                  onChange={(e) => setEditing({ ...editing, peran: e.target.value as UserRole })}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                >
                  <option value="">Pilih Peran...</option>
                  <option value="ADMIN">Admin (Akses Penuh)</option>
                  <option value="KOORDINATOR">Koordinator (Kantor)</option>
                  <option value="PETUGAS">Petugas Lapangan (Mobile)</option>
                </SearchableSelect>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">NIK</label>
                  <input
                    type="text"
                    value={editing.nik || ''}
                    onChange={(e) => setEditing({ ...editing, nik: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">Bidang</label>
                  <input
                    type="text"
                    value={editing.bidang || ''}
                    onChange={(e) => setEditing({ ...editing, bidang: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                  />
                </div>
              </div>
              {!editing.id && (
                <p className="text-xs text-slate-500">
                  PIN 6 digit acak akan dibuat otomatis oleh server dan wajib diganti saat login pertama.
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 min-h-[42px]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#005EA8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0B3A6E] disabled:opacity-50 min-h-[42px]"
                >
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {pendingResetUser && (
        <ConfirmModal
          title="Reset PIN Pengguna?"
          message={`Reset PIN untuk akun ${pendingResetUser.username}? PIN sementara acak baru akan dibuat dan wajib diganti saat login berikutnya.`}
          confirmLabel="Reset PIN"
          onConfirm={() => void handleResetPin(pendingResetUser)}
          onCancel={() => setPendingResetUser(null)}
        />
      )}
    </div>
  );
};
