import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, Search } from 'lucide-react';
import type { BarisOrder, MasterDataMap, OrderRecord, UnitMedia } from '../../types';
import { getArmadaCandidates } from '../../lib/availability';

interface BodyNumberPickerProps {
  master: MasterDataMap;
  orders: OrderRecord[];
  barisOrders: BarisOrder[];
  unitMedia: UnitMedia[];
  tipeBusId: string;
  operatorId?: string;
  mediaIds: string[];
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
  maxSelect?: number;
  excludeBarisOrderId?: string;
}

export const BodyNumberPicker: React.FC<BodyNumberPickerProps> = ({
  master,
  orders,
  barisOrders,
  unitMedia,
  tipeBusId,
  operatorId,
  mediaIds,
  selectedIds,
  onChange,
  maxSelect,
  excludeBarisOrderId,
}) => {
  const [query, setQuery] = useState('');

  const candidates = useMemo(
    () =>
      getArmadaCandidates(
        master,
        orders,
        barisOrders,
        unitMedia,
        tipeBusId,
        mediaIds,
        excludeBarisOrderId,
        operatorId
      ),
    [master, orders, barisOrders, unitMedia, tipeBusId, mediaIds, excludeBarisOrderId, operatorId]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter(
      (c) =>
        String(c.armada.nomor_body ?? '').toLowerCase().includes(q) ||
        String(c.armada.nomor_body_norm ?? '').toLowerCase().includes(q) ||
        String(c.tipeNama ?? '').toLowerCase().includes(q) ||
        String(c.operatorNama ?? '').toLowerCase().includes(q)
    );
  }, [candidates, query]);

  const toggle = (armadaId: string) => {
    if (selectedIds.includes(armadaId)) {
      onChange(selectedIds.filter((id) => id !== armadaId));
    } else {
      if (maxSelect && selectedIds.length >= maxSelect) {
        return;
      }
      onChange([...selectedIds, armadaId]);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search
            className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nomor body, tipe bus, atau operator..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm min-h-[40px]"
          />
        </div>
        <p className="text-xs text-slate-600 tabular-nums whitespace-nowrap">
          Dipilih: <strong className="text-[#0B3A6E]">{selectedIds.length}</strong>
          {maxSelect ? ` / ${maxSelect} unit` : ' unit'} · Status awal{' '}
          <strong className="text-slate-900">DIUSULKAN</strong>
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 max-h-72 overflow-y-auto">
        {filtered.map((c) => {
          const isSelected = selectedIds.includes(c.armada.id);
          const hasConflict = c.conflictExclusive.length > 0;
          const disabledByMax = !isSelected && Boolean(maxSelect && selectedIds.length >= maxSelect);

          return (
            <button
              key={c.armada.id}
              type="button"
              onClick={() => toggle(c.armada.id)}
              disabled={disabledByMax && !isSelected}
              className={`w-full px-4 py-3 text-left flex items-start justify-between gap-3 transition-colors min-h-[54px] ${
                isSelected
                  ? 'bg-[#005EA8]/[0.06]'
                  : hasConflict || !c.supported
                    ? 'bg-slate-50/90 text-slate-400 hover:bg-slate-100/80'
                    : 'hover:bg-slate-50'
              } disabled:opacity-50`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span
                    className={`font-mono text-sm font-semibold ${
                      isSelected
                        ? 'text-[#0B3A6E]'
                        : hasConflict || !c.supported
                          ? 'text-slate-500'
                          : 'text-slate-900'
                    }`}
                  >
                    {c.armada.nomor_body}
                  </span>
                  <span className="text-xs text-slate-500">
                    {c.tipeNama} · {c.operatorNama}
                  </span>
                </div>

                {!c.supported && (
                  <p className="mt-1 flex items-center gap-1 text-xs text-amber-700">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Matriks Media: tipe bus & operator ini belum mendukung seluruh media yang dipilih.
                  </p>
                )}

                {hasConflict && (
                  <p className="mt-1 flex items-start gap-1 text-xs text-red-700">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      Media eksklusif sedang terisi:{' '}
                      {c.conflictExclusive
                        .map((x) => `${x.mediaNama} (${x.brand} · ${x.noOrder})`)
                        .join(', ')}
                    </span>
                  </p>
                )}

                {!hasConflict && c.activeBrands.length > 0 && (
                  <p className="mt-1 text-xs text-slate-500">
                    Brand lain terpasang:{' '}
                    {c.activeBrands.map((b) => `${b.mediaNama}: ${b.brand}`).join(' · ')}
                  </p>
                )}
              </div>

              <span
                aria-hidden="true"
                className={`mt-1 h-6 w-6 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                  isSelected
                    ? 'bg-[#005EA8] border-[#005EA8] text-white'
                    : 'bg-white border-slate-300 text-transparent'
                }`}
              >
                <Check className="h-4 w-4" />
              </span>
            </button>
          );
        })}

        {filtered.length === 0 && (
          <div className="p-6 text-center text-xs text-slate-500">
            Tidak ada armada untuk tipe bus &amp; operator ini yang cocok dengan pencarian.
          </div>
        )}
      </div>
    </div>
  );
};
