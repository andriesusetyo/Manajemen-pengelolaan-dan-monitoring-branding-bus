import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { BarisOrder, MasterDataMap, OrderRecord, UnitMedia } from '../../types';
import { calcAvailability } from '../../lib/availability';
import { formatMediaKategori } from '../../lib/utils';
import { BodyNumberPicker } from './BodyNumberPicker';
import { SearchableSelect } from '../SearchableSelect';

interface KetersediaanViewProps {
  master: MasterDataMap;
  orders: OrderRecord[];
  barisOrders: BarisOrder[];
  unitMedia: UnitMedia[];
}

export const KetersediaanView: React.FC<KetersediaanViewProps> = ({
  master,
  orders,
  barisOrders,
  unitMedia,
}) => {
  const activeRute = useMemo(
    () =>
      master.Rute.filter((r) => r.aktif).sort((a, b) =>
        String(a.kode_rute ?? '').localeCompare(String(b.kode_rute ?? ''), 'id', { numeric: true })
      ),
    [master.Rute]
  );
  const activeTipe = useMemo(() => master.TipeBus.filter((t) => t.aktif), [master.TipeBus]);
  const activeMedia = useMemo(() => master.Media.filter((m) => m.aktif), [master.Media]);

  const [ruteFilter, setRuteFilter] = useState('');
  const [tipeFilter, setTipeFilter] = useState('');
  const [query, setQuery] = useState('');

  // Panel inspeksi nomor body
  const [inspectCell, setInspectCell] = useState<{
    ruteKode: string;
    tipeId: string;
    tipeNama: string;
    mediaId: string;
    mediaNama: string;
  } | null>(null);
  const [previewSelected, setPreviewSelected] = useState<string[]>([]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out: Array<{
      key: string;
      ruteId: string;
      ruteKode: string;
      ruteNama: string;
      tipeId: string;
      tipeNama: string;
      mediaStats: Array<{
        mediaId: string;
        mediaNama: string;
        totalRenop: number;
        terisi: number;
        tersedia: number;
      }>;
    }> = [];

    for (const rt of activeRute) {
      if (ruteFilter && rt.id !== ruteFilter) continue;
      for (const tp of activeTipe) {
        if (tipeFilter && tp.id !== tipeFilter) continue;
        if (
          q &&
          !String(rt.kode_rute ?? '').toLowerCase().includes(q) &&
          !String(rt.nama_rute ?? '').toLowerCase().includes(q) &&
          !String(tp.nama ?? '').toLowerCase().includes(q)
        ) {
          continue;
        }
        const mediaStats = activeMedia.map((md) => ({
          mediaId: md.id,
          mediaNama: md.nama,
          ...calcAvailability(master, barisOrders, unitMedia, rt.id, tp.id, md.id),
        }));
        const hasAnyRenop = mediaStats.some((s) => s.totalRenop > 0 || s.terisi > 0);
        if (!hasAnyRenop && !ruteFilter && !tipeFilter) continue;

        out.push({
          key: `${rt.id}|${tp.id}`,
          ruteId: rt.id,
          ruteKode: String(rt.kode_rute ?? ''),
          ruteNama: rt.nama_rute,
          tipeId: tp.id,
          tipeNama: tp.nama,
          mediaStats,
        });
      }
    }
    return out;
  }, [activeRute, activeTipe, activeMedia, ruteFilter, tipeFilter, query, master, barisOrders, unitMedia]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari kode/nama rute atau tipe..."
              className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm min-h-[42px]"
            />
          </div>
          <SearchableSelect
            value={ruteFilter}
            onChange={(e) => setRuteFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm min-h-[42px]"
            aria-label="Filter rute"
          >
            <option value="">Semua Rute</option>
            {activeRute.map((r) => (
              <option key={r.id} value={r.id}>
                {r.kode_rute} — {r.nama_rute}
              </option>
            ))}
          </SearchableSelect>
          <SearchableSelect
            value={tipeFilter}
            onChange={(e) => setTipeFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm min-h-[42px]"
            aria-label="Filter tipe bus"
          >
            <option value="">Semua Tipe Bus</option>
            {activeTipe.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nama}
              </option>
            ))}
          </SearchableSelect>
        </div>
      </div>

      {/* Tabel Rute x Tipe x Media */}
      <div className="rounded-xl border border-slate-200 bg-white card-accent-teal overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 sticky left-0 bg-slate-50 min-w-[200px]">
                  Rute · Tipe Bus
                </th>
                {activeMedia.map((m) => (
                  <th key={m.id} className="py-3 px-3 text-center min-w-[110px]">
                    <div className="text-slate-900">{m.nama}</div>
                    <div className="text-[11px] font-normal text-slate-400">
                      {formatMediaKategori(m.kategori)}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => (
                <tr key={row.key} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 sticky left-0 bg-white">
                    <div className="font-semibold text-slate-900">
                      <span className="font-mono text-[#0B3A6E] mr-1.5">{row.ruteKode}</span>
                      {row.tipeNama}
                    </div>
                    <div className="text-xs text-slate-500 truncate max-w-[220px]">
                      {row.ruteNama}
                    </div>
                  </td>
                  {row.mediaStats.map((st) => {
                    const selected =
                      inspectCell?.ruteKode === row.ruteKode &&
                      inspectCell?.tipeId === row.tipeId &&
                      inspectCell?.mediaId === st.mediaId;
                    return (
                      <td key={st.mediaId} className="py-2.5 px-2 text-center">
                        {st.totalRenop === 0 && st.terisi === 0 ? (
                          <span className="text-xs text-slate-300">—</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setInspectCell({
                                ruteKode: row.ruteKode,
                                tipeId: row.tipeId,
                                tipeNama: row.tipeNama,
                                mediaId: st.mediaId,
                                mediaNama: st.mediaNama,
                              });
                              setPreviewSelected([]);
                            }}
                            className={`w-full rounded-lg px-2 py-2 transition-colors tabular-nums ${
                              selected
                                ? 'bg-[#005EA8]/15 ring-1 ring-[#005EA8]'
                                : 'hover:bg-slate-100'
                            }`}
                          >
                            <div
                              className={`text-sm font-bold ${
                                st.tersedia === 0 ? 'text-red-700' : 'text-emerald-700'
                              }`}
                            >
                              {st.tersedia} bebas
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {st.terisi}/{st.totalRenop} terisi
                            </div>
                          </button>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={activeMedia.length + 1} className="py-10 px-4 text-center text-sm text-slate-500">
                    Tidak ada kombinasi rute, tipe bus, dan Renop yang sesuai filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="border-t border-slate-200 bg-slate-50/60 px-4 py-3 text-xs text-slate-600">
          Klik sel mana saja untuk memeriksa kandidat nomor body dari master Armada. Ketersediaan = Renop yang mendukung media dikurangi UnitMedia berstatus DIJADWALKAN_PASANG s.d. DIJADWALKAN_LEPAS.
        </div>
      </div>

      {/* Inspektor Nomor Body */}
      {inspectCell && (
        <section className="rounded-xl border border-slate-200 bg-white card-accent-blue p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Kandidat Nomor Body — Rute {inspectCell.ruteKode} · {inspectCell.tipeNama} · {inspectCell.mediaNama}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Bus dengan media eksklusif terisi ditampilkan abu-abu beserta peringatan brand yang menempatinya.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setInspectCell(null)}
              className="text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Tutup pratinjau
            </button>
          </div>
          <BodyNumberPicker
            master={master}
            orders={orders}
            barisOrders={barisOrders}
            unitMedia={unitMedia}
            tipeBusId={inspectCell.tipeId}
            mediaIds={[inspectCell.mediaId]}
            selectedIds={previewSelected}
            onChange={setPreviewSelected}
          />
        </section>
      )}
    </div>
  );
};
