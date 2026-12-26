import React, { useMemo, useState } from 'react';
import { Check, Copy, Save, RotateCcw, Upload } from 'lucide-react';
import type { MasterDataMap, MatriksMedia } from '../../types';
import { apiCall } from '../../lib/api';
import { formatMediaKategori } from '../../lib/utils';
import { SearchableSelect } from '../SearchableSelect';

interface MatriksMediaEditorProps {
  master: MasterDataMap;
  onUpdated: (next: MatriksMedia[]) => void;
  onOpenImport?: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const MatriksMediaEditor: React.FC<MatriksMediaEditorProps> = ({
  master,
  onUpdated,
  onOpenImport,
  onNotify,
}) => {
  const tipeList = useMemo(() => master.TipeBus.filter((t) => t.aktif), [master.TipeBus]);
  const mediaList = useMemo(() => master.Media.filter((m) => m.aktif), [master.Media]);
  const operatorList = useMemo(
    () =>
      master.Operator.filter((o) => o.aktif).sort((a, b) =>
        String(a.nama ?? '').localeCompare(String(b.nama ?? ''), 'id')
      ),
    [master.Operator]
  );

  const [selectedTipeId, setSelectedTipeId] = useState<string>(tipeList[0]?.id || '');
  const [copySourceId, setCopySourceId] = useState<string>('');
  const [saving, setSaving] = useState(false);

  // Draft lokal menyimpan perubahan sebelum tombol Simpan ditekan
  const [draft, setDraft] = useState<Record<string, boolean>>({});

  const cellKey = (tipeId: string, operatorId: string, mediaId: string) =>
    `${tipeId}|${operatorId}|${mediaId}`;

  const isBoolTrue = (v: unknown) =>
    v === true || v === 1 || String(v ?? '').trim().toLowerCase() === 'true';

  const getSavedValue = (tipeId: string, operatorId: string, mediaId: string): boolean | undefined => {
    const tbId = String(tipeId ?? '').trim();
    const opId = String(operatorId ?? '').trim();
    const mdId = String(mediaId ?? '').trim();
    let best: MatriksMedia | undefined;
    for (const m of master.MatriksMedia) {
      if (!isBoolTrue(m.aktif)) continue;
      if (String(m.tipe_bus_id ?? '').trim() !== tbId) continue;
      if (String(m.operator_id ?? '').trim() !== opId) continue;
      if (String(m.media_id ?? '').trim() !== mdId) continue;
      if (!best || String(m.updated_at ?? '') >= String(best.updated_at ?? '')) {
        best = m;
      }
    }
    return best ? isBoolTrue(best.tersedia) : undefined;
  };

  const getCellValue = (tipeId: string, operatorId: string, mediaId: string): { checked: boolean; isOverride: boolean } => {
    const k = cellKey(tipeId, operatorId, mediaId);
    const defaultVal =
      draft[cellKey(tipeId, '', mediaId)] !== undefined
        ? draft[cellKey(tipeId, '', mediaId)]
        : getSavedValue(tipeId, '', mediaId) ?? false;

    if (!operatorId) {
      return { checked: defaultVal, isOverride: false };
    }

    if (draft[k] !== undefined) {
      return { checked: draft[k], isOverride: true };
    }
    const savedOverride = getSavedValue(tipeId, operatorId, mediaId);
    if (savedOverride !== undefined) {
      return { checked: savedOverride, isOverride: true };
    }
    return { checked: defaultVal, isOverride: false };
  };

  const toggleCell = (tipeId: string, operatorId: string, mediaId: string) => {
    const current = getCellValue(tipeId, operatorId, mediaId).checked;
    setDraft((prev) => ({ ...prev, [cellKey(tipeId, operatorId, mediaId)]: !current }));
  };

  const handleCheckAll = (checked: boolean) => {
    if (!selectedTipeId) return;
    setDraft((prev) => {
      const next = { ...prev };
      for (const m of mediaList) {
        next[cellKey(selectedTipeId, '', m.id)] = checked;
      }
      return next;
    });
  };

  const handleCopyFromTipe = () => {
    if (!selectedTipeId || !copySourceId || copySourceId === selectedTipeId) return;
    setDraft((prev) => {
      const next = { ...prev };
      for (const m of mediaList) {
        const srcVal = getCellValue(copySourceId, '', m.id).checked;
        next[cellKey(selectedTipeId, '', m.id)] = srcVal;
      }
      return next;
    });
    const srcName = tipeList.find((t) => t.id === copySourceId)?.nama || 'tipe lain';
    onNotify('info', `Pengaturan default disalin dari ${srcName}. Klik Simpan Perubahan untuk menerapkan.`);
  };

  const handleResetOperatorToDefault = (operatorId: string) => {
    setDraft((prev) => {
      const next = { ...prev };
      for (const m of mediaList) {
        const defVal = getCellValue(selectedTipeId, '', m.id).checked;
        next[cellKey(selectedTipeId, operatorId, m.id)] = defVal;
      }
      return next;
    });
  };

  const dirtyCount = Object.keys(draft).length;

  const handleSave = async () => {
    const entries = Object.entries(draft).map(([k, tersedia]) => {
      const [tipe_bus_id, operator_id, media_id] = k.split('|');
      return { tipe_bus_id, operator_id, media_id, tersedia };
    });
    if (entries.length === 0) return;

    setSaving(true);
    const res = await apiCall<MatriksMedia[]>('saveMatriksMediaBatch', { entries });
    setSaving(false);

    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal menyimpan matriks media.');
      return;
    }

    onUpdated(res.data);
    setDraft({});
    onNotify('success', `${entries.length} sel matriks media berhasil disimpan.`);
  };

  if (tipeList.length === 0 || mediaList.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
        Tambahkan minimal satu Tipe Bus dan Media terlebih dahulu untuk mengatur matriks ketersediaan.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Toolbar Pilihan Tipe Bus & Aksi Massal */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 mr-1">Tipe Bus:</span>
          <div className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
            {tipeList.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSelectedTipeId(t.id);
                  if (copySourceId === t.id) setCopySourceId('');
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap min-h-[34px] ${
                  selectedTipeId === t.id
                    ? 'bg-white text-[#0B3A6E] shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.nama}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SearchableSelect
            value={copySourceId}
            onChange={(e) => setCopySourceId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 min-h-[36px]"
            aria-label="Pilih tipe bus sumber untuk disalin"
          >
            <option value="">Pilih sumber salin...</option>
            {tipeList
              .filter((t) => t.id !== selectedTipeId)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nama}
                </option>
              ))}
          </SearchableSelect>
          <button
            type="button"
            onClick={handleCopyFromTipe}
            disabled={!copySourceId}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 min-h-[36px] whitespace-nowrap"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            Salin dari tipe lain
          </button>
          <button
            type="button"
            onClick={() => handleCheckAll(true)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[36px] whitespace-nowrap"
          >
            Centang semua
          </button>
          <button
            type="button"
            onClick={() => handleCheckAll(false)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[36px] whitespace-nowrap"
          >
            Kosongkan
          </button>
          {onOpenImport && (
            <button
              type="button"
              onClick={onOpenImport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#005EA8]/35 bg-[#005EA8]/5 px-3 py-1.5 text-xs font-semibold text-[#0B3A6E] hover:bg-[#005EA8]/12 min-h-[36px] whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Impor Excel
            </button>
          )}
        </div>
      </div>

      {/* Grid Centang Matriks */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 sticky left-0 bg-slate-50 min-w-[210px]">
                  Cakupan (Default / Operator)
                </th>
                {mediaList.map((m) => (
                  <th key={m.id} className="py-3 px-3 text-center min-w-[115px]">
                    <div className="text-slate-900">{m.nama}</div>
                    <div className="text-[11px] font-normal text-slate-400">
                      {formatMediaKategori(m.kategori)}
                      {m.eksklusif ? ' · Eksklusif' : ''}
                    </div>
                  </th>
                ))}
                <th className="py-3 px-3 text-right min-w-[90px]">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {/* Baris Default Tipe Bus */}
              <tr className="bg-[#005EA8]/[0.03]">
                <td className="py-3.5 px-4 sticky left-0 bg-[#F5F9FD] font-semibold text-[#0B3A6E]">
                  Default Tipe {tipeList.find((t) => t.id === selectedTipeId)?.nama}
                  <p className="text-[11px] font-normal text-slate-500">
                    Berlaku bagi semua operator bertipe ini
                  </p>
                </td>
                {mediaList.map((m) => {
                  const state = getCellValue(selectedTipeId, '', m.id);
                  return (
                    <td key={m.id} className="py-3 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => toggleCell(selectedTipeId, '', m.id)}
                        aria-label={`Default ${m.nama}: ${state.checked ? 'tersedia' : 'tidak tersedia'}`}
                        className={`mx-auto h-9 w-9 rounded-lg border flex items-center justify-center transition-colors ${
                          state.checked
                            ? 'bg-[#005EA8] border-[#005EA8] text-white'
                            : 'bg-white border-slate-300 text-transparent hover:border-slate-400'
                        }`}
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </td>
                  );
                })}
                <td className="py-3 px-3 text-right text-xs text-slate-400">Default</td>
              </tr>

              {/* Baris Override per Operator */}
              {operatorList.map((op) => {
                return (
                  <tr key={op.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 sticky left-0 bg-white">
                      <div className="font-medium text-slate-900">{op.nama}</div>
                      <div className="text-[11px] text-slate-500">Override Operator</div>
                    </td>
                    {mediaList.map((m) => {
                      const state = getCellValue(selectedTipeId, op.id, m.id);
                      return (
                        <td key={m.id} className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => toggleCell(selectedTipeId, op.id, m.id)}
                            aria-label={`${op.nama} - ${m.nama}: ${state.checked ? 'tersedia' : 'tidak tersedia'}`}
                            className={`mx-auto h-9 w-9 rounded-lg border flex items-center justify-center transition-colors ${
                              state.checked
                                ? state.isOverride
                                  ? 'bg-[#0F4880] border-[#0F4880] text-white'
                                  : 'bg-[#005EA8]/20 border-[#005EA8]/40 text-[#0B3A6E]'
                                : state.isOverride
                                  ? 'bg-red-50 border-red-300 text-red-400'
                                  : 'bg-white border-slate-200 text-transparent hover:border-slate-300'
                            }`}
                          >
                            <Check className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </td>
                      );
                    })}
                    <td className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleResetOperatorToDefault(op.id)}
                        title="Samakan dengan default tipe bus"
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-[#005EA8]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Reset
                      </button>
                    </td>
                  </tr>
                );
              })}

              {operatorList.length === 0 && (
                <tr>
                  <td colSpan={mediaList.length + 2} className="py-6 px-4 text-center text-xs text-slate-500">
                    Belum ada Operator aktif. Tambahkan di tab Operator jika butuh penimpaan khusus per operator.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Simpan */}
        <div className="border-t border-slate-200 bg-slate-50/60 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-600">
            Biru solid: tersedia (default/override) · Biru muda: mewarisi default tipe ·
            Merah muda: override dimatikan.
            {dirtyCount > 0 && (
              <span className="ml-2 font-semibold text-[#F47920]">
                {dirtyCount} perubahan belum disimpan
              </span>
            )}
          </p>
          <div className="flex items-center gap-2">
            {dirtyCount > 0 && (
              <button
                type="button"
                onClick={() => setDraft({})}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[38px]"
              >
                Batalkan
              </button>
            )}
            <button
              type="button"
              onClick={handleSave}
              disabled={dirtyCount === 0 || saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#005EA8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B3A6E] disabled:opacity-50 min-h-[38px]"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
