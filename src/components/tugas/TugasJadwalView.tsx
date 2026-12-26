import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  List,
  Plus,
  Search,
  RefreshCw,
  ArrowLeftRight,
  AlertCircle,
  History,
  X,
  ChevronLeft,
  ChevronRight,
  Camera,
  FileText,
} from 'lucide-react';
import type {
  BeritaAcaraRecord,
  BootstrapData,
  FotoRecord,
  KunjunganGagal,
  OrderRecord,
  RiwayatJadwal,
  Tugas,
  TugasJenis,
  UnitMedia,
} from '../../types';
import { apiCall } from '../../lib/api';
import { getArmadaCandidates, todayWIB, TUGAS_STATUS_LABEL } from '../../lib/availability';
import { formatTanggalID } from '../../lib/utils';
import { EksekusiTugasModal } from '../lapangan/EksekusiTugasModal';
import { SearchableSelect } from '../SearchableSelect';

interface TugasJadwalViewProps {
  data: BootstrapData;
  onTugasCreated: (tugas: Tugas) => void;
  onTugasUpdated: (tugas: Tugas, extra?: { riwayat?: RiwayatJadwal; gagal?: KunjunganGagal; unitMedia?: UnitMedia[] }) => void;
  onFotoAdded: (foto: FotoRecord) => void;
  onBASubmitted: (res: { beritaAcara: BeritaAcaraRecord; tugas: Tugas; unitMedia?: UnitMedia[]; order?: OrderRecord | null }) => void;
  onQueueChanged: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const TugasJadwalView: React.FC<TugasJadwalViewProps> = ({
  data,
  onTugasCreated,
  onTugasUpdated,
  onFotoAdded,
  onBASubmitted,
  onQueueChanged,
  onNotify,
}) => {
  const { user, master, orders, barisOrders, unitMedia, tugas, riwayatJadwal, kunjunganGagal, petugasList } = data;
  const isPetugas = user.peran === 'PETUGAS';
  const today = todayWIB();

  const [mode, setMode] = useState<'DAFTAR' | 'KALENDER'>('DAFTAR');
  const [search, setSearch] = useState('');
  const [jenisFilter, setJenisFilter] = useState<'SEMUA' | TugasJenis>('SEMUA');
  const [statusFilter, setStatusFilter] = useState('');
  const [petugasFilter, setPetugasFilter] = useState('');

  // State kalender
  const [calMonth, setCalMonth] = useState(() => {
    const [y, m] = today.split('-').map(Number);
    return { year: y, month: m - 1 }; // 0-indexed month
  });

  // Modal state
  const [showCreate, setShowCreate] = useState(false);
  const [newJenis, setNewJenis] = useState<TugasJenis>('PEMASANGAN');
  const [newTargetKey, setNewTargetKey] = useState(''); // `${baris_order_id}|${armada_id}`
  const [newDate, setNewDate] = useState(today);
  const [newDepo, setNewDepo] = useState('');
  const [newPetugas, setNewPetugas] = useState('');

  const [rescheduleTarget, setRescheduleTarget] = useState<Tugas | null>(null);
  const [reschDate, setReschDate] = useState('');
  const [reschDepo, setReschDepo] = useState('');
  const [reschPetugas, setReschPetugas] = useState('');
  const [reschAlasan, setReschAlasan] = useState('');
  const [reschNote, setReschNote] = useState('');

  const [swapTarget, setSwapTarget] = useState<Tugas | null>(null);
  const [swapArmadaId, setSwapArmadaId] = useState('');
  const [swapAlasan, setSwapAlasan] = useState('');
  const [swapNote, setSwapNote] = useState('');

  const [failTarget, setFailTarget] = useState<Tugas | null>(null);
  const [failDate, setFailDate] = useState(today);
  const [failAlasan, setFailAlasan] = useState('');
  const [failNote, setFailNote] = useState('');

  const [historyTarget, setHistoryTarget] = useState<Tugas | null>(null);
  const [executeTarget, setExecuteTarget] = useState<Tugas | null>(null);
  const [saving, setSaving] = useState(false);

  const armadaMap = useMemo(() => new Map(master.Armada.map((a) => [a.id, a])), [master.Armada]);
  const boMap = useMemo(() => new Map(barisOrders.map((b) => [b.id, b])), [barisOrders]);
  const orderMap = useMemo(() => new Map(orders.map((o) => [o.id, o])), [orders]);
  const depoMap = useMemo(() => new Map(master.DepoPool.map((d) => [d.id, d.nama])), [master.DepoPool]);
  const petugasMap = useMemo(() => new Map(petugasList.map((p) => [p.id, p.nama])), [petugasList]);
  const alasanMap = useMemo(() => new Map(master.AlasanPerubahan.map((a) => [a.id, a.nama])), [master.AlasanPerubahan]);
  const mediaMap = useMemo(() => new Map(master.Media.map((m) => [m.id, m.nama])), [master.Media]);

  const alasanJadwal = useMemo(
    () => master.AlasanPerubahan.filter((a) => a.aktif && (a.kategori === 'JADWAL' || a.kategori === 'LAINNYA')),
    [master.AlasanPerubahan]
  );
  const alasanGantiBus = useMemo(
    () => master.AlasanPerubahan.filter((a) => a.aktif && (a.kategori === 'GANTI_BUS' || a.kategori === 'LAINNYA')),
    [master.AlasanPerubahan]
  );

  // Kandidat bus+baris yang bisa dijadwalkan
  const schedulableOptions = useMemo(() => {
    const targetStatus = newJenis === 'PELEPASAN' ? 'DIJADWALKAN_LEPAS' : 'DIJADWALKAN_PASANG';
    const seen = new Set<string>();
    const opts: Array<{ key: string; barisOrderId: string; armadaId: string; label: string }> = [];
    for (const um of unitMedia) {
      if (!um.aktif || um.status !== targetStatus) continue;
      const k = `${um.baris_order_id}|${um.armada_id}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const bo = boMap.get(um.baris_order_id);
      const ord = bo ? orderMap.get(bo.order_id) : undefined;
      const bus = armadaMap.get(um.armada_id);
      opts.push({
        key: k,
        barisOrderId: um.baris_order_id,
        armadaId: um.armada_id,
        label: `${bus?.nomor_body || um.armada_id} · ${bo?.brand || '-'} (${ord?.no_order || '-'})`,
      });
    }
    return opts;
  }, [unitMedia, newJenis, boMap, orderMap, armadaMap]);

  const filteredTugas = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tugas
      .filter((t) => t.aktif)
      .filter((t) => (jenisFilter === 'SEMUA' ? true : t.jenis === jenisFilter))
      .filter((t) => (statusFilter ? t.status === statusFilter : true))
      .filter((t) => {
        if (!petugasFilter) return true;
        if (petugasFilter === '__OPEN__') return !t.petugas_id;
        return t.petugas_id === petugasFilter;
      })
      .filter((t) => {
        if (!q) return true;
        const bus = armadaMap.get(t.armada_id)?.nomor_body || '';
        const bo = boMap.get(t.baris_order_id);
        const ord = bo ? orderMap.get(bo.order_id)?.no_order || '' : '';
        const depo = depoMap.get(t.depo_pool_id) || '';
        return (
          bus.toLowerCase().includes(q) ||
          (bo?.brand || '').toLowerCase().includes(q) ||
          ord.toLowerCase().includes(q) ||
          depo.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.tanggal_jadwal.localeCompare(b.tanggal_jadwal));
  }, [tugas, jenisFilter, statusFilter, petugasFilter, search, armadaMap, boMap, orderMap, depoMap]);

  // Kalender grid bulan aktif
  const calendarCells = useMemo(() => {
    const firstDay = new Date(Date.UTC(calMonth.year, calMonth.month, 1));
    const startWeekday = (firstDay.getUTCDay() + 6) % 7; // Senin = 0
    const daysInMonth = new Date(Date.UTC(calMonth.year, calMonth.month + 1, 0)).getUTCDate();
    const cells: Array<{ dateStr: string | null; day: number | null }> = [];
    for (let i = 0; i < startWeekday; i++) cells.push({ dateStr: null, day: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const mStr = String(calMonth.month + 1).padStart(2, '0');
      const dStr = String(d).padStart(2, '0');
      cells.push({ dateStr: `${calMonth.year}-${mStr}-${dStr}`, day: d });
    }
    return cells;
  }, [calMonth]);

  const monthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
        new Date(Date.UTC(calMonth.year, calMonth.month, 1))
      ),
    [calMonth]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTargetKey) {
      onNotify('error', 'Pilih unit bus terlebih dahulu.');
      return;
    }
    const [baris_order_id, armada_id] = newTargetKey.split('|');
    setSaving(true);
    const res = await apiCall<Tugas>('createTugas', {
      jenis: newJenis,
      baris_order_id,
      armada_id,
      petugas_id: newPetugas,
      tanggal_jadwal: newDate,
      depo_pool_id: newDepo,
    });
    setSaving(false);
    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal menjadwalkan tugas.');
      return;
    }
    onTugasCreated(res.data);
    onNotify('success', 'Tugas baru berhasil dijadwalkan.');
    setShowCreate(false);
  };

  const handleReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    if (!reschAlasan) {
      onNotify('error', 'Wajib memilih alasan penjadwalan ulang.');
      return;
    }
    setSaving(true);
    const res = await apiCall<{ tugas: Tugas; riwayat: RiwayatJadwal }>('rescheduleTugas', {
      tugas_id: rescheduleTarget.id,
      tanggal_baru: reschDate,
      depo_pool_id: reschDepo,
      petugas_id: reschPetugas,
      alasan_id: reschAlasan,
      catatan: reschNote,
    });
    setSaving(false);
    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal menjadwalkan ulang.');
      return;
    }
    onTugasUpdated(res.data.tugas, { riwayat: res.data.riwayat });
    onNotify('success', 'Jadwal tugas berhasil diperbarui & dicatat ke Riwayat Jadwal.');
    setRescheduleTarget(null);
  };

  const handleSwapBus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!swapTarget) return;
    if (!swapAlasan) {
      onNotify('error', 'Wajib memilih alasan penggantian bus (GANTI_BUS).');
      return;
    }
    setSaving(true);
    const res = await apiCall<{ tugas: Tugas; unitMedia: UnitMedia[] }>('replacePreActiveBus', {
      tugas_id: swapTarget.id,
      armada_id_baru: swapArmadaId,
      alasan_id: swapAlasan,
      catatan: swapNote,
    });
    setSaving(false);
    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal mengganti nomor body.');
      return;
    }
    onTugasUpdated(res.data.tugas, { unitMedia: res.data.unitMedia });
    onNotify('success', 'Nomor body pra-aktif berhasil diganti tanpa membuat UnitMedia baru.');
    setSwapTarget(null);
  };

  const handleRecordFail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!failTarget) return;
    if (!failAlasan) {
      onNotify('error', 'Wajib memilih alasan kunjungan gagal.');
      return;
    }
    setSaving(true);
    const res = await apiCall<{ tugas: Tugas; kunjunganGagal: KunjunganGagal }>('recordKunjunganGagal', {
      tugas_id: failTarget.id,
      tanggal: failDate,
      alasan_id: failAlasan,
      catatan: failNote,
    });
    setSaving(false);
    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal mencatat kunjungan gagal.');
      return;
    }
    onTugasUpdated(res.data.tugas, { gagal: res.data.kunjunganGagal });
    onNotify('success', 'Kunjungan gagal dicatat. Tugas kembali ke koordinator untuk dijadwalkan ulang.');
    setFailTarget(null);
  };

  const isPraAktif = (t: Tugas) =>
    t.jenis === 'PEMASANGAN' &&
    unitMedia.some(
      (u) =>
        u.aktif &&
        u.baris_order_id === t.baris_order_id &&
        u.armada_id === t.armada_id &&
        u.status === 'DIJADWALKAN_PASANG'
    );

  const swapCandidates = useMemo(() => {
    if (!swapTarget) return [];
    const bo = boMap.get(swapTarget.baris_order_id);
    if (!bo) return [];
    return getArmadaCandidates(
      master,
      orders,
      barisOrders,
      unitMedia,
      bo.tipe_bus_id,
      bo.media_ids,
      bo.id,
      bo.operator_id
    ).filter((c) => c.armada.id !== swapTarget.armada_id);
  }, [swapTarget, boMap, master, orders, barisOrders, unitMedia]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setMode('DAFTAR')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium min-h-[34px] ${
                mode === 'DAFTAR' ? 'bg-white text-[#0B3A6E] shadow-xs font-semibold' : 'text-slate-600'
              }`}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              Daftar
            </button>
            <button
              type="button"
              onClick={() => setMode('KALENDER')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium min-h-[34px] ${
                mode === 'KALENDER' ? 'bg-white text-[#0B3A6E] shadow-xs font-semibold' : 'text-slate-600'
              }`}
            >
              <CalendarIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Kalender
            </button>
          </div>

          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari bus, brand, depo..."
              className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm min-h-[40px]"
            />
          </div>

          <SearchableSelect
            value={jenisFilter}
            onChange={(e) => setJenisFilter(e.target.value as 'SEMUA' | TugasJenis)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs min-h-[40px]"
            aria-label="Filter jenis tugas"
          >
            <option value="SEMUA">Semua Jenis</option>
            <option value="PEMASANGAN">Pemasangan</option>
            <option value="PELEPASAN">Pelepasan</option>
          </SearchableSelect>

          <SearchableSelect
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs min-h-[40px]"
            aria-label="Filter status tugas"
          >
            <option value="">Semua Status</option>
            {Object.entries(TUGAS_STATUS_LABEL).map(([k, lbl]) => (
              <option key={k} value={k}>{lbl}</option>
            ))}
          </SearchableSelect>

          {!isPetugas && (
            <SearchableSelect
              value={petugasFilter}
              onChange={(e) => setPetugasFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs min-h-[40px]"
              aria-label="Filter petugas"
            >
              <option value="">Semua Penugasan</option>
              <option value="__OPEN__">Terbuka (Semua Petugas)</option>
              {petugasList.map((p) => (
                <option key={p.id} value={p.id}>Khusus: {p.nama}</option>
              ))}
            </SearchableSelect>
          )}
        </div>

        {!isPetugas && (
          <button
            type="button"
            onClick={() => {
              setShowCreate(true);
              setNewTargetKey('');
              setNewDate(today);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#005EA8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B3A6E] min-h-[42px] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Jadwalkan Tugas
          </button>
        )}
      </div>

      {/* Mode DAFTAR */}
      {mode === 'DAFTAR' && (
        <div className="rounded-xl border border-slate-200 bg-white card-accent-blue divide-y divide-slate-100">
          {filteredTugas.map((t) => {
            const bus = armadaMap.get(t.armada_id);
            const bo = boMap.get(t.baris_order_id);
            const ord = bo ? orderMap.get(bo.order_id) : undefined;
            const overdue =
              t.tanggal_jadwal < today &&
              ['DIJADWALKAN', 'BERLANGSUNG', 'PERLU_REVISI'].includes(t.status);
            const mediaNames = unitMedia
              .filter(
                (u) =>
                  u.aktif &&
                  u.baris_order_id === t.baris_order_id &&
                  u.armada_id === t.armada_id &&
                  (t.jenis === 'PELEPASAN' ? u.status === 'DIJADWALKAN_LEPAS' : true)
              )
              .map((u) => mediaMap.get(u.media_id) || u.media_id);
            const rCount = riwayatJadwal.filter((r) => r.tugas_id === t.id).length;
            const gCount = kunjunganGagal.filter((g) => g.tugas_id === t.id).length;

            return (
              <div key={t.id} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="font-mono text-sm font-bold text-slate-900">
                      {bus?.nomor_body || t.armada_id}
                    </span>
                    <span className="text-xs font-semibold text-[#0B3A6E]">{t.jenis}</span>
                    <span className="text-xs text-slate-400">·</span>
                    <span className={`text-xs font-semibold ${overdue ? 'text-red-700' : 'text-slate-700'}`}>
                      {TUGAS_STATUS_LABEL[t.status]}
                      {overdue ? ' (Terlambat)' : ''}
                    </span>
                  </div>
                  <p className="text-sm text-slate-800">
                    {bo?.brand || '-'} <span className="text-xs text-slate-500">· {ord?.no_order || '-'}</span>
                  </p>
                  <p className="text-xs text-slate-600 tabular-nums">
                    Jadwal: <strong className="text-slate-900">{formatTanggalID(t.tanggal_jadwal)}</strong> ·{' '}
                    Depo/Pool: {depoMap.get(t.depo_pool_id) || '-'} ·{' '}
                    Petugas: {t.petugas_id ? petugasMap.get(t.petugas_id) || '-' : 'Semua Petugas (Fleksibel)'}
                  </p>
                  {mediaNames.length > 0 && (
                    <p className="text-xs text-slate-500">Media: {Array.from(new Set(mediaNames)).join(', ')}</p>
                  )}
                  {(rCount > 0 || gCount > 0) && (
                    <p className="text-xs text-amber-800 font-medium">
                      {rCount > 0 ? `${rCount}× dijadwalkan ulang` : ''}
                      {rCount > 0 && gCount > 0 ? ' · ' : ''}
                      {gCount > 0 ? `${gCount}× kunjungan gagal` : ''}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!['DISETUJUI', 'DIBATALKAN'].includes(t.status) && (
                    <button
                      type="button"
                      onClick={() => setExecuteTarget(t)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#005EA8] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0B3A6E] min-h-[38px]"
                    >
                      {isPetugas ? (
                        <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {t.status === 'PERLU_REVISI'
                        ? 'Revisi BA'
                        : t.status === 'BA_DIKIRIM'
                          ? 'Lihat Draft BA'
                          : 'Kerjakan / Buat BA'}
                    </button>
                  )}

                  {!isPetugas && !['DISETUJUI', 'DIBATALKAN'].includes(t.status) && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setRescheduleTarget(t);
                          setReschDate(t.tanggal_jadwal);
                          setReschDepo(t.depo_pool_id);
                          setReschPetugas(t.petugas_id);
                          setReschAlasan('');
                          setReschNote('');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[38px]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Jadwal Ulang
                      </button>

                      {isPraAktif(t) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSwapTarget(t);
                            setSwapArmadaId('');
                            setSwapAlasan('');
                            setSwapNote('');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[38px]"
                        >
                          <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                          Ganti Bus
                        </button>
                      )}
                    </>
                  )}

                  {!['DISETUJUI', 'DIBATALKAN'].includes(t.status) && (
                    <button
                      type="button"
                      onClick={() => {
                        setFailTarget(t);
                        setFailDate(today);
                        setFailAlasan('');
                        setFailNote('');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 min-h-[38px]"
                    >
                      <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Kunjungan Gagal
                    </button>
                  )}

                  {(rCount > 0 || gCount > 0) && (
                    <button
                      type="button"
                      onClick={() => setHistoryTarget(t)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 min-h-[38px]"
                    >
                      <History className="h-3.5 w-3.5" aria-hidden="true" />
                      Riwayat
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {filteredTugas.length === 0 && (
            <div className="p-10 text-center text-sm text-slate-500">
              {isPetugas
                ? 'Belum ada tugas lapangan yang ditugaskan kepada Anda.'
                : 'Tidak ada tugas yang sesuai filter.'}
            </div>
          )}
        </div>
      )}

      {/* Mode KALENDER */}
      {mode === 'KALENDER' && (
        <div className="rounded-xl border border-slate-200 bg-white card-accent-blue overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <button
              type="button"
              onClick={() =>
                setCalMonth((p) => (p.month === 0 ? { year: p.year - 1, month: 11 } : { year: p.year, month: p.month - 1 }))
              }
              className="rounded-lg p-2 hover:bg-slate-100 min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Bulan sebelumnya"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h2 className="text-sm font-bold text-slate-900 capitalize">{monthLabel}</h2>
            <button
              type="button"
              onClick={() =>
                setCalMonth((p) => (p.month === 11 ? { year: p.year + 1, month: 0 } : { year: p.year, month: p.month + 1 }))
              }
              className="rounded-lg p-2 hover:bg-slate-100 min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Bulan berikutnya"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-[11px] font-semibold text-slate-500">
            {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d) => (
              <div key={d} className="py-2">{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
            {calendarCells.map((cell, idx) => {
              const items = cell.dateStr
                ? filteredTugas.filter((t) => t.tanggal_jadwal === cell.dateStr)
                : [];
              const isToday = cell.dateStr === today;
              return (
                <div
                  key={idx}
                  className={`min-h-[84px] sm:min-h-[104px] p-1.5 ${
                    cell.dateStr ? 'bg-white' : 'bg-slate-50/60'
                  }`}
                >
                  {cell.day && (
                    <div
                      className={`text-xs tabular-nums mb-1 ${
                        isToday ? 'font-bold text-[#005EA8]' : 'font-medium text-slate-500'
                      }`}
                    >
                      {cell.day}
                    </div>
                  )}
                  <div className="space-y-1">
                    {items.map((t) => {
                      const bus = armadaMap.get(t.armada_id)?.nomor_body || '?';
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setMode('DAFTAR');
                            setSearch(bus);
                          }}
                          className={`w-full text-left rounded px-1.5 py-0.5 text-[10px] leading-tight truncate ${
                            t.status === 'DISETUJUI'
                              ? 'bg-emerald-50 text-emerald-800'
                              : t.tanggal_jadwal < today
                                ? 'bg-red-50 text-red-800 font-semibold'
                                : 'bg-[#005EA8]/10 text-[#0B3A6E] font-medium'
                          }`}
                        >
                          {t.jenis === 'PELEPASAN' ? 'LPS' : 'PSG'} {bus}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal Buat Tugas */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 modal-safe-pad backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Jadwalkan Tugas Lapangan</h3>
              <button type="button" onClick={() => setShowCreate(false)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Jenis Tugas</label>
                <SearchableSelect
                  value={newJenis}
                  onChange={(e) => {
                    setNewJenis(e.target.value as TugasJenis);
                    setNewTargetKey('');
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
                >
                  <option value="PEMASANGAN">Pemasangan</option>
                  <option value="PELEPASAN">Pelepasan</option>
                </SearchableSelect>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Bus & Order</label>
                <SearchableSelect
                  required
                  value={newTargetKey}
                  onChange={(e) => setNewTargetKey(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
                >
                  <option value="">Pilih nomor body...</option>
                  {schedulableOptions.map((o) => (
                    <option key={o.key} value={o.key}>{o.label}</option>
                  ))}
                </SearchableSelect>
                {schedulableOptions.length === 0 && (
                  <p className="mt-1 text-xs text-amber-700">
                    Tidak ada UnitMedia berstatus {newJenis === 'PELEPASAN' ? 'DIJADWALKAN_LEPAS' : 'DIJADWALKAN_PASANG'}.
                  </p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Tanggal Jadwal</label>
                <input required type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Depo / Pool</label>
                <SearchableSelect required value={newDepo} onChange={(e) => setNewDepo(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]">
                  <option value="">Pilih Depo / Pool...</option>
                  {master.DepoPool.filter((d) => d.aktif).map((d) => (
                    <option key={d.id} value={d.id}>{d.nama}</option>
                  ))}
                </SearchableSelect>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Penugasan Petugas</label>
                <SearchableSelect value={newPetugas} onChange={(e) => setNewPetugas(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]">
                  <option value="">Semua Petugas (Fleksibel)</option>
                  {petugasList.map((p) => (
                    <option key={p.id} value={p.id}>Khusus: {p.nama} ({p.username})</option>
                  ))}
                </SearchableSelect>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setShowCreate(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm min-h-[40px]">Batal</button>
                <button type="submit" disabled={saving || schedulableOptions.length === 0} className="rounded-lg bg-[#005EA8] px-5 py-2 text-sm font-semibold text-white disabled:opacity-50 min-h-[40px]">
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Penjadwalan Ulang (Wajib Alasan) */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 modal-safe-pad backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Jadwal Ulang Tugas</h3>
              <button type="button" onClick={() => setRescheduleTarget(null)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleReschedule} className="p-6 space-y-4">
              <p className="text-xs text-slate-600">
                Jadwal saat ini: <strong className="text-slate-900">{formatTanggalID(rescheduleTarget.tanggal_jadwal)}</strong>
              </p>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Tanggal Baru</label>
                <input required type="date" value={reschDate} onChange={(e) => setReschDate(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Depo / Pool</label>
                <SearchableSelect value={reschDepo} onChange={(e) => setReschDepo(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]">
                  {master.DepoPool.filter((d) => d.aktif).map((d) => (
                    <option key={d.id} value={d.id}>{d.nama}</option>
                  ))}
                </SearchableSelect>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Penugasan Petugas</label>
                <SearchableSelect value={reschPetugas} onChange={(e) => setReschPetugas(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]">
                  <option value="">Semua Petugas (Fleksibel)</option>
                  {petugasList.map((p) => (
                    <option key={p.id} value={p.id}>Khusus: {p.nama}</option>
                  ))}
                </SearchableSelect>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Alasan Perubahan (Wajib)</label>
                <SearchableSelect required value={reschAlasan} onChange={(e) => setReschAlasan(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]">
                  <option value="">Pilih alasan...</option>
                  {alasanJadwal.map((a) => (
                    <option key={a.id} value={a.id}>{a.nama}</option>
                  ))}
                </SearchableSelect>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Catatan Bebas</label>
                <textarea rows={2} value={reschNote} onChange={(e) => setReschNote(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Keterangan dari sales/klien atau operasional" />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setRescheduleTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm min-h-[40px]">Batal</button>
                <button type="submit" disabled={saving || !reschAlasan} className="rounded-lg bg-[#005EA8] px-5 py-2 text-sm font-semibold text-white disabled:opacity-50 min-h-[40px]">
                  Simpan Jadwal Baru
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Ganti Bus Pra-Aktif (Wajib Alasan GANTI_BUS) */}
      {swapTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 modal-safe-pad backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Ganti Nomor Body (Pra-Aktif)</h3>
              <button type="button" onClick={() => setSwapTarget(null)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSwapBus} className="p-6 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Bus <strong className="font-mono text-slate-900">{armadaMap.get(swapTarget.armada_id)?.nomor_body}</strong> masih berstatus pra-aktif. Penggantian memperbarui langsung <code className="font-mono">armada_id</code> tanpa membuat UnitMedia baru.
              </p>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Nomor Body Pengganti</label>
                <SearchableSelect required value={swapArmadaId} onChange={(e) => setSwapArmadaId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]">
                  <option value="">Pilih nomor body...</option>
                  {swapCandidates.map((c) => (
                    <option key={c.armada.id} value={c.armada.id}>
                      {c.armada.nomor_body} — {c.tipeNama} · {c.operatorNama}
                      {c.conflictExclusive.length > 0 ? ' (Media eksklusif terisi!)' : ''}
                    </option>
                  ))}
                </SearchableSelect>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Alasan Penggantian (Wajib)</label>
                <SearchableSelect required value={swapAlasan} onChange={(e) => setSwapAlasan(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]">
                  <option value="">Pilih alasan...</option>
                  {alasanGantiBus.map((a) => (
                    <option key={a.id} value={a.id}>{a.nama}</option>
                  ))}
                </SearchableSelect>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Catatan Bebas</label>
                <textarea rows={2} value={swapNote} onChange={(e) => setSwapNote(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setSwapTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm min-h-[40px]">Batal</button>
                <button type="submit" disabled={saving || !swapAlasan || !swapArmadaId} className="rounded-lg bg-[#005EA8] px-5 py-2 text-sm font-semibold text-white disabled:opacity-50 min-h-[40px]">
                  Ganti Bus
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Catat Kunjungan Gagal */}
      {failTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 modal-safe-pad backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Catat Kunjungan Gagal</h3>
              <button type="button" onClick={() => setFailTarget(null)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleRecordFail} className="p-6 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Gunakan bila di lapangan bus tidak ada, trouble, atau tidak sempat terpasang. Berita acara tidak dibuat dan tugas kembali ke koordinator untuk dijadwalkan ulang.
              </p>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Tanggal Kejadian</label>
                <input required type="date" value={failDate} onChange={(e) => setFailDate(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Alasan (Wajib)</label>
                <SearchableSelect required value={failAlasan} onChange={(e) => setFailAlasan(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]">
                  <option value="">Pilih alasan...</option>
                  {alasanJadwal.map((a) => (
                    <option key={a.id} value={a.id}>{a.nama}</option>
                  ))}
                </SearchableSelect>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Catatan Lapangan</label>
                <textarea rows={2} value={failNote} onChange={(e) => setFailNote(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Contoh: Bus sedang jalan di koridor saat tim tiba" />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setFailTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm min-h-[40px]">Batal</button>
                <button type="submit" disabled={saving || !failAlasan} className="rounded-lg bg-amber-600 px-5 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50 min-h-[40px]">
                  Simpan Kunjungan Gagal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Riwayat Jadwal & Kunjungan Gagal */}
      {historyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 modal-safe-pad backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Riwayat Tugas — {armadaMap.get(historyTarget.armada_id)?.nomor_body}
              </h3>
              <button type="button" onClick={() => setHistoryTarget(null)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto text-sm">
              <div>
                <h4 className="text-xs font-bold text-slate-500 mb-2">Riwayat Penjadwalan Ulang</h4>
                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {riwayatJadwal
                    .filter((r) => r.tugas_id === historyTarget.id)
                    .map((r) => (
                      <li key={r.id} className="p-3 text-xs">
                        <p className="font-medium text-slate-900 tabular-nums">
                          {formatTanggalID(r.tanggal_lama)} → {formatTanggalID(r.tanggal_baru)}
                        </p>
                        <p className="text-slate-600 mt-0.5">
                          {alasanMap.get(r.alasan_id) || r.alasan_id}
                          {r.catatan ? ` · ${r.catatan}` : ''}
                        </p>
                      </li>
                    ))}
                  {riwayatJadwal.filter((r) => r.tugas_id === historyTarget.id).length === 0 && (
                    <li className="p-3 text-xs text-slate-500">Belum ada penjadwalan ulang.</li>
                  )}
                </ul>
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-500 mb-2">Catatan Kunjungan Gagal</h4>
                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {kunjunganGagal
                    .filter((g) => g.tugas_id === historyTarget.id)
                    .map((g) => (
                      <li key={g.id} className="p-3 text-xs">
                        <p className="font-medium text-amber-900 tabular-nums">
                          {formatTanggalID(g.tanggal)}
                        </p>
                        <p className="text-slate-600 mt-0.5">
                          {alasanMap.get(g.alasan_id) || g.alasan_id}
                          {g.catatan ? ` · ${g.catatan}` : ''}
                        </p>
                      </li>
                    ))}
                  {kunjunganGagal.filter((g) => g.tugas_id === historyTarget.id).length === 0 && (
                    <li className="p-3 text-xs text-slate-500">Belum ada kunjungan gagal.</li>
                  )}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Eksekusi Lapangan (Tahap 3) */}
      {executeTarget && (
        <EksekusiTugasModal
          data={data}
          tugas={executeTarget}
          onClose={() => setExecuteTarget(null)}
          onTugasUpdated={(updated, extra) => {
            onTugasUpdated(updated, extra);
            setExecuteTarget(updated);
          }}
          onFotoAdded={onFotoAdded}
          onBASubmitted={(res) => {
            onBASubmitted(res);
          }}
          onQueueChanged={onQueueChanged}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
