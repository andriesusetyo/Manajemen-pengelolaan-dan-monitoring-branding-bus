import React, { useMemo, useState } from 'react';
import { Plus, Search, ArrowLeft, CalendarPlus, Bus, X, Upload } from 'lucide-react';
import type {
  BarisOrder,
  BootstrapData,
  OrderRecord,
  Tugas,
  UnitMedia,
} from '../../types';
import { apiCall } from '../../lib/api';
import {
  diffDaysISO,
  todayWIB,
  TUGAS_STATUS_LABEL,
  UNIT_STATUS_LABEL,
} from '../../lib/availability';
import { formatTanggalID } from '../../lib/utils';
import { BodyNumberPicker } from './BodyNumberPicker';
import { OrderImportModal, type OrderImportResult } from './OrderImportModal';
import { OrderWizardModal } from './OrderWizardModal';
import { SearchableSelect } from '../SearchableSelect';

interface OrderViewProps {
  data: BootstrapData;
  onOrderCreated: (res: { order: OrderRecord; barisOrders: BarisOrder[]; unitMedia: UnitMedia[] }) => void;
  onOrdersImported: (res: OrderImportResult) => void;
  onUnitMediaAdded: (items: UnitMedia[]) => void;
  onTugasCreated: (tugas: Tugas) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const OrderView: React.FC<OrderViewProps> = ({
  data,
  onOrderCreated,
  onOrdersImported,
  onUnitMediaAdded,
  onTugasCreated,
  onNotify,
}) => {
  const { master, orders, barisOrders, unitMedia, tugas, petugasList } = data;
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'SEMUA' | 'BERJALAN' | 'SELESAI'>('SEMUA');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [showWizard, setShowWizard] = useState(false);
  const [showImport, setShowImport] = useState(false);

  // Modal tambah nomor body untuk BarisOrder
  const [assigningBaris, setAssigningBaris] = useState<BarisOrder | null>(null);
  const [pickedArmadaIds, setPickedArmadaIds] = useState<string[]>([]);
  const [savingAssign, setSavingAssign] = useState(false);

  // Modal buat tugas pemasangan cepat dari bus
  const [schedulingTarget, setSchedulingTarget] = useState<{
    barisOrderId: string;
    armadaId: string;
    nomorBody: string;
    brand: string;
    jenis: 'PEMASANGAN' | 'PELEPASAN';
  } | null>(null);
  const [schedDate, setSchedDate] = useState(todayWIB());
  const [schedDepo, setSchedDepo] = useState(master.DepoPool.find((d) => d.aktif)?.id || '');
  const [schedPetugas, setSchedPetugas] = useState('');
  const [savingSched, setSavingSched] = useState(false);

  const agencyMap = useMemo(() => new Map(master.Agency.map((a) => [a.id, a.nama])), [master.Agency]);
  const salesMap = useMemo(() => new Map((master.Sales || []).map((s) => [s.id, s])), [master.Sales]);
  const ruteMap = useMemo(() => new Map(master.Rute.map((r) => [r.id, r])), [master.Rute]);
  const tipeMap = useMemo(() => new Map(master.TipeBus.map((t) => [t.id, t.nama])), [master.TipeBus]);
  const mediaMap = useMemo(() => new Map(master.Media.map((m) => [m.id, m.nama])), [master.Media]);
  const armadaMap = useMemo(() => new Map(master.Armada.map((a) => [a.id, a])), [master.Armada]);

  const getSalesLabel = (ord: OrderRecord) => {
    const sl = ord.sales_id ? salesMap.get(ord.sales_id) : undefined;
    if (sl) return sl.nama;
    return ord.pic_mitra || '-';
  };

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders
      .filter((o) => o.aktif)
      .filter((o) => (statusFilter === 'SEMUA' ? true : o.status === statusFilter))
      .filter((o) => {
        if (!q) return true;
        const agName = (agencyMap.get(o.agency_id) || '').toLowerCase();
        const sl = o.sales_id ? salesMap.get(o.sales_id) : undefined;
        const salesText = `${sl?.nama || ''} ${sl?.nik || ''} ${o.pic_mitra || ''}`.toLowerCase();
        const brands = barisOrders
          .filter((b) => b.order_id === o.id)
          .map((b) => b.brand.toLowerCase())
          .join(' ');
        return (
          o.no_order.toLowerCase().includes(q) ||
          agName.includes(q) ||
          salesText.includes(q) ||
          brands.includes(q)
        );
      });
  }, [orders, statusFilter, search, agencyMap, salesMap, barisOrders]);

  const selectedOrder = selectedOrderId ? orders.find((o) => o.id === selectedOrderId) : null;
  const today = todayWIB();

  const handleAssignSave = async () => {
    if (!assigningBaris || pickedArmadaIds.length === 0) return;
    setSavingAssign(true);
    const res = await apiCall<UnitMedia[]>('assignUnitMedia', {
      baris_order_id: assigningBaris.id,
      armada_ids: pickedArmadaIds,
    });
    setSavingAssign(false);
    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal menambahkan nomor body.');
      return;
    }
    onUnitMediaAdded(res.data);
    onNotify('success', `${pickedArmadaIds.length} nomor body berhasil diusulkan.`);
    setAssigningBaris(null);
    setPickedArmadaIds([]);
  };

  const handleCreateTugas = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedulingTarget) return;
    setSavingSched(true);
    const res = await apiCall<Tugas>('createTugas', {
      jenis: schedulingTarget.jenis,
      baris_order_id: schedulingTarget.barisOrderId,
      armada_id: schedulingTarget.armadaId,
      petugas_id: schedPetugas,
      tanggal_jadwal: schedDate,
      depo_pool_id: schedDepo,
    });
    setSavingSched(false);
    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal menjadwalkan tugas.');
      return;
    }
    onTugasCreated(res.data);
    onNotify('success', `Tugas ${schedulingTarget.jenis.toLowerCase()} untuk ${schedulingTarget.nomorBody} berhasil dijadwalkan.`);
    setSchedulingTarget(null);
  };

  // Tampilan Detail Order
  if (selectedOrder) {
    const lines = barisOrders.filter((b) => b.aktif && b.order_id === selectedOrder.id);
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedOrderId(null)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 min-h-[40px]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Kembali ke Daftar Order
          </button>
          <span
            className={`text-xs font-semibold ${
              selectedOrder.status === 'BERJALAN' ? 'text-[#005EA8]' : 'text-emerald-700'
            }`}
          >
            Status Order: {selectedOrder.status}
          </span>
        </div>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              <p className="font-mono text-sm font-bold text-[#0B3A6E]">{selectedOrder.no_order}</p>
              <h2 className="text-xl font-bold text-slate-900 mt-1">
                {agencyMap.get(selectedOrder.agency_id) || '-'}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Sales: {getSalesLabel(selectedOrder)}
                {selectedOrder.sales_id && salesMap.get(selectedOrder.sales_id)?.nik
                  ? ` (${salesMap.get(selectedOrder.sales_id)?.nik})`
                  : ''}{' '}
                · Tanggal Order: {formatTanggalID(selectedOrder.tanggal_order)}
              </p>
              {selectedOrder.catatan && (
                <p className="text-sm text-slate-600 mt-3">{selectedOrder.catatan}</p>
              )}
            </div>
          </div>
        </section>

        {/* Kartu per BarisOrder */}
        <div className="space-y-5">
          {lines.map((ln) => {
            const rt = ruteMap.get(ln.rute_id);
            const units = unitMedia.filter((u) => u.aktif && u.baris_order_id === ln.id);
            // Kelompokkan unit per bus (armada_id)
            const busIds = Array.from(new Set(units.map((u) => u.armada_id)));
            const isOverdue = ln.tanggal_akhir < today && units.some((u) => !['DILEPAS', 'DIGANTI'].includes(u.status));
            const overdueDays = isOverdue ? diffDaysISO(today, ln.tanggal_akhir) : 0;

            return (
              <section key={ln.id} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-50/50">
                  <div>
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <h3 className="text-base font-bold text-slate-900">{ln.brand}</h3>
                      <span className="text-xs text-slate-500">
                        Rute {rt?.kode_rute || '?'} · {tipeMap.get(ln.tipe_bus_id) || '?'} ·{' '}
                        {ln.media_ids.map((m) => mediaMap.get(m) || m).join(', ')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1 tabular-nums">
                      {formatTanggalID(ln.tanggal_awal)} s.d. {formatTanggalID(ln.tanggal_akhir)} ·{' '}
                      {ln.pola_hari === 'HARI_KERJA' ? 'Hari Kerja' : 'Setiap Hari'} ·{' '}
                      {ln.target_tayang ? `Target ${ln.target_tayang} tayang` : 'Order Periode'} ·{' '}
                      <strong className="text-slate-900">
                        {busIds.length}/{ln.jumlah_unit} bus dipilih
                      </strong>
                      {isOverdue && (
                        <span className="ml-2 font-semibold text-red-700">
                          Lewat tanggal akhir {overdueDays} hari
                        </span>
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setAssigningBaris(ln);
                      setPickedArmadaIds([]);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#005EA8]/40 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B3A6E] hover:bg-[#005EA8]/5 min-h-[38px] whitespace-nowrap self-start"
                  >
                    <Bus className="h-3.5 w-3.5" aria-hidden="true" />
                    Pilih Nomor Body
                  </button>
                </div>

                <div className="divide-y divide-slate-100">
                  {busIds.map((armadaId) => {
                    const bus = armadaMap.get(armadaId);
                    const busUnits = units.filter((u) => u.armada_id === armadaId);
                    const activeTask = tugas.find(
                      (t) =>
                        t.aktif &&
                        t.baris_order_id === ln.id &&
                        t.armada_id === armadaId &&
                        t.status !== 'DIBATALKAN' &&
                        t.status !== 'DISETUJUI'
                    );
                    const needsPasang = busUnits.some((u) => u.status === 'DIJADWALKAN_PASANG');
                    const needsLepas = busUnits.some((u) => u.status === 'DIJADWALKAN_LEPAS');

                    return (
                      <div
                        key={armadaId}
                        className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1.5 min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className="font-mono text-sm font-bold text-slate-900">
                              {bus?.nomor_body || armadaId}
                            </span>
                            <span className="text-xs text-slate-500">
                              No. Body: {busUnits[0]?.status_nobody || 'DIUSULKAN'}
                            </span>
                            {activeTask && (
                              <span className="text-xs text-[#005EA8] font-medium">
                                · Tugas {activeTask.jenis}: {TUGAS_STATUS_LABEL[activeTask.status]} (
                                {formatTanggalID(activeTask.tanggal_jadwal)})
                              </span>
                            )}
                          </div>
                          <div className="space-y-1">
                            {busUnits.map((um) => (
                              <div key={um.id} className="flex items-center gap-3 text-xs">
                                <span className="text-slate-700 w-36 shrink-0 truncate">
                                  {mediaMap.get(um.media_id) || um.media_id}
                                </span>
                                <div className="flex-1 max-w-xs h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      um.status === 'AKTIF'
                                        ? 'bg-emerald-600'
                                        : um.status === 'DIJADWALKAN_PASANG'
                                          ? 'bg-[#005EA8]'
                                          : 'bg-slate-400'
                                    }`}
                                    style={{ width: um.status === 'AKTIF' ? '15%' : um.status === 'DILEPAS' ? '100%' : '5%' }}
                                  />
                                </div>
                                <span className="text-slate-500 whitespace-nowrap">
                                  {UNIT_STATUS_LABEL[um.status]}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {!activeTask && (needsPasang || needsLepas) && (
                            <button
                              type="button"
                              onClick={() => {
                                setSchedulingTarget({
                                  barisOrderId: ln.id,
                                  armadaId,
                                  nomorBody: bus?.nomor_body || armadaId,
                                  brand: ln.brand,
                                  jenis: needsLepas ? 'PELEPASAN' : 'PEMASANGAN',
                                });
                                setSchedDate(todayWIB());
                                setSchedDepo(master.DepoPool.find((d) => d.aktif)?.id || '');
                                setSchedPetugas('');
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#005EA8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B3A6E] min-h-[36px] whitespace-nowrap"
                            >
                              <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                              Jadwalkan {needsLepas ? 'Lepas' : 'Pasang'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {busIds.length === 0 && (
                    <div className="p-6 text-center text-xs text-slate-500">
                      Belum ada nomor body yang diusulkan untuk baris ini. Klik &ldquo;Pilih Nomor Body&rdquo; di atas.
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>

        {/* Modal Pilih Nomor Body */}
        {assigningBaris && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 modal-safe-pad backdrop-blur-xs">
            <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Pilih Nomor Body — {assigningBaris.brand}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Media: {assigningBaris.media_ids.map((m) => mediaMap.get(m) || m).join(', ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAssigningBaris(null)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                  aria-label="Tutup"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="p-6">
                <BodyNumberPicker
                  master={master}
                  orders={orders}
                  barisOrders={barisOrders}
                  unitMedia={unitMedia}
                  tipeBusId={assigningBaris.tipe_bus_id}
                  mediaIds={assigningBaris.media_ids}
                  selectedIds={pickedArmadaIds}
                  onChange={setPickedArmadaIds}
                  excludeBarisOrderId={assigningBaris.id}
                />
              </div>
              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAssigningBaris(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 min-h-[40px]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={pickedArmadaIds.length === 0 || savingAssign}
                  onClick={() => void handleAssignSave()}
                  className="rounded-lg bg-[#005EA8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0B3A6E] disabled:opacity-50 min-h-[40px]"
                >
                  {savingAssign ? 'Menyimpan...' : `Usulkan ${pickedArmadaIds.length} Bus`}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Jadwalkan Tugas */}
        {schedulingTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 modal-safe-pad backdrop-blur-xs">
            <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">
                  Jadwalkan {schedulingTarget.jenis === 'PELEPASAN' ? 'Pelepasan' : 'Pemasangan'}
                </h3>
                <button
                  type="button"
                  onClick={() => setSchedulingTarget(null)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                  aria-label="Tutup"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <form onSubmit={handleCreateTugas} className="p-6 space-y-4">
                <p className="text-xs text-slate-600">
                  Bus: <strong className="font-mono text-slate-900">{schedulingTarget.nomorBody}</strong> ·{' '}
                  Brand: <strong className="text-slate-900">{schedulingTarget.brand}</strong>
                </p>
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">Tanggal Jadwal</label>
                  <input
                    required
                    type="date"
                    value={schedDate}
                    onChange={(e) => setSchedDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">Depo / Pool</label>
                  <SearchableSelect
                    required
                    value={schedDepo}
                    onChange={(e) => setSchedDepo(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                  >
                    {master.DepoPool.filter((d) => d.aktif).map((d) => (
                      <option key={d.id} value={d.id}>{d.nama}</option>
                    ))}
                  </SearchableSelect>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">Penugasan Petugas</label>
                  <SearchableSelect
                    value={schedPetugas}
                    onChange={(e) => setSchedPetugas(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                  >
                    <option value="">Semua Petugas (Fleksibel)</option>
                    {petugasList.map((p) => (
                      <option key={p.id} value={p.id}>
                        Khusus: {p.nama} ({p.username})
                      </option>
                    ))}
                  </SearchableSelect>
                  <p className="mt-1 text-xs text-slate-500">
                    Biarkan &ldquo;Semua Petugas&rdquo; agar tugas dapat diambil oleh petugas mana saja di lapangan.
                  </p>
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setSchedulingTarget(null)}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 min-h-[40px]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={savingSched}
                    className="rounded-lg bg-[#005EA8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0B3A6E] disabled:opacity-50 min-h-[40px]"
                  >
                    {savingSched ? 'Menyimpan...' : 'Simpan Tugas'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Tampilan Daftar Order
  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari no. order, agency, sales, atau brand..."
              className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm min-h-[42px]"
            />
          </div>
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            {(['SEMUA', 'BERJALAN', 'SELESAI'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium min-h-[34px] ${
                  statusFilter === st
                    ? 'bg-white text-[#0B3A6E] shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'SEMUA' ? 'Semua' : st === 'BERJALAN' ? 'Berjalan' : 'Selesai'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowImport(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 min-h-[42px] whitespace-nowrap shrink-0"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            Impor Order
          </button>
          <button
            type="button"
            onClick={() => setShowWizard(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#005EA8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B3A6E] min-h-[42px] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Order Baru
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">No. Order</th>
                <th className="py-3 px-4">Agency & Brand</th>
                <th className="py-3 px-4">Tanggal Order</th>
                <th className="py-3 px-4 text-right">Baris / Unit</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.map((ord) => {
                const lines = barisOrders.filter((b) => b.aktif && b.order_id === ord.id);
                const totalUnits = lines.reduce((s, b) => s + Number(b.jumlah_unit || 0), 0);
                const brandText = lines.map((l) => l.brand).join(', ') || '-';
                return (
                  <tr
                    key={ord.id}
                    onClick={() => setSelectedOrderId(ord.id)}
                    className="hover:bg-slate-50/80 cursor-pointer"
                  >
                    <td className="py-3.5 px-4 font-mono font-semibold text-[#0B3A6E] whitespace-nowrap">
                      {ord.no_order}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">
                        {agencyMap.get(ord.agency_id) || '-'}
                      </div>
                      <div className="text-xs text-slate-500 truncate max-w-xs">
                        {brandText} · Sales: {getSalesLabel(ord)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                      {formatTanggalID(ord.tanggal_order)}
                    </td>
                    <td className="py-3.5 px-4 text-right text-xs text-slate-700 whitespace-nowrap tabular-nums">
                      {lines.length} baris · {totalUnits} unit
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      <span className={ord.status === 'BERJALAN' ? 'text-[#005EA8] font-semibold' : 'text-emerald-700 font-semibold'}>
                        {ord.status === 'BERJALAN' ? 'Berjalan' : 'Selesai'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedOrderId(ord.id);
                        }}
                        className="text-xs font-semibold text-[#005EA8] hover:underline"
                      >
                        Detail
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filteredOrders.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 px-4 text-center text-sm text-slate-500">
                    Belum ada order yang sesuai dengan filter pencarian.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showWizard && (
        <OrderWizardModal
          master={master}
          orders={orders}
          barisOrders={barisOrders}
          unitMedia={unitMedia}
          onClose={() => setShowWizard(false)}
          onCreated={(res) => {
            onOrderCreated(res);
            setSelectedOrderId(res.order.id);
          }}
          onNotify={onNotify}
        />
      )}

      {showImport && (
        <OrderImportModal
          master={master}
          orders={orders}
          onClose={() => setShowImport(false)}
          onImported={onOrdersImported}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
