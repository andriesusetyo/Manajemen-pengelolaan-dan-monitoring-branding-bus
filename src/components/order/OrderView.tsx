import React, { useMemo, useState } from 'react';
import { Plus, Search, ArrowLeft, CalendarPlus, Bus, X, Upload, Ban, AlertTriangle } from 'lucide-react';
import type {
  BarisOrder,
  BootstrapData,
  OrderRecord,
  OrderStatus,
  Tugas,
  UnitMedia,
} from '../../types';
import { apiCall } from '../../lib/api';
import {
  diffDaysISO,
  isOrderOpenStatus,
  ORDER_STATUS_LABEL,
  resolveOrderStatus,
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
  onOrderCancelled: (res: { order: OrderRecord; unitMedia: UnitMedia[]; tugas: Tugas[] }) => void;
  onUnitMediaAdded: (items: UnitMedia[]) => void;
  onTugasCreated: (tugas: Tugas) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const INSTALLED_UNIT_STATUSES = new Set<UnitMedia['status']>([
  'AKTIF',
  'MENUNGGU_KEPUTUSAN',
  'MENUNGGU_PELEPASAN',
  'DIJADWALKAN_LEPAS',
  'DILEPAS',
  'DIGANTI',
]);

const ORDER_STATUS_META: Record<OrderStatus, { label: string; textClass: string; accentClass: string }> = {
  PERSIAPAN: { label: ORDER_STATUS_LABEL.PERSIAPAN, textClass: 'text-slate-600', accentClass: 'card-accent-slate' },
  PROSES_PASANG: { label: ORDER_STATUS_LABEL.PROSES_PASANG, textClass: 'text-[#005EA8]', accentClass: 'card-accent-blue' },
  SIAP_TAYANG: { label: ORDER_STATUS_LABEL.SIAP_TAYANG, textClass: 'text-amber-700', accentClass: 'card-accent-amber' },
  AKTIF_TAYANG: { label: ORDER_STATUS_LABEL.AKTIF_TAYANG, textClass: 'text-teal-700', accentClass: 'card-accent-teal' },
  SELESAI: { label: ORDER_STATUS_LABEL.SELESAI, textClass: 'text-emerald-700', accentClass: 'card-accent-emerald' },
  DIBATALKAN: { label: ORDER_STATUS_LABEL.DIBATALKAN, textClass: 'text-red-700', accentClass: 'card-accent-rose' },
};

const ORDER_FILTER_OPTIONS: Array<'SEMUA' | OrderStatus> = [
  'SEMUA',
  'PERSIAPAN',
  'PROSES_PASANG',
  'SIAP_TAYANG',
  'AKTIF_TAYANG',
  'SELESAI',
  'DIBATALKAN',
];

export const OrderView: React.FC<OrderViewProps> = ({
  data,
  onOrderCreated,
  onOrdersImported,
  onOrderCancelled,
  onUnitMediaAdded,
  onTugasCreated,
  onNotify,
}) => {
  const { master, orders, barisOrders, unitMedia, tugas, petugasList } = data;
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'SEMUA' | OrderStatus>('SEMUA');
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
  const [schedDepo, setSchedDepo] = useState('');
  const [schedPetugas, setSchedPetugas] = useState('');
  const [savingSched, setSavingSched] = useState(false);

  // Modal batalkan order
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelAlasanId, setCancelAlasanId] = useState('');
  const [cancelCatatan, setCancelCatatan] = useState('');
  const [savingCancel, setSavingCancel] = useState(false);

  const alasanOptions = useMemo(() => {
    const prio: Record<string, number> = { STOP: 0, JADWAL: 1, LAINNYA: 2 };
    return master.AlasanPerubahan.filter((a) => a.aktif).sort((a, b) => {
      const pa = prio[a.kategori] ?? 3;
      const pb = prio[b.kategori] ?? 3;
      if (pa !== pb) return pa - pb;
      return String(a.nama ?? '').localeCompare(String(b.nama ?? ''));
    });
  }, [master.AlasanPerubahan]);

  const agencyMap = useMemo(() => new Map(master.Agency.map((a) => [a.id, a.nama])), [master.Agency]);
  const salesMap = useMemo(() => new Map((master.Sales || []).map((s) => [s.id, s])), [master.Sales]);
  const ruteMap = useMemo(() => new Map(master.Rute.map((r) => [r.id, r])), [master.Rute]);
  const tipeMap = useMemo(() => new Map(master.TipeBus.map((t) => [t.id, t.nama])), [master.TipeBus]);
  const operatorMap = useMemo(() => new Map(master.Operator.map((o) => [o.id, o.nama])), [master.Operator]);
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
      .filter((o) =>
        statusFilter === 'SEMUA' ? true : resolveOrderStatus(o, barisOrders, unitMedia) === statusFilter
      )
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
  }, [orders, statusFilter, search, agencyMap, salesMap, barisOrders, unitMedia]);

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

  const openCancelModal = () => {
    setCancelAlasanId('');
    setCancelCatatan('');
    setShowCancelModal(true);
  };

  const handleConfirmCancelOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    if (!cancelAlasanId) {
      onNotify('error', 'Alasan pembatalan wajib dipilih.');
      return;
    }
    setSavingCancel(true);
    const res = await apiCall<{ order: OrderRecord; unitMedia: UnitMedia[]; tugas: Tugas[] }>(
      'cancelOrder',
      {
        order_id: selectedOrder.id,
        alasan_id: cancelAlasanId,
        catatan: cancelCatatan.trim(),
      }
    );
    setSavingCancel(false);
    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal membatalkan order.');
      return;
    }
    onOrderCancelled(res.data);
    setShowCancelModal(false);
    onNotify(
      'success',
      `Order ${res.data.order.no_order} berhasil dibatalkan (${res.data.tugas.length} tugas dibatalkan, ${res.data.unitMedia.length} unit dilepas dari kuota).`
    );
  };

  // Tampilan Detail Order
  if (selectedOrder) {
    const lines = barisOrders.filter((b) => b.aktif && b.order_id === selectedOrder.id);
    const lineIdSet = new Set(lines.map((l) => l.id));
    const orderUnits = unitMedia.filter((u) => u.aktif && lineIdSet.has(u.baris_order_id));
    const orderTugas = tugas.filter((t) => t.aktif && lineIdSet.has(t.baris_order_id));
    const installedUnitsCount = orderUnits.filter((u) => INSTALLED_UNIT_STATUSES.has(u.status)).length;
    const approvedPasangCount = orderTugas.filter(
      (t) => t.jenis === 'PEMASANGAN' && t.status === 'DISETUJUI'
    ).length;
    const hasInstalledUnits = installedUnitsCount > 0 || approvedPasangCount > 0;
    const pendingBaUnitsCount = orderUnits.filter((u) => u.status === 'MENUNGGU_PERSETUJUAN').length;
    const cancelableUnitsCount = orderUnits.filter((u) => u.status !== 'DIBATALKAN').length;
    const cancelableTugasCount = orderTugas.filter(
      (t) => !['DISETUJUI', 'DIBATALKAN'].includes(t.status)
    ).length;
    const resolvedStatus = resolveOrderStatus(selectedOrder, barisOrders, unitMedia);
    const isOrderActive = isOrderOpenStatus(resolvedStatus);
    const orderStatusMeta = ORDER_STATUS_META[resolvedStatus];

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
          <span className={`text-xs font-semibold ${orderStatusMeta.textClass}`}>
            Status Order: {orderStatusMeta.label}
          </span>
        </div>

        <section className={`rounded-xl border border-slate-200 bg-white ${orderStatusMeta.accentClass} p-6`}>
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
              {selectedOrder.status === 'DIBATALKAN' && (
                <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  Order ini telah dibatalkan. Kuota Renop dan slot media eksklusif sudah dibebaskan, serta riwayat tetap disimpan untuk audit.
                </p>
              )}
            </div>

            {isOrderActive && (
              <button
                type="button"
                onClick={openCancelModal}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 min-h-[38px] whitespace-nowrap self-start shrink-0"
              >
                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                Batalkan Order
              </button>
            )}
          </div>
        </section>

        {/* Kartu per BarisOrder */}
        <div className="space-y-5">
          {lines.map((ln) => {
            const rt = ruteMap.get(ln.rute_id);
            const units = unitMedia.filter((u) => u.aktif && u.baris_order_id === ln.id);
            // Kelompokkan unit per bus (armada_id)
            const busIds = Array.from(new Set(units.map((u) => u.armada_id)));
            const isOverdue =
              isOrderActive &&
              ln.tanggal_akhir < today &&
              units.some((u) => !['DILEPAS', 'DIGANTI', 'DIBATALKAN'].includes(u.status));
            const overdueDays = isOverdue ? diffDaysISO(today, ln.tanggal_akhir) : 0;

            return (
              <section
                key={ln.id}
                className={`rounded-xl border border-slate-200 bg-white ${isOverdue ? 'card-accent-rose' : orderStatusMeta.accentClass} overflow-hidden`}
              >
                <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-50/50">
                  <div>
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <h3 className="text-base font-bold text-slate-900">{ln.brand}</h3>
                      <span className="text-xs text-slate-500">
                        Rute {rt?.kode_rute || '?'} · {tipeMap.get(ln.tipe_bus_id) || '?'}
                        {ln.operator_id ? ` · ${operatorMap.get(ln.operator_id) || ln.operator_id}` : ''} ·{' '}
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

                  {isOrderActive && (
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
                  )}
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
                                          : um.status === 'DIBATALKAN'
                                            ? 'bg-red-300'
                                            : 'bg-slate-400'
                                    }`}
                                    style={{
                                      width:
                                        um.status === 'AKTIF'
                                          ? '15%'
                                          : um.status === 'DILEPAS'
                                            ? '100%'
                                            : um.status === 'DIBATALKAN'
                                              ? '0%'
                                              : '5%',
                                    }}
                                  />
                                </div>
                                <span
                                  className={`whitespace-nowrap ${
                                    um.status === 'DIBATALKAN' ? 'text-red-700 font-medium' : 'text-slate-500'
                                  }`}
                                >
                                  {UNIT_STATUS_LABEL[um.status]}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {isOrderActive && !activeTask && (needsPasang || needsLepas) && (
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
                                setSchedDepo('');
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
                      {isOrderActive
                        ? 'Belum ada nomor body yang diusulkan untuk baris ini. Klik "Pilih Nomor Body" di atas.'
                        : 'Tidak ada nomor body yang diusulkan untuk baris ini.'}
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
                    {tipeMap.get(assigningBaris.tipe_bus_id) || '?'}
                    {assigningBaris.operator_id
                      ? ` · ${operatorMap.get(assigningBaris.operator_id) || assigningBaris.operator_id}`
                      : ' · Semua Operator (Lama)'}{' '}
                    · Media: {assigningBaris.media_ids.map((m) => mediaMap.get(m) || m).join(', ')}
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
                  operatorId={assigningBaris.operator_id}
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
                    <option value="">Pilih Depo / Pool...</option>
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

        {/* Modal Batalkan Order */}
        {showCancelModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 modal-safe-pad backdrop-blur-xs">
            <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-red-600 shrink-0" aria-hidden="true" />
                  <h3 className="text-base font-bold text-slate-900">
                    Batalkan Order {selectedOrder.no_order}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCancelModal(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                  aria-label="Tutup"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {hasInstalledUnits ? (
                <div className="p-6 space-y-4">
                  <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900 space-y-2">
                    <p className="font-semibold">
                      Order ini tidak dapat dibatalkan secara langsung.
                    </p>
                    <p className="text-xs leading-relaxed text-red-800">
                      Ditemukan {installedUnitsCount > 0 ? `${installedUnitsCount} unit media sudah terpasang/aktif/selesai` : ''}{installedUnitsCount > 0 && approvedPasangCount > 0 ? ' dan ' : ''}{approvedPasangCount > 0 ? `${approvedPasangCount} BA pemasangan sudah disetujui` : ''} pada order ini.
                    </p>
                    <p className="text-xs leading-relaxed text-red-800">
                      Untuk menghentikan branding yang sudah terpasang, silakan gunakan alur resmi:{' '}
                      <strong>Monitoring Tayang → Stop → Jadwalkan Pelepasan → BA Pelepasan</strong>.
                    </p>
                  </div>
                  <div className="flex justify-end pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setShowCancelModal(false)}
                      className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 min-h-[40px]"
                    >
                      Mengerti, Tutup
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleConfirmCancelOrder} className="p-6 space-y-4">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 space-y-1">
                    <p className="font-semibold text-slate-900">
                      Dampak pembatalan order ini:
                    </p>
                    <p>
                      · Status order berubah menjadi <strong className="text-red-700">DIBATALKAN</strong> (riwayat tetap tersimpan di Audit Log).
                    </p>
                    <p>
                      · <strong>{cancelableTugasCount}</strong> tugas aktif akan dibatalkan.
                    </p>
                    <p>
                      · <strong>{cancelableUnitsCount}</strong> unit media akan dilepas dari kuota Renop dan slot eksklusif bus.
                    </p>
                  </div>

                  {pendingBaUnitsCount > 0 && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      Terdapat <strong>{pendingBaUnitsCount}</strong> unit media berstatus{' '}
                      <strong>Menunggu Persetujuan BA</strong>. Pastikan stiker belum terpasang secara fisik di bus sebelum membatalkan order ini.
                    </div>
                  )}

                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">
                      Alasan Pembatalan <span className="text-red-600">*</span>
                    </label>
                    <SearchableSelect
                      required
                      value={cancelAlasanId}
                      onChange={(e) => setCancelAlasanId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    >
                      <option value="">Pilih Alasan Pembatalan...</option>
                      {alasanOptions.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.nama}
                        </option>
                      ))}
                    </SearchableSelect>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">
                      Catatan Tambahan (Opsional)
                    </label>
                    <textarea
                      rows={3}
                      value={cancelCatatan}
                      onChange={(e) => setCancelCatatan(e.target.value)}
                      placeholder="Tuliskan keterangan tambahan atau nomor surat pembatalan dari agency..."
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setShowCancelModal(false)}
                      disabled={savingCancel}
                      className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 min-h-[40px]"
                    >
                      Kembali
                    </button>
                    <button
                      type="submit"
                      disabled={savingCancel || !cancelAlasanId}
                      className="rounded-lg bg-red-600 px-5 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50 min-h-[40px]"
                    >
                      {savingCancel ? 'Membatalkan...' : 'Ya, Batalkan Order'}
                    </button>
                  </div>
                </form>
              )}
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
          <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-1 gap-0.5">
            {ORDER_FILTER_OPTIONS.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium min-h-[34px] whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-white text-[#0B3A6E] shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'SEMUA' ? 'Semua' : ORDER_STATUS_LABEL[st]}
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

      <div className="rounded-xl border border-slate-200 bg-white card-accent-blue overflow-hidden">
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
                      {(() => {
                        const eff = resolveOrderStatus(ord, barisOrders, unitMedia);
                        const meta = ORDER_STATUS_META[eff];
                        return (
                          <span className={`${meta.textClass} font-semibold`}>
                            {meta.label}
                          </span>
                        );
                      })()}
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
