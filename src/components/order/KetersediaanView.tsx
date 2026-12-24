import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { BarisOrder, MasterDataMap, OrderRecord, UnitMedia } from '../../types';
import {
  calcAvailability,
  isMediaSupported,
  isPairedTransitionChild,
  OCCUPIED_UNIT_STATUSES,
} from '../../lib/availability';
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
  const activeJenis = useMemo(
    () =>
      master.JenisBus.filter((j) => j.aktif).sort((a, b) =>
        String(a.label ?? '').localeCompare(String(b.label ?? ''), 'id', { numeric: true })
      ),
    [master.JenisBus]
  );
  const activeMedia = useMemo(() => master.Media.filter((m) => m.aktif), [master.Media]);

  const [ruteFilter, setRuteFilter] = useState('');
  const [tipeFilter, setTipeFilter] = useState('');
  const [jenisFilter, setJenisFilter] = useState('');
  const [query, setQuery] = useState('');

  const tipeMap = useMemo(() => new Map(master.TipeBus.map((t) => [t.id, t])), [master.TipeBus]);
  const jenisOptions = useMemo(() => {
    if (!tipeFilter) return activeJenis;
    return activeJenis.filter((j) => j.tipe_bus_id === tipeFilter);
  }, [activeJenis, tipeFilter]);

  const handleTipeChange = (nextTipeId: string) => {
    setTipeFilter(nextTipeId);
    if (nextTipeId && jenisFilter) {
      const match = activeJenis.find((j) => j.id === jenisFilter);
      if (!match || match.tipe_bus_id !== nextTipeId) {
        setJenisFilter('');
      }
    }
  };

  const handleJenisChange = (nextJenisId: string) => {
    setJenisFilter(nextJenisId);
    if (nextJenisId) {
      const match = activeJenis.find((j) => j.id === nextJenisId);
      if (match && match.tipe_bus_id && tipeFilter !== match.tipe_bus_id) {
        setTipeFilter(match.tipe_bus_id);
      }
    }
  };

  // Panel inspeksi nomor body
  const [inspectCell, setInspectCell] = useState<{
    ruteKode: string;
    tipeId: string;
    tipeNama: string;
    jenisId: string;
    jenisLabel: string;
    mediaId: string;
    mediaNama: string;
  } | null>(null);
  const [previewSelected, setPreviewSelected] = useState<string[]>([]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const ruteMap = new Map(master.Rute.map((r) => [r.id, r]));
    const jenisMap = new Map(master.JenisBus.map((j) => [j.id, j]));
    const armadaJenisMap = new Map(master.Armada.map((a) => [a.id, String(a.jenis_bus_id ?? '').trim()]));
    const boMap = new Map(barisOrders.filter((b) => b.aktif).map((b) => [b.id, b]));

    const comboSet = new Map<string, { ruteId: string; tipeId: string; jenisId: string; renopJumlah: number }>();
    const defaultRenopRows: Array<{ ruteId: string; tipeId: string; jumlah: number }> = [];

    for (const rn of master.Renop) {
      if (!rn.aktif) continue;
      const ruteId = String(rn.rute_id ?? '').trim();
      const jenisId = String(rn.jenis_bus_id ?? '').trim();
      const jb = jenisId ? jenisMap.get(jenisId) : undefined;
      const tipeId = String(rn.tipe_bus_id ?? '').trim() || jb?.tipe_bus_id || '';
      if (!ruteId || !tipeId) continue;
      if (!jenisId) {
        defaultRenopRows.push({ ruteId, tipeId, jumlah: Number(rn.jumlah || 0) });
      }
      const key = `${ruteId}|${tipeId}|${jenisId}`;
      const existing = comboSet.get(key);
      if (existing) existing.renopJumlah += Number(rn.jumlah || 0);
      else comboSet.set(key, { ruteId, tipeId, jenisId, renopJumlah: Number(rn.jumlah || 0) });
    }

    const unitById = new Map(unitMedia.map((u) => [u.id, u]));
    const defaultOccupiedCount = new Map<string, number>();
    for (const um of unitMedia) {
      if (!um.aktif || !OCCUPIED_UNIT_STATUSES.has(um.status)) continue;
      if (isPairedTransitionChild(um, unitById)) continue;
      const bo = boMap.get(um.baris_order_id);
      if (!bo) continue;
      const ruteId = String(bo.rute_id ?? '').trim();
      const tipeId = String(bo.tipe_bus_id ?? '').trim();
      if (!ruteId || !tipeId) continue;
      const jenisId = armadaJenisMap.get(um.armada_id) || String(bo.jenis_bus_id ?? '').trim();
      if (!jenisId) {
        const dk = `${ruteId}|${tipeId}|${um.media_id}`;
        defaultOccupiedCount.set(dk, (defaultOccupiedCount.get(dk) || 0) + 1);
      }
      const key = `${ruteId}|${tipeId}|${jenisId}`;
      if (!comboSet.has(key)) {
        comboSet.set(key, { ruteId, tipeId, jenisId, renopJumlah: 0 });
      }
    }

    // Jika filter rute + tipe + jenis dipilih lengkap namun belum ada Renop/unit, tetap tampilkan agar ada umpan balik jelas.
    if (ruteFilter && tipeFilter && jenisFilter) {
      const fk = `${ruteFilter}|${tipeFilter}|${jenisFilter}`;
      if (!comboSet.has(fk)) {
        comboSet.set(fk, { ruteId: ruteFilter, tipeId: tipeFilter, jenisId: jenisFilter, renopJumlah: 0 });
      }
    }

    const out: Array<{
      key: string;
      ruteId: string;
      ruteKode: string;
      ruteNama: string;
      tipeId: string;
      tipeNama: string;
      jenisId: string;
      jenisLabel: string;
      renopJumlah: number;
      mediaStats: Array<{
        mediaId: string;
        mediaNama: string;
        totalRenop: number;
        terisi: number;
        tersedia: number;
      }>;
    }> = [];

    comboSet.forEach(({ ruteId, tipeId, jenisId, renopJumlah }, key) => {
      if (ruteFilter && ruteId !== ruteFilter) return;
      if (tipeFilter && tipeId !== tipeFilter) return;
      if (jenisFilter && jenisId !== jenisFilter) return;

      const rt = ruteMap.get(ruteId);
      const tp = tipeMap.get(tipeId);
      if (!rt || !tp) return;
      const jb = jenisId ? jenisMap.get(jenisId) : undefined;
      const jenisLabel = jb?.label || (jenisId ? jenisId : 'Default Tipe');

      if (
        q &&
        !String(rt.kode_rute ?? '').toLowerCase().includes(q) &&
        !String(rt.nama_rute ?? '').toLowerCase().includes(q) &&
        !String(tp.nama ?? '').toLowerCase().includes(q) &&
        !String(jenisLabel).toLowerCase().includes(q)
      ) {
        return;
      }

      const mediaStats = activeMedia.map((md) => {
        if (jenisId) {
          return {
            mediaId: md.id,
            mediaNama: md.nama,
            ...calcAvailability(master, barisOrders, unitMedia, ruteId, tipeId, md.id, jenisId),
          };
        }
        // Bucket terpisah untuk Renop lama / unit tanpa jenis_bus_id agar tidak terhitung ganda
        const totalRenop = defaultRenopRows
          .filter(
            (dr) =>
              dr.ruteId === ruteId &&
              dr.tipeId === tipeId &&
              isMediaSupported(master, tipeId, '', md.id)
          )
          .reduce((sum, dr) => sum + dr.jumlah, 0);
        const terisi = defaultOccupiedCount.get(`${ruteId}|${tipeId}|${md.id}`) || 0;
        return {
          mediaId: md.id,
          mediaNama: md.nama,
          totalRenop,
          terisi,
          tersedia: Math.max(0, totalRenop - terisi),
        };
      });

      const hasAnyActivity = mediaStats.some((s) => s.totalRenop > 0 || s.terisi > 0);
      if (!hasAnyActivity && !ruteFilter && !tipeFilter && !jenisFilter) return;

      out.push({
        key,
        ruteId,
        ruteKode: String(rt.kode_rute ?? ''),
        ruteNama: rt.nama_rute,
        tipeId,
        tipeNama: tp.nama,
        jenisId,
        jenisLabel,
        renopJumlah,
        mediaStats,
      });
    });

    out.sort((a, b) => {
      const rCmp = a.ruteKode.localeCompare(b.ruteKode, 'id', { numeric: true });
      if (rCmp !== 0) return rCmp;
      const tCmp = a.tipeNama.localeCompare(b.tipeNama, 'id', { numeric: true });
      if (tCmp !== 0) return tCmp;
      return a.jenisLabel.localeCompare(b.jenisLabel, 'id', { numeric: true });
    });

    return out;
  }, [activeMedia, ruteFilter, tipeFilter, jenisFilter, query, master, barisOrders, unitMedia, tipeMap]);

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
              placeholder="Cari rute, tipe, atau jenis bus..."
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
            onChange={(e) => handleTipeChange(e.target.value)}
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
          <SearchableSelect
            value={jenisFilter}
            onChange={(e) => handleJenisChange(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm min-h-[42px]"
            aria-label="Filter jenis bus"
          >
            <option value="">Semua Jenis Bus</option>
            {jenisOptions.map((j) => {
              const tNama = tipeMap.get(j.tipe_bus_id)?.nama || '';
              return (
                <option key={j.id} value={j.id}>
                  {tipeFilter ? j.label : `${j.label}${tNama ? ` — ${tNama}` : ''}`}
                </option>
              );
            })}
          </SearchableSelect>
        </div>
      </div>

      {/* Tabel Rute x Tipe x Jenis x Media */}
      <div className="rounded-xl border border-slate-200 bg-white card-accent-teal overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 sticky left-0 bg-slate-50 min-w-[230px]">
                  Rute · Tipe &amp; Jenis Bus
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
                    <div className="text-xs font-medium text-[#005EA8] truncate max-w-[260px]">
                      {row.jenisLabel}
                      {row.renopJumlah > 0 && (
                        <span className="ml-1.5 font-mono text-[11px] font-normal text-slate-500 tabular-nums">
                          ({row.renopJumlah} unit Renop)
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate max-w-[260px]">
                      {row.ruteNama}
                    </div>
                  </td>
                  {row.mediaStats.map((st) => {
                    const selected =
                      inspectCell?.ruteKode === row.ruteKode &&
                      inspectCell?.tipeId === row.tipeId &&
                      inspectCell?.jenisId === row.jenisId &&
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
                                jenisId: row.jenisId,
                                jenisLabel: row.jenisLabel,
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
                    Tidak ada kombinasi rute, tipe bus, jenis bus, dan Renop yang sesuai filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="border-t border-slate-200 bg-slate-50/60 px-4 py-3 text-xs text-slate-600">
          Klik sel mana saja untuk memeriksa kandidat nomor body dari master Armada sesuai tipe dan jenis bus. Ketersediaan = Renop yang mendukung media dikurangi UnitMedia berstatus DIJADWALKAN_PASANG s.d. DIJADWALKAN_LEPAS.
        </div>
      </div>

      {/* Inspektor Nomor Body */}
      {inspectCell && (
        <section className="rounded-xl border border-slate-200 bg-white card-accent-blue p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Kandidat Nomor Body — Rute {inspectCell.ruteKode} · {inspectCell.tipeNama} · {inspectCell.jenisLabel} · {inspectCell.mediaNama}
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
            jenisBusId={inspectCell.jenisId}
            mediaIds={[inspectCell.mediaId]}
            selectedIds={previewSelected}
            onChange={setPreviewSelected}
          />
        </section>
      )}
    </div>
  );
};
