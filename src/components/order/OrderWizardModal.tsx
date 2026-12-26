import React, { useMemo, useState } from 'react';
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
  operator_id: string;
  media_ids: string[];
  jumlah_unit: string;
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
  const isRowActive = (v: unknown) =>
    v === true || v === 1 || String(v ?? '').trim().toLowerCase() === 'true';

  const activeTipeMap = useMemo(
    () =>
      new Map(
        master.TipeBus.filter((t) => isRowActive(t.aktif)).map((t) => [String(t.id ?? '').trim(), t])
      ),
    [master.TipeBus]
  );
  const activeOperatorMap = useMemo(
    () =>
      new Map(
        master.Operator.filter((o) => isRowActive(o.aktif)).map((o) => [String(o.id ?? '').trim(), o])
      ),
    [master.Operator]
  );
  const activeMedia = master.Media.filter((m) => isRowActive(m.aktif));

  /**
   * Menghitung daftar Tipe Bus dan Operator yang benar-benar memiliki sisa kuota > 0
   * berdasarkan pasangan aktif di Renop dan dukungan MatriksMedia untuk rute + media terpilih.
   */
  const getAvailableOptions = (ruteId: string, mediaIds: string[]) => {
    const cleanRuteId = String(ruteId ?? '').trim();
    if (!cleanRuteId || mediaIds.length === 0) {
      return {
        tipes: [] as Array<{ id: string; nama: string; totalTersedia: number }>,
        operatorsByTipe: new Map<string, Array<{ id: string; nama: string; tersedia: number }>>(),
        emptyReason: '',
        emptyDetails: [] as string[],
      };
    }

    let renopCountOnRute = 0;
    let missingPairCount = 0;
    const pairKeys = new Set<string>();
    const pairs: Array<{ tipeId: string; opId: string; renopJumlah: number }> = [];
    const pairIndex = new Map<string, number>();
    for (const rn of master.Renop) {
      if (!isRowActive(rn.aktif) || String(rn.rute_id ?? '').trim() !== cleanRuteId) continue;
      renopCountOnRute += 1;
      const tipeId = String(rn.tipe_bus_id ?? '').trim();
      const opId = String(rn.operator_id ?? '').trim();
      if (!tipeId || !opId || !activeTipeMap.has(tipeId) || !activeOperatorMap.has(opId)) {
        missingPairCount += 1;
        continue;
      }
      const key = `${tipeId}|${opId}`;
      if (pairKeys.has(key)) {
        pairs[pairIndex.get(key)!].renopJumlah += Number(rn.jumlah || 0);
        continue;
      }
      pairKeys.add(key);
      pairIndex.set(key, pairs.length);
      pairs.push({ tipeId, opId, renopJumlah: Number(rn.jumlah || 0) });
    }

    const operatorsByTipe = new Map<string, Array<{ id: string; nama: string; tersedia: number }>>();
    const tipeTotals = new Map<string, number>();
    let supportedPairCount = 0;
    let fullPairCount = 0;
    const emptyDetails: string[] = [];

    for (const { tipeId, opId, renopJumlah } of pairs) {
      const av = calcComboAvailability(master, barisOrders, unitMedia, cleanRuteId, tipeId, mediaIds, opId);
      const allSupported = av.perMedia.length > 0 && av.perMedia.every((p) => p.totalRenop > 0);
      if (allSupported) supportedPairCount += 1;
      if (av.minTersedia <= 0) {
        const tipeNama = activeTipeMap.get(tipeId)!.nama;
        const opNama = activeOperatorMap.get(opId)!.nama;
        if (allSupported) {
          fullPairCount += 1;
          const fullSummary = av.perMedia
            .map((p) => `${p.nama}: ${p.terisi}/${p.totalRenop} terisi`)
            .join(', ');
          emptyDetails.push(`${tipeNama} · ${opNama} — Penuh (${fullSummary})`);
        } else {
          const missingMedia = av.perMedia
            .filter((p) => p.totalRenop <= 0)
            .map((p) => p.nama)
            .join(', ');
          emptyDetails.push(
            `${tipeNama} · ${opNama} — Renop ${renopJumlah} unit, belum mendukung: ${missingMedia}`
          );
        }
        continue;
      }
      const op = activeOperatorMap.get(opId)!;
      if (!operatorsByTipe.has(tipeId)) operatorsByTipe.set(tipeId, []);
      operatorsByTipe.get(tipeId)!.push({ id: opId, nama: op.nama, tersedia: av.minTersedia });
      tipeTotals.set(tipeId, (tipeTotals.get(tipeId) || 0) + av.minTersedia);
    }

    operatorsByTipe.forEach((list) => {
      list.sort((a, b) => String(a.nama).localeCompare(String(b.nama), 'id', { numeric: true }));
    });

    const tipes = Array.from(tipeTotals.entries())
      .map(([id, totalTersedia]) => ({
        id,
        nama: activeTipeMap.get(id)!.nama,
        totalTersedia,
      }))
      .sort((a, b) => String(a.nama).localeCompare(String(b.nama), 'id', { numeric: true }));

    let emptyReason = '';
    if (tipes.length === 0) {
      if (renopCountOnRute === 0) {
        emptyReason = 'Belum ada kuota Renop aktif untuk rute ini. Tambahkan di Master Data → Renop.';
      } else if (pairs.length === 0 && missingPairCount > 0) {
        emptyReason =
          'Data Renop pada rute ini belum memiliki pasangan Tipe Bus & Operator aktif. Periksa Master Data → Renop (atau redeploy Code.gs bila baru migrasi).';
      } else if (supportedPairCount === 0) {
        emptyReason =
          'Tipe Bus & Operator pada rute ini belum mendukung kombinasi media tersebut di Master Data → Matriks Media. Pastikan kotak media sudah dicentang dan disimpan.';
      } else if (fullPairCount > 0) {
        emptyReason =
          'Seluruh kuota Renop untuk kombinasi rute dan media ini sedang terisi penuh (sisa 0 unit).';
      } else {
        emptyReason =
          'Tidak ada unit Tipe Bus & Operator yang tersedia untuk kombinasi rute dan media ini. Pilih rute atau kombinasi media lain.';
      }
    }

    return { tipes, operatorsByTipe, emptyReason, emptyDetails: tipes.length === 0 ? emptyDetails : [] };
  };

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
    operator_id: '',
    media_ids: [],
    jumlah_unit: '1',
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

  const handleRuteChange = (ln: DraftBaris, nextRuteId: string) => {
    if (ln.media_ids.length === 0 || !nextRuteId) {
      const hadSelection = Boolean(ln.tipe_bus_id || ln.operator_id || ln.armada_ids.length);
      updateLine(ln.tempId, {
        rute_id: nextRuteId,
        tipe_bus_id: '',
        operator_id: '',
        armada_ids: [],
      });
      if (hadSelection) {
        onNotify('info', 'Pilihan Tipe Bus & Operator direset mengikuti perubahan rute.');
      }
      return;
    }

    const opts = getAvailableOptions(nextRuteId, ln.media_ids);
    const nextOps = ln.tipe_bus_id ? opts.operatorsByTipe.get(ln.tipe_bus_id) || [] : [];
    const tipeValid = Boolean(ln.tipe_bus_id && nextOps.length > 0);
    const opValid = Boolean(tipeValid && ln.operator_id && nextOps.some((o) => o.id === ln.operator_id));

    const nextTipeId = tipeValid ? ln.tipe_bus_id : '';
    const nextOpId = opValid ? ln.operator_id : '';
    const wasReset = (ln.tipe_bus_id && !tipeValid) || (ln.operator_id && !opValid);

    updateLine(ln.tempId, {
      rute_id: nextRuteId,
      tipe_bus_id: nextTipeId,
      operator_id: nextOpId,
      armada_ids: [],
    });

    if (wasReset) {
      onNotify('info', 'Tipe Bus / Operator direset karena tidak tersedia pada rute baru.');
    }
  };

  const toggleMedia = (tempId: string, mediaId: string) => {
    const ln = lines.find((l) => l.tempId === tempId);
    if (!ln) return;
    const exists = ln.media_ids.includes(mediaId);
    const nextMedia = exists ? ln.media_ids.filter((m) => m !== mediaId) : [...ln.media_ids, mediaId];

    if (!ln.rute_id || nextMedia.length === 0) {
      const hadSelection = Boolean(ln.tipe_bus_id || ln.operator_id || ln.armada_ids.length);
      updateLine(tempId, {
        media_ids: nextMedia,
        tipe_bus_id: '',
        operator_id: '',
        armada_ids: [],
      });
      if (hadSelection && nextMedia.length === 0) {
        onNotify('info', 'Tipe Bus & Operator direset karena kombinasi media kosong.');
      }
      return;
    }

    const opts = getAvailableOptions(ln.rute_id, nextMedia);
    const nextOps = ln.tipe_bus_id ? opts.operatorsByTipe.get(ln.tipe_bus_id) || [] : [];
    const tipeValid = Boolean(ln.tipe_bus_id && nextOps.length > 0);
    const opValid = Boolean(tipeValid && ln.operator_id && nextOps.some((o) => o.id === ln.operator_id));

    const nextTipeId = tipeValid ? ln.tipe_bus_id : '';
    const nextOpId = opValid ? ln.operator_id : '';
    const wasReset = (ln.tipe_bus_id && !tipeValid) || (ln.operator_id && !opValid);

    updateLine(tempId, {
      media_ids: nextMedia,
      tipe_bus_id: nextTipeId,
      operator_id: nextOpId,
      armada_ids: [],
    });

    if (wasReset) {
      onNotify('info', 'Tipe Bus / Operator direset karena tidak tersedia pada kombinasi media baru.');
    }
  };

  const handleTipeChange = (ln: DraftBaris, nextTipeId: string) => {
    const opts = getAvailableOptions(ln.rute_id, ln.media_ids);
    const nextOps = nextTipeId ? opts.operatorsByTipe.get(nextTipeId) || [] : [];
    const opValid = Boolean(ln.operator_id && nextOps.some((o) => o.id === ln.operator_id));
    updateLine(ln.tempId, {
      tipe_bus_id: nextTipeId,
      operator_id: opValid ? ln.operator_id : '',
      armada_ids: [],
    });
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
      if (!l.brand.trim() || !l.rute_id || !l.tipe_bus_id || !l.operator_id || l.media_ids.length === 0 || !l.tanggal_awal || !l.tanggal_akhir) {
        onNotify('error', `Lengkapi semua kolom wajib (termasuk Tipe Bus & Operator) pada Baris #${i + 1}.`);
        return false;
      }
      if (l.tanggal_akhir < l.tanggal_awal) {
        onNotify('error', `Tanggal akhir pada Baris #${i + 1} tidak boleh sebelum tanggal awal.`);
        return false;
      }
      const jumlahNum = Number(l.jumlah_unit);
      if (l.jumlah_unit.trim() === '' || !Number.isFinite(jumlahNum) || jumlahNum < 1) {
        onNotify('error', `Jumlah unit pada Baris #${i + 1} wajib diisi dengan angka minimal 1.`);
        return false;
      }
      const avail = calcComboAvailability(
        master,
        barisOrders,
        unitMedia,
        l.rute_id,
        l.tipe_bus_id,
        l.media_ids,
        l.operator_id
      );
      if (avail.minTersedia <= 0) {
        onNotify('error', `Kombinasi Rute, Media, Tipe Bus, dan Operator pada Baris #${i + 1} tidak tersedia (sisa 0 unit).`);
        return false;
      }
      if (Math.round(jumlahNum) > avail.minTersedia) {
        onNotify('error', `Jumlah unit pada Baris #${i + 1} (${Math.round(jumlahNum)}) melebihi sisa tersedia (${avail.minTersedia} unit).`);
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
          operator_id: l.operator_id,
          media_ids: l.media_ids,
          jumlah_unit: Math.max(1, Math.round(Number(l.jumlah_unit))),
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
                const availOptions = getAvailableOptions(ln.rute_id, ln.media_ids);
                const prereqReady = Boolean(ln.rute_id && ln.media_ids.length > 0);
                const availableTipes = availOptions.tipes;
                const availableOperators = ln.tipe_bus_id
                  ? availOptions.operatorsByTipe.get(ln.tipe_bus_id) || []
                  : [];

                const avail = calcComboAvailability(
                  master,
                  barisOrders,
                  unitMedia,
                  ln.rute_id,
                  ln.tipe_bus_id,
                  ln.media_ids,
                  ln.operator_id
                );
                const diminta = Math.max(0, Math.round(Number(ln.jumlah_unit) || 0));
                const tersedia = avail.minTersedia;
                const kurang = Math.max(0, diminta - tersedia);
                const comboSelected = Boolean(prereqReady && ln.tipe_bus_id && ln.operator_id);
                const tipePlaceholder = !ln.rute_id && ln.media_ids.length === 0
                  ? 'Pilih Rute & Media dulu...'
                  : !ln.rute_id
                    ? 'Pilih Rute dulu...'
                    : ln.media_ids.length === 0
                      ? 'Pilih Kombinasi Media dulu...'
                      : availableTipes.length === 0
                        ? 'Tidak ada Tipe Bus tersedia'
                        : 'Pilih Tipe Bus...';
                const opPlaceholder = !prereqReady
                  ? 'Pilih Rute & Media dulu...'
                  : !ln.tipe_bus_id
                    ? 'Pilih Tipe Bus dulu...'
                    : availableOperators.length === 0
                      ? 'Tidak ada Operator tersedia'
                      : 'Pilih Operator...';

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
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Nama Brand <span className="text-red-600">*</span>
                        </label>
                        <input
                          type="text"
                          value={ln.brand}
                          onChange={(e) => updateLine(ln.tempId, { brand: e.target.value })}
                          placeholder="Contoh: Kopi Nusantara"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm min-h-[40px]"
                        />
                      </div>
                      <div className="lg:col-span-2">
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Rute <span className="text-red-600">*</span>
                        </label>
                        <SearchableSelect
                          value={ln.rute_id}
                          onChange={(e) => handleRuteChange(ln, e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm min-h-[40px]"
                        >
                          <option value="">Pilih Rute...</option>
                          {activeRute.map((r) => (
                            <option key={r.id} value={r.id}>{r.kode_rute} — {r.nama_rute}</option>
                          ))}
                        </SearchableSelect>
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-slate-700 mb-1.5">
                        Kombinasi Media (Jenis Iklan) <span className="text-red-600">*</span>
                      </span>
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

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="lg:col-span-2">
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Tipe Bus <span className="text-red-600">*</span>
                        </label>
                        <SearchableSelect
                          value={ln.tipe_bus_id}
                          disabled={!prereqReady || availableTipes.length === 0}
                          onChange={(e) => handleTipeChange(ln, e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm min-h-[40px] disabled:bg-slate-100 disabled:text-slate-500"
                        >
                          <option value="">{tipePlaceholder}</option>
                          {availableTipes.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.nama} (sisa {t.totalTersedia} unit)
                            </option>
                          ))}
                        </SearchableSelect>
                      </div>
                      <div className="lg:col-span-2">
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Operator <span className="text-red-600">*</span>
                        </label>
                        <SearchableSelect
                          value={ln.operator_id}
                          disabled={!prereqReady || !ln.tipe_bus_id || availableOperators.length === 0}
                          onChange={(e) => {
                            updateLine(ln.tempId, {
                              operator_id: e.target.value,
                              armada_ids: [],
                            });
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm min-h-[40px] disabled:bg-slate-100 disabled:text-slate-500"
                        >
                          <option value="">{opPlaceholder}</option>
                          {availableOperators.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.nama} (sisa {o.tersedia} unit)
                            </option>
                          ))}
                        </SearchableSelect>
                      </div>
                    </div>

                    {prereqReady && availableTipes.length === 0 && (
                      <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800 flex items-start gap-2">
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
                        <div className="space-y-1">
                          <p>{availOptions.emptyReason}</p>
                          {availOptions.emptyDetails.length > 0 && (
                            <ul className="list-disc list-inside text-[11px] text-red-700 space-y-0.5">
                              {availOptions.emptyDetails.slice(0, 6).map((detail) => (
                                <li key={detail}>{detail}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Jumlah Unit</label>
                        <input
                          type="number"
                          min={1}
                          step={1}
                          value={ln.jumlah_unit}
                          onChange={(e) => updateLine(ln.tempId, { jumlah_unit: e.target.value })}
                          placeholder="1"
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
                    {comboSelected && (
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
                            onClick={() => updateLine(ln.tempId, { jumlah_unit: String(tersedia) })}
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
                const opNama = master.Operator.find((o) => o.id === ln.operator_id)?.nama || '?';
                return (
                  <div key={ln.tempId} className="space-y-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      Baris #{idx + 1}: {ln.brand} · Rute {rtKode} · {tpNama} · {opNama} ({Math.max(1, Math.round(Number(ln.jumlah_unit) || 0))} unit)
                    </h3>
                    <BodyNumberPicker
                      master={master}
                      orders={orders}
                      barisOrders={barisOrders}
                      unitMedia={unitMedia}
                      tipeBusId={ln.tipe_bus_id}
                      operatorId={ln.operator_id}
                      mediaIds={ln.media_ids}
                      selectedIds={ln.armada_ids}
                      onChange={(nextIds) => updateLine(ln.tempId, { armada_ids: nextIds })}
                      maxSelect={Math.max(1, Math.round(Number(ln.jumlah_unit) || 0))}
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
