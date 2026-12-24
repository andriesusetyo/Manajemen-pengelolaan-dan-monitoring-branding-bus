import React, { useState } from 'react';
import { AlertTriangle, Plus, Trash2, Copy, X, ArrowRight, ArrowLeft, CheckCircle2 } from 'lucide-react';
import type { BarisOrder, MasterDataMap, OrderRecord, UnitMedia } from '../../types';
import { apiCall } from '../../lib/api';
import { calcComboAvailability, todayWIB } from '../../lib/availability';
import { BodyNumberPicker } from './BodyNumberPicker';
import { SearchableSelect } from '../SearchableSelect';

interface DraftBaris {
  tempId: string;
  brand: string;
  rute_id: string;
  tipe_bus_id: string;
  jenis_bus_id: string;
  media_ids: string[];
  jumlah_unit: number;
  tanggal_awal: string;
  tanggal_akhir: string;
  pola_hari: 'HARI_KERJA' | 'SETIAP_HARI';
  target_tayang: string; // kosong = order periode
  armada_ids: string[];
}

interface OrderWizardModalProps {
  master: MasterDataMap;
  orders: OrderRecord[];
  barisOrders: BarisOrder[];
  unitMedia: UnitMedia[];
  onClose: () => void;
  onCreated: (res: { order: OrderRecord; barisOrders: BarisOrder[]; unitMedia: UnitMedia[] }) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const OrderWizardModal: React.FC<OrderWizardModalProps> = ({
  master,
  orders,
  barisOrders,
  unitMedia,
  onClose,
  onCreated,
  onNotify,
}) => {
  const activeAgency = master.Agency.filter((a) => a.aktif);
  const activeSales = (master.Sales || []).filter((s) => s.aktif);
  const activeRute = master.Rute.filter((r) => r.aktif);
  const activeTipe = master.TipeBus.filter((t) => t.aktif);
  const activeJenis = master.JenisBus.filter((j) => j.aktif).sort((a, b) =>
    String(a.label ?? '').localeCompare(String(b.label ?? ''), 'id', { numeric: true })
  );
  const tipeNameMap = new Map(master.TipeBus.map((t) => [t.id, t.nama]));
  const activeMedia = master.Media.filter((m) => m.aktif);

  const today = todayWIB();
  const nextMonth = (() => {
    const d = new Date(today + 'T00:00:00Z');
    d.setUTCMonth(d.getUTCMonth() + 1);
    return d.toISOString().slice(0, 10);
  })();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [agencyId, setAgencyId] = useState('');
  const [salesId, setSalesId] = useState('');
  const [tanggalOrder, setTanggalOrder] = useState(today);
  const [catatan, setCatatan] = useState('');

  const createEmptyLine = (): DraftBaris => ({
    tempId: 'ln-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
    brand: '',
    rute_id: '',
    tipe_bus_id: '',
    jenis_bus_id: '',
    media_ids: [],
    jumlah_unit: 1,
    tanggal_awal: today,
    tanggal_akhir: nextMonth,
    pola_hari: 'SETIAP_HARI',
    target_tayang: '20',
    armada_ids: [],
  });

  const [lines, setLines] = useState<DraftBaris[]>([createEmptyLine()]);
  const [saving, setSaving] = useState(false);

  const updateLine = (tempId: string, patch: Partial<DraftBaris>) => {
    setLines((prev) => prev.map((l) => (l.tempId === tempId ? { ...l, ...patch } : l)));
  };

  const duplicateLine = (source: DraftBaris) => {
    const copy: DraftBaris = {
      ...source,
      tempId: 'ln-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      media_ids: [...source.media_ids],
      armada_ids: [],
    };
    setLines((prev) => [...prev, copy]);
  };

  const toggleMedia = (tempId: string, mediaId: string) => {
    setLines((prev) =>
      prev.map((l) => {
        if (l.tempId !== tempId) return l;
        const exists = l.media_ids.includes(mediaId);
        const nextMedia = exists ? l.media_ids.filter((m) => m !== mediaId) : [...l.media_ids, mediaId];
        return { ...l, media_ids: nextMedia };
      })
    );
  };

  const handleAgencyChange = (id: string) => {
    setAgencyId(id);
  };

  const validateStep1 = () => {
    if (!agencyId || !tanggalOrder) {
      onNotify('error', 'Agency dan tanggal order wajib diisi.');
      return false;
    }
    return true;
  };

  const validateStep2 = () => {
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (!l.brand.trim() || !l.rute_id || !l.tipe_bus_id || l.media_ids.length === 0 || !l.tanggal_awal || !l.tanggal_akhir) {
        onNotify('error', `Lengkapi semua kolom wajib pada Baris #${i + 1}.`);
        return false;
      }
      if (l.tanggal_akhir < l.tanggal_awal) {
        onNotify('error', `Tanggal akhir pada Baris #${i + 1} tidak boleh sebelum tanggal awal.`);
        return false;
      }
      if (l.target_tayang !== '' && (!Number.isFinite(Number(l.target_tayang)) || Number(l.target_tayang) < 1)) {
        onNotify('error', `Target tayang pada Baris #${i + 1} harus berupa angka minimal 1.`);
        return false;
      }
    }
    return true;
  };

  const handleSubmit = async () => {
    setSaving(true);
    const selectedSales = activeSales.find((s) => s.id === salesId);
    const res = await apiCall<{ order: OrderRecord; barisOrders: BarisOrder[]; unitMedia: UnitMedia[] }>(
      'createOrder',
      {
        agency_id: agencyId,
        sales_id: salesId,
        pic_mitra: selectedSales?.nama || '',
        tanggal_order: tanggalOrder,
        catatan,
        baris: lines.map((l) => ({
          brand: l.brand.trim(),
          rute_id: l.rute_id,
          tipe_bus_id: l.tipe_bus_id,
          jenis_bus_id: l.jenis_bus_id,
          media_ids: l.media_ids,
          jumlah_unit: l.jumlah_unit,
          tanggal_awal: l.tanggal_awal,
          tanggal_akhir: l.tanggal_akhir,
          pola_hari: l.pola_hari,
          target_tayang: l.target_tayang === '' ? null : Number(l.target_tayang),
          armada_ids: l.armada_ids,
        })),
      }
    );
    setSaving(false);

    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal menyimpan order baru.');
      return;
    }

    onCreated(res.data);
    onNotify('success', `Order ${res.data.order.no_order} berhasil dicatat.`);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 modal-safe-pad backdrop-blur-xs">
      <div className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        {/* Header Wizard */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Catat Order Branding Baru</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Langkah {step} dari 3 ·{' '}
              {step === 1
                ? 'Informasi Agency & Order'
                : step === 2
                  ? 'Baris Order & Cek Ketersediaan'
                  : 'Usulan Nomor Body (Opsional)'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 min-h-[40px] min-w-[40px] flex items-center justify-center"
            aria-label="Tutup wizard"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {step === 1 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-800 mb-1">Agency / Mitra</label>
                <SearchableSelect
                  value={agencyId}
                  onChange={(e) => handleAgencyChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm min-h-[44px]"
                >
                  <option value="">Pilih Agency / Mitra...</option>
                  {activeAgency.map((a) => (
                    <option key={a.id} value={a.id}>{a.nama}</option>
                  ))}
                </SearchableSelect>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">
                  Sales (Penanggung Jawab)
                </label>
                <SearchableSelect
                  value={salesId}
                  onChange={(e) => setSalesId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm min-h-[44px]"
                >
                  <option value="">Pilih Sales...</option>
                  {activeSales.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nama}
                      {s.nik ? ` (${s.nik})` : ''}
                    </option>
                  ))}
                </SearchableSelect>
                {activeSales.length === 0 && (
                  <p className="mt-1 text-[11px] text-amber-700">
                    Master Sales masih kosong. Tambahkan di menu Master Data → Sales.
                  </p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Tanggal Order</label>
                <input
                  type="date"
                  value={tanggalOrder}
                  onChange={(e) => setTanggalOrder(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-800 mb-1">Catatan Order (Opsional)</label>
                <textarea
                  rows={3}
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Nomor order otomatis (BRD-YYYY-NNNN) akan dibuat saat disimpan."
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-600">
                  Bila bus-bus dalam satu order membutuhkan kombinasi media berbeda, tambahkan baris terpisah.
                </p>
                <button
                  type="button"
                  onClick={() => setLines((prev) => [...prev, createEmptyLine()])}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#005EA8]/40 bg-[#005EA8]/5 px-3 py-1.5 text-xs font-semibold text-[#0B3A6E] hover:bg-[#005EA8]/10 min-h-[38px]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Tambah Baris Order
                </button>
              </div>

              {lines.map((ln, idx) => {
                const avail = calcComboAvailability(
                  master,
                  barisOrders,
                  unitMedia,
                  ln.rute_id,
                  ln.tipe_bus_id,
                  ln.media_ids,
                  ln.jenis_bus_id
                );
                const jenisOptions = ln.tipe_bus_id
                  ? activeJenis.filter((j) => j.tipe_bus_id === ln.tipe_bus_id)
                  : activeJenis;
                const diminta = ln.jumlah_unit;
                const tersedia = avail.minTersedia;
                const kurang = Math.max(0, diminta - tersedia);

                return (
                  <div key={ln.tempId} className="rounded-xl border border-slate-200 bg-slate-50/40 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900">Baris #{idx + 1}</h3>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => duplicateLine(ln)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#005EA8] hover:text-[#0B3A6E]"
                          title="Salin brand, koridor, dan tanggal untuk kombinasi media berbeda"
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          Duplikat
                        </button>
                        {lines.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setLines((prev) => prev.filter((x) => x.tempId !== ln.tempId))}
                            className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:text-red-900"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Hapus Baris
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="lg:col-span-2">
                        <label className="block text-xs font-medium text-slate-700 mb-1">Nama Brand</label>
                        <input
                          type="text"
                          value={ln.brand}
                          onChange={(e) => updateLine(ln.tempId, { brand: e.target.value })}
                          placeholder="Contoh: Kopi Nusantara"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm min-h-[40px]"
                        />
                      </div>
                      <div className="lg:col-span-2">
                        <label className="block text-xs font-medium text-slate-700 mb-1">Rute</label>
                        <SearchableSelect
                          value={ln.rute_id}
                          onChange={(e) => updateLine(ln.tempId, { rute_id: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm min-h-[40px]"
                        >
                          <option value="">Pilih Rute...</option>
                          {activeRute.map((r) => (
                            <option key={r.id} value={r.id}>{r.kode_rute} — {r.nama_rute}</option>
                          ))}
                        </SearchableSelect>
                      </div>
                      <div className="lg:col-span-2">
                        <label className="block text-xs font-medium text-slate-700 mb-1">Tipe Bus</label>
                        <SearchableSelect
                          value={ln.tipe_bus_id}
                          onChange={(e) => {
                            const nextTipeId = e.target.value;
                            const keepJenis =
                              nextTipeId &&
                              ln.jenis_bus_id &&
                              activeJenis.some(
                                (j) => j.id === ln.jenis_bus_id && j.tipe_bus_id === nextTipeId
                              );
                            updateLine(ln.tempId, {
                              tipe_bus_id: nextTipeId,
                              jenis_bus_id: keepJenis ? ln.jenis_bus_id : '',
                              armada_ids: [],
                            });
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm min-h-[40px]"
                        >
                          <option value="">Pilih Tipe Bus...</option>
                          {activeTipe.map((t) => (
                            <option key={t.id} value={t.id}>{t.nama}</option>
                          ))}
                        </SearchableSelect>
                      </div>
                      <div className="lg:col-span-2">
                        <label className="block text-xs font-medium text-slate-700 mb-1">Jenis Bus</label>
                        <SearchableSelect
                          value={ln.jenis_bus_id}
                          onChange={(e) => {
                            const nextJenisId = e.target.value;
                            const matchedJb = nextJenisId
                              ? activeJenis.find((j) => j.id === nextJenisId)
                              : undefined;
                            updateLine(ln.tempId, {
                              jenis_bus_id: nextJenisId,
                              tipe_bus_id: matchedJb?.tipe_bus_id || ln.tipe_bus_id,
                              armada_ids: [],
                            });
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm min-h-[40px]"
                        >
                          <option value="">Semua Jenis Bus (sesuai Tipe)</option>
                          {jenisOptions.map((j) => {
                            const tNama = tipeNameMap.get(j.tipe_bus_id) || '';
                            return (
                              <option key={j.id} value={j.id}>
                                {ln.tipe_bus_id ? j.label : `${j.label}${tNama ? ` — ${tNama}` : ''}`}
                              </option>
                            );
                          })}
                        </SearchableSelect>
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-slate-700 mb-1.5">Kombinasi Media</span>
                      <div className="flex flex-wrap gap-2">
                        {activeMedia.map((m) => {
                          const checked = ln.media_ids.includes(m.id);
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => toggleMedia(ln.tempId, m.id)}
                              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors min-h-[36px] ${
                                checked
                                  ? 'border-[#005EA8] bg-[#005EA8] text-white'
                                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {m.nama}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Jumlah Unit</label>
                        <input
                          type="number"
                          min={1}
                          value={ln.jumlah_unit}
                          onChange={(e) => updateLine(ln.tempId, { jumlah_unit: Math.max(1, Number(e.target.value) || 1) })}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums min-h-[40px]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Awal</label>
                        <input
                          type="date"
                          value={ln.tanggal_awal}
                          onChange={(e) => updateLine(ln.tempId, { tanggal_awal: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm min-h-[40px]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Akhir</label>
                        <input
                          type="date"
                          value={ln.tanggal_akhir}
                          onChange={(e) => updateLine(ln.tempId, { tanggal_akhir: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm min-h-[40px]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Pola Hari</label>
                        <SearchableSelect
                          value={ln.pola_hari}
                          onChange={(e) => updateLine(ln.tempId, { pola_hari: e.target.value as 'HARI_KERJA' | 'SETIAP_HARI' })}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm min-h-[40px]"
                        >
                          <option value="SETIAP_HARI">Setiap Hari</option>
                          <option value="HARI_KERJA">Hari Kerja (Sen–Jum)</option>
                        </SearchableSelect>
                      </div>
                      <div className="col-span-2 lg:col-span-1">
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Target Tayang
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={ln.target_tayang}
                          onChange={(e) => updateLine(ln.tempId, { target_tayang: e.target.value })}
                          placeholder="Kosong = periode"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums min-h-[40px]"
                        />
                      </div>
                    </div>

                    {/* Ringkasan Ketersediaan Langsung */}
                    {ln.media_ids.length > 0 && (
                      <div
                        className={`rounded-lg border px-4 py-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                          kurang > 0
                            ? 'border-amber-300 bg-amber-50 text-amber-950'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          {kurang > 0 ? (
                            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
                          ) : (
                            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700" aria-hidden="true" />
                          )}
                          <div>
                            <p className="font-semibold tabular-nums">
                              diminta {diminta}, tersedia {tersedia}, kurang {kurang}
                            </p>
                            <p className="mt-0.5 opacity-80">
                              {avail.perMedia
                                .map((p) => `${p.nama}: ${p.tersedia} bebas (${p.terisi}/${p.totalRenop})`)
                                .join(' · ')}
                            </p>
                          </div>
                        </div>

                        {kurang > 0 && tersedia > 0 && (
                          <button
                            type="button"
                            onClick={() => updateLine(ln.tempId, { jumlah_unit: tersedia })}
                            className="rounded-md border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 whitespace-nowrap shrink-0"
                          >
                            Penuhi sebagian ({tersedia} unit)
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              <p className="text-xs text-slate-600 leading-relaxed">
                Langkah ini bersifat opsional. Anda dapat mengusulkan nomor body sekarang (status awal{' '}
                <strong className="text-slate-900">DIUSULKAN</strong>) atau mengisinya nanti dari halaman detail order setelah mendapat konfirmasi operator.
              </p>

              {lines.map((ln, idx) => {
                const rtKode = master.Rute.find((r) => r.id === ln.rute_id)?.kode_rute || '?';
                const tpNama = master.TipeBus.find((t) => t.id === ln.tipe_bus_id)?.nama || '?';
                const jbLabel = ln.jenis_bus_id
                  ? master.JenisBus.find((j) => j.id === ln.jenis_bus_id)?.label || ''
                  : '';
                return (
                  <div key={ln.tempId} className="space-y-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      Baris #{idx + 1}: {ln.brand} · Rute {rtKode} · {tpNama}
                      {jbLabel ? ` · ${jbLabel}` : ''} ({ln.jumlah_unit} unit)
                    </h3>
                    <BodyNumberPicker
                      master={master}
                      orders={orders}
                      barisOrders={barisOrders}
                      unitMedia={unitMedia}
                      tipeBusId={ln.tipe_bus_id}
                      jenisBusId={ln.jenis_bus_id}
                      mediaIds={ln.media_ids}
                      selectedIds={ln.armada_ids}
                      onChange={(nextIds) => updateLine(ln.tempId, { armada_ids: nextIds })}
                      maxSelect={ln.jumlah_unit}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Navigasi Wizard */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
          <div>
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 min-h-[42px]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Kembali
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 min-h-[42px]"
              >
                Batal
              </button>
            )}
          </div>

          <div>
            {step < 3 ? (
              <button
                type="button"
                onClick={() => {
                  if (step === 1 && !validateStep1()) return;
                  if (step === 2 && !validateStep2()) return;
                  setStep((s) => (s + 1) as 1 | 2 | 3);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#005EA8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0B3A6E] min-h-[42px]"
              >
                Lanjut
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleSubmit()}
                disabled={saving}
                className="rounded-lg bg-[#005EA8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0B3A6E] disabled:opacity-50 min-h-[42px]"
              >
                {saving ? 'Menyimpan Order...' : 'Simpan Order'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
