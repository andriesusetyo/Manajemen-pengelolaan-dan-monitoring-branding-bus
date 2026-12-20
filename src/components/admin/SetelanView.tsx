import React, { useState } from 'react';
import { Save, RotateCcw, Server } from 'lucide-react';
import { API_URL, IS_DEMO_MODE } from '../../config';
import { apiCall } from '../../lib/api';
import { resetDemoState } from '../../lib/demoStore';
import type { SetelanItem } from '../../types';
import { ConfirmModal } from '../ConfirmModal';

interface SetelanViewProps {
  setelan: SetelanItem[];
  onUpdated: (next: SetelanItem[]) => void;
  onDemoReset: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const EDITABLE_KEYS: Array<{ kunci: string; label: string; help: string; multiline?: boolean }> = [
  { kunci: 'ambang_peringatan', label: 'Ambang Peringatan (%)', help: 'Persentase target tayang atau rentang waktu untuk memicu status perlu keputusan.' },
  { kunci: 'prefix_order', label: 'Prefix Nomor Order', help: 'Contoh BRD menghasilkan format BRD-2026-0001.' },
  { kunci: 'foto_maks_kb', label: 'Target Kompresi Foto (KB)', help: 'Ukuran maksimal target tiap foto lapangan berstempel (default 400).' },
  { kunci: 'foto_batas_keras_kb', label: 'Batas Keras Foto (KB)', help: 'Batas ukuran tertinggi yang diizinkan diunggah (default 1000).' },
  { kunci: 'pdf_target_kb', label: 'Target Ukuran PDF BA (KB)', help: 'Target ukuran PDF Berita Acara sebelum batas 1 MB (default 750).' },
  { kunci: 'daftar_sisi', label: 'Daftar Sisi Checklist', help: 'Pisahkan dengan titik koma (;). Contoh: Kanan; Belakang; Kiri.' },
  { kunci: 'catatan_standar', label: 'Catatan Standar Berita Acara', help: '4 butir standar pada bagian Catatan/Informasi Lain, pisahkan dengan titik koma (;).', multiline: true },
];

export const SetelanView: React.FC<SetelanViewProps> = ({
  setelan,
  onUpdated,
  onDemoReset,
  onNotify,
}) => {
  const initialMap: Record<string, string> = {};
  for (const s of setelan) initialMap[s.kunci] = String(s.nilai ?? '');

  const [values, setValues] = useState<Record<string, string>>(initialMap);
  const [saving, setSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const updates = EDITABLE_KEYS.map((k) => ({
      kunci: k.kunci,
      nilai: values[k.kunci] ?? '',
    }));
    setSaving(true);
    const res = await apiCall<SetelanItem[]>('saveSetelan', { updates });
    setSaving(false);

    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal menyimpan setelan.');
      return;
    }
    onUpdated(res.data);
    onNotify('success', 'Setelan sistem berhasil disimpan.');
  };

  const handleResetDemo = async () => {
    setConfirmReset(false);
    await resetDemoState();
    onDemoReset();
    onNotify('info', 'Data Mode Demo dikembalikan ke kondisi awal.');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Formulir Parameter */}
      <form
        onSubmit={handleSave}
        className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-4"
      >
        <div className="border-b border-slate-100 pb-3">
          <h2 className="text-base font-bold text-slate-900">Parameter Operasional</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tersimpan pada tab <code className="font-mono">Setelan</code> di Google Sheets.
          </p>
        </div>

        {EDITABLE_KEYS.map((field) => (
          <div key={field.kunci}>
            <label
              htmlFor={`st-${field.kunci}`}
              className="block text-sm font-medium text-slate-800 mb-1"
            >
              {field.label}
            </label>
            {field.multiline ? (
              <textarea
                id={`st-${field.kunci}`}
                rows={4}
                value={values[field.kunci] ?? ''}
                onChange={(e) => setValues((p) => ({ ...p, [field.kunci]: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            ) : (
              <input
                id={`st-${field.kunci}`}
                type="text"
                value={values[field.kunci] ?? ''}
                onChange={(e) => setValues((p) => ({ ...p, [field.kunci]: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 min-h-[42px]"
              />
            )}
            <p className="mt-1 text-xs text-slate-500">{field.help}</p>
          </div>
        ))}

        <div className="pt-3 border-t border-slate-100 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#005EA8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B3A6E] disabled:opacity-50 min-h-[44px]"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {saving ? 'Menyimpan...' : 'Simpan Setelan'}
          </button>
        </div>
      </form>

      {/* Status Koneksi & Panduan Deploy */}
      <div className="lg:col-span-5 space-y-6">
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Server className="h-4 w-4 text-[#005EA8]" aria-hidden="true" />
            Koneksi Backend
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Status saat ini:{' '}
            <strong className="text-slate-900">
              {IS_DEMO_MODE ? 'Mode Demo (data contoh di memori)' : 'Google Apps Script Web App'}
            </strong>
          </p>
          <p className="text-xs font-mono text-slate-500 break-all bg-slate-50 rounded-lg border border-slate-200 px-3 py-2">
            {IS_DEMO_MODE ? 'API_URL = "" (ubah di src/config.ts)' : API_URL}
          </p>
          {IS_DEMO_MODE && (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[38px]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Data Demo
            </button>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Panduan Deploy Code.gs (5 Langkah)</h3>
          <ol className="list-decimal list-inside space-y-2 text-xs text-slate-600 leading-relaxed">
            <li>Buat Google Sheets baru di Google Drive akun kerja Anda.</li>
            <li>
              Buka <strong className="text-slate-800">Extensions &gt; Apps Script</strong>, lalu salin isi{' '}
              <code className="font-mono text-slate-800">backend/Code.gs</code> dan simpan.
            </li>
            <li>
              Pilih fungsi <code className="font-mono text-slate-800">setupSpreadsheet</code> lalu klik{' '}
              <strong className="text-slate-800">Run</strong>. Catat username{' '}
              <code className="font-mono text-slate-800">admin</code> dan PIN awal acak di Execution Log.
            </li>
            <li>
              Klik <strong className="text-slate-800">Deploy &gt; New deployment &gt; Web app</strong>{' '}
              dengan Execute as: Me dan Who has access: Anyone. Salin URL <code className="font-mono">/exec</code>.
            </li>
            <li>
              Tempel URL ke <code className="font-mono text-slate-800">API_URL</code> di{' '}
              <code className="font-mono text-slate-800">src/config.ts</code> lalu build ulang aplikasi.
            </li>
          </ol>
          <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
            Dokumen lengkap tersedia pada file <code className="font-mono">backend/DEPLOY.md</code>.
          </p>
        </section>
      </div>

      {confirmReset && (
        <ConfirmModal
          title="Reset Data Mode Demo?"
          message="Seluruh perubahan yang Anda buat selama Mode Demo akan dikembalikan ke data contoh awal."
          confirmLabel="Reset Data"
          danger
          onConfirm={() => void handleResetDemo()}
          onCancel={() => setConfirmReset(false)}
        />
      )}
    </div>
  );
};
