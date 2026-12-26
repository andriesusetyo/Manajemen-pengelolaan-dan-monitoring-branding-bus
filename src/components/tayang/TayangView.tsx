import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CalendarPlus,
  CheckCheck,
  CheckCircle2,
  Download,
  PauseCircle,
  RefreshCw,
  RotateCcw,
  Search,
  Square,
  Upload,
  X,
} from 'lucide-react';
import type {
  BarisOrder,
  BootstrapData,
  DataDispatch,
  DataRealisasi,
  KeputusanStop,
  OrderRecord,
  Penggantian,
  Perpanjangan,
  TayangAnomali,
  TayangHarian,
  TayangStatus,
  Tugas,
  UnggahanJenis,
  UnggahanTayang,
  UnitMedia,
} from '../../types';
import { apiCall } from '../../lib/api';
import { todayWIB, UNIT_STATUS_LABEL } from '../../lib/availability';
import {
  buildUnitProgressList,
  computeTayangFromFiles,
  downloadTayangTemplate,
  formatAnomaliText,
  parseTayangFile,
  type ParsedImportResult,
  type UnitProgressSummary,
} from '../../lib/tayangCalc';
import { formatTanggalID } from '../../lib/utils';
import { MatriksHarianPanel } from './MatriksHarianPanel';
import { SearchableSelect } from '../SearchableSelect';

export interface TayangStatePatch {
  unggahanTayang?: UnggahanTayang[];
  dataDispatch?: DataDispatch[];
  dataRealisasi?: DataRealisasi[];
  tayangHarian?: TayangHarian[];
  barisOrders?: BarisOrder[];
  unitMedia?: UnitMedia[];
  perpanjangan?: Perpanjangan[];
  keputusanStop?: KeputusanStop[];
  penggantian?: Penggantian[];
  tugas?: Tugas[];
  order?: OrderRecord | null;
  lastUploadDate?: string;
}

interface TayangViewProps {
  data: BootstrapData;
  onPatch: (patch: TayangStatePatch) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

type TayangTab = 'impor' | 'verifikasi' | 'matriks' | 'monitoring';

export const TayangView: React.FC<TayangViewProps> = ({ data, onPatch, onNotify }) => {
  const { master, barisOrders, unitMedia, setelan } = data;
  const unggahanList = data.unggahanTayang || [];
  const tayangList = data.tayangHarian || [];
  const ambang = Number(setelan.find((s) => s.kunci === 'ambang_peringatan')?.nilai || 75);

  const [tab, setTab] = useState<TayangTab>('impor');

  // Impor state (Mode Hemat Penyimpanan: cocokkan di browser, simpan hanya hasil TayangHarian)
  const [dispatchParsed, setDispatchParsed] = useState<ParsedImportResult | null>(null);
  const [realisasiParsed, setRealisasiParsed] = useState<ParsedImportResult | null>(null);
  const [parsingJenis, setParsingJenis] = useState<UnggahanJenis | null>(null);
  const [savingBatch, setSavingBatch] = useState(false);
  const [filterOnlyOperational, setFilterOnlyOperational] = useState(true);
  const [recalculating, setRecalculating] = useState(false);
  const dispatchInputRef = useRef<HTMLInputElement | null>(null);
  const realisasiInputRef = useRef<HTMLInputElement | null>(null);

  // Verifikasi filter state
  const [statusFilter, setStatusFilter] = useState<'SEMUA' | TayangStatus>('DRAFT');
  const [anomaliFilter, setAnomaliFilter] = useState<'SEMUA' | TayangAnomali>('SEMUA');
  const [operatorFilter, setOperatorFilter] = useState('');
  const [searchVerif, setSearchVerif] = useState('');
  const [verifying, setVerifying] = useState(false);

  // Modal Tahan Tayang
  const [holdTarget, setHoldTarget] = useState<TayangHarian | null>(null);
  const [holdAlasan, setHoldAlasan] = useState('');
  const [holdNote, setHoldNote] = useState('');

  // Monitoring filter & decision modals
  const [searchMon, setSearchMon] = useState('');
  const [extendTarget, setExtendTarget] = useState<UnitProgressSummary | null>(null);
  const [extendTambahan, setExtendTambahan] = useState('5');
  const [extendAlasan, setExtendAlasan] = useState('');
  const [extendNote, setExtendNote] = useState('');

  const [stopTarget, setStopTarget] = useState<UnitProgressSummary | null>(null);
  const [stopTanggal, setStopTanggal] = useState(todayWIB());
  const [stopAlasan, setStopAlasan] = useState('');
  const [stopNote, setStopNote] = useState('');

  const [replaceTarget, setReplaceTarget] = useState<UnitProgressSummary | null>(null);
  const [replaceArmadaId, setReplaceArmadaId] = useState('');
  const [replaceTanggal, setReplaceTanggal] = useState(todayWIB());
  const [replaceAlasan, setReplaceAlasan] = useState('');
  const [replaceNote, setReplaceNote] = useState('');
  const [replaceBuatTugas, setReplaceBuatTugas] = useState(true);
  const [replaceDepoId, setReplaceDepoId] = useState('');

  const [brandTarget, setBrandTarget] = useState<UnitProgressSummary | null>(null);
  const [brandBaru, setBrandBaru] = useState('');
  const [brandTargetTayang, setBrandTargetTayang] = useState('');
  const [brandTanggal, setBrandTanggal] = useState(todayWIB());
  const [brandBuatTugas, setBrandBuatTugas] = useState(true);
  const [brandDepoId, setBrandDepoId] = useState('');
  const [brandPetugasId, setBrandPetugasId] = useState('');
  const [brandAlasan, setBrandAlasan] = useState('');
  const [brandNote, setBrandNote] = useState('');

  const [savingDecision, setSavingDecision] = useState(false);

  const umMap = useMemo(() => new Map(unitMedia.map((u) => [u.id, u])), [unitMedia]);
  const boMap = useMemo(() => new Map(barisOrders.map((b) => [b.id, b])), [barisOrders]);
  const armadaMap = useMemo(() => new Map(master.Armada.map((a) => [a.id, a])), [master.Armada]);
  const operatorMap = useMemo(() => new Map(master.Operator.map((o) => [o.id, o.nama])), [master.Operator]);
  const activeOperators = useMemo(
    () =>
      master.Operator.filter((o) => o.aktif).sort((a, b) =>
        String(a.nama ?? '').localeCompare(String(b.nama ?? ''), 'id', { numeric: true })
      ),
    [master.Operator]
  );
  const ruteMap = useMemo(() => new Map(master.Rute.map((r) => [r.id, r])), [master.Rute]);
  const alasanMap = useMemo(() => new Map(master.AlasanPerubahan.map((a) => [a.id, a.nama])), [master.AlasanPerubahan]);

  const computedBatch = useMemo(() => {
    if (!dispatchParsed && !realisasiParsed) return null;
    return computeTayangFromFiles(data, dispatchParsed, realisasiParsed, filterOnlyOperational);
  }, [data, dispatchParsed, realisasiParsed, filterOnlyOperational]);

  const hasLegacyRawData =
    data.hasLegacyRawData ??
    ((data.dataDispatch || []).length > 0 || (data.dataRealisasi || []).length > 0);
  const verifiedTotalCount = useMemo(
    () => tayangList.filter((t) => t.aktif && t.status === 'TERVERIFIKASI').length,
    [tayangList]
  );
  const anomaliTotalCount = useMemo(
    () => tayangList.filter((t) => t.aktif && t.anomali !== 'NORMAL').length,
    [tayangList]
  );

  const alasanByKat = (kat: string) =>
    master.AlasanPerubahan.filter((a) => a.aktif && (a.kategori === kat || a.kategori === 'LAINNYA'));

  const unitProgressList = useMemo(() => buildUnitProgressList(data), [data]);

  const draftNormalCount = useMemo(
    () => tayangList.filter((t) => t.aktif && t.status === 'DRAFT' && t.anomali === 'NORMAL').length,
    [tayangList]
  );
  const draftAllCount = useMemo(
    () => tayangList.filter((t) => t.aktif && t.status === 'DRAFT').length,
    [tayangList]
  );
  const decisionAlertCount = useMemo(
    () =>
      unitProgressList.filter(
        (u) => u.unit.status === 'MENUNGGU_KEPUTUSAN' || u.isNearTarget || u.isOverdue
      ).length,
    [unitProgressList]
  );

  const filteredTayang = useMemo(() => {
    const q = searchVerif.trim().toLowerCase();
    return tayangList
      .filter((t) => t.aktif)
      .filter((t) => (statusFilter === 'SEMUA' ? true : t.status === statusFilter))
      .filter((t) => (anomaliFilter === 'SEMUA' ? true : t.anomali === anomaliFilter))
      .filter((t) => {
        const um = umMap.get(t.unit_media_id);
        const bo = um ? boMap.get(um.baris_order_id) : undefined;
        const bus = um ? armadaMap.get(um.armada_id) : undefined;
        const opId = bus?.operator_id || bo?.operator_id || '';
        if (operatorFilter && opId !== operatorFilter) return false;
        if (!q) return true;
        const opNama = opId ? operatorMap.get(opId) || '' : '';
        return (
          (bus?.nomor_body || '').toLowerCase().includes(q) ||
          opNama.toLowerCase().includes(q) ||
          (bo?.brand || '').toLowerCase().includes(q) ||
          t.tanggal.includes(q)
        );
      })
      .sort((a, b) => String(b.tanggal ?? '').localeCompare(String(a.tanggal ?? '')));
  }, [tayangList, statusFilter, anomaliFilter, operatorFilter, searchVerif, umMap, boMap, armadaMap, operatorMap]);

  const filteredMonitoring = useMemo(() => {
    const q = searchMon.trim().toLowerCase();
    return unitProgressList
      .filter((u) => !['DILEPAS', 'DIGANTI', 'DIBATALKAN'].includes(u.unit.status) || q.length > 0)
      .filter((u) => {
        if (!q) return true;
        return (
          u.nomorBody.toLowerCase().includes(q) ||
          u.brand.toLowerCase().includes(q) ||
          u.noOrder.toLowerCase().includes(q) ||
          u.agencyNama.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const score = (x: UnitProgressSummary) =>
          (x.unit.status === 'MENUNGGU_KEPUTUSAN' ? 0 : x.isOverdue ? 1 : x.isNearTarget ? 2 : 3);
        return score(a) - score(b);
      });
  }, [unitProgressList, searchMon]);

  const handlePickFile = async (jenis: UnggahanJenis, file: File | null | undefined) => {
    if (!file) return;
    setParsingJenis(jenis);
    try {
      const parsed = await parseTayangFile(file, jenis);
      const count = jenis === 'DISPATCH' ? parsed.dispatchRows.length : parsed.realisasiRows.length;
      if (count === 0) {
        onNotify('error', `Tidak ditemukan baris ${jenis} yang valid (pastikan kolom tanggal & no. body tersedia).`);
        return;
      }
      if (jenis === 'DISPATCH') {
        setDispatchParsed(parsed);
        if (parsed.hasJenisDo) setFilterOnlyOperational(true);
      } else {
        setRealisasiParsed(parsed);
      }
      onNotify(
        'info',
        `File ${jenis} terbaca: ${count} baris diproses di browser.${parsed.droppedColumns.length > 0 ? ` ${parsed.droppedColumns.length} kolom pribadi/jam aktual dibuang.` : ''}`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : `Gagal membaca file ${jenis}.`);
    } finally {
      setParsingJenis(null);
      if (jenis === 'DISPATCH' && dispatchInputRef.current) dispatchInputRef.current.value = '';
      if (jenis === 'REALISASI' && realisasiInputRef.current) realisasiInputRef.current.value = '';
    }
  };

  const handleSaveComputedResults = async () => {
    if (!computedBatch) return;
    setSavingBatch(true);
    try {
      const res = await apiCall<{
        created: number;
        updated: number;
        skippedLocked: number;
        unggahanTayang: UnggahanTayang[];
        tayangHarian: TayangHarian[];
        unitMedia: UnitMedia[];
      }>('saveTayangHasilBatch', {
        results: computedBatch.results.map((r) => ({
          unit_media_id: r.unit_media_id,
          tanggal: r.tanggal,
          sumber: r.sumber,
          jumlah_trip: r.jumlah_trip,
          durasi_menit: r.durasi_menit,
          rute_lain: r.rute_lain,
          anomali: r.anomali,
        })),
        logs: computedBatch.logs,
      });
      if (!res.ok || !res.data) {
        throw new Error(res.error || 'Gagal menyimpan hasil pencocokan tayang.');
      }
      const maxDate = res.data.unggahanTayang
        .map((u) => u.tanggal_maks)
        .filter(Boolean)
        .sort()
        .pop() || '';
      onPatch({
        unggahanTayang: res.data.unggahanTayang,
        tayangHarian: res.data.tayangHarian,
        unitMedia: res.data.unitMedia,
        lastUploadDate: maxDate,
      });
      setDispatchParsed(null);
      setRealisasiParsed(null);
      onNotify(
        'success',
        `Hasil disimpan (hemat penyimpanan): ${res.data.created} baru, ${res.data.updated} diperbarui${res.data.skippedLocked > 0 ? `, ${res.data.skippedLocked} sudah terkunci dilewati` : ''}. Data mentah tidak disimpan.`
      );
      if (res.data.created > 0 || res.data.updated > 0) {
        setTab('verifikasi');
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan hasil verifikasi.');
    } finally {
      setSavingBatch(false);
    }
  };

  const handleRecalculate = async () => {
    setRecalculating(true);
    const res = await apiCall<{
      created: number;
      updated: number;
      tayangHarian: TayangHarian[];
      unitMedia: UnitMedia[];
    }>('recalculateTayang');
    setRecalculating(false);
    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal menghitung ulang tayang.');
      return;
    }
    onPatch({
      tayangHarian: res.data.tayangHarian,
      unitMedia: res.data.unitMedia,
    });
    onNotify(
      'success',
      `Perhitungan selesai: ${res.data.created} baris baru, ${res.data.updated} draft diperbarui.`
    );
    setTab('verifikasi');
  };

  const handleVerifyAllNormal = async () => {
    setVerifying(true);
    const res = await apiCall<{ updated: TayangHarian[]; unitMedia: UnitMedia[] }>(
      'verifyTayangBatch',
      { mode: 'ALL_NORMAL' }
    );
    setVerifying(false);
    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal memverifikasi data normal.');
      return;
    }
    const uMap = new Map(res.data.updated.map((r) => [r.id, r]));
    const umPatch = new Map((res.data.unitMedia || []).map((u) => [u.id, u]));
    onPatch({
      tayangHarian: tayangList.map((r) => uMap.get(r.id) || r),
      unitMedia: umPatch.size > 0 ? unitMedia.map((u) => umPatch.get(u.id) || u) : undefined,
    });
    onNotify('success', `${res.data.updated.length} baris normal disetujui sekaligus.`);
  };

  const handleVerifyOne = async (rowId: string) => {
    const res = await apiCall<{ updated: TayangHarian[]; unitMedia: UnitMedia[] }>(
      'verifyTayangBatch',
      { mode: 'IDS', ids: [rowId] }
    );
    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal menyetujui baris tayang.');
      return;
    }
    const uMap = new Map(res.data.updated.map((r) => [r.id, r]));
    const umPatch = new Map((res.data.unitMedia || []).map((u) => [u.id, u]));
    onPatch({
      tayangHarian: tayangList.map((r) => uMap.get(r.id) || r),
      unitMedia: umPatch.size > 0 ? unitMedia.map((u) => umPatch.get(u.id) || u) : undefined,
    });
    onNotify('success', 'Baris tayang terverifikasi.');
  };

  const handleConfirmHold = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holdTarget || !holdAlasan) return;
    setSavingDecision(true);
    const res = await apiCall<TayangHarian>('holdTayang', {
      id: holdTarget.id,
      alasan_id: holdAlasan,
      catatan: holdNote,
    });
    setSavingDecision(false);
    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal menahan tayang.');
      return;
    }
    onPatch({
      tayangHarian: tayangList.map((r) => (r.id === res.data!.id ? res.data! : r)),
    });
    setHoldTarget(null);
    onNotify('info', 'Baris tayang ditahan dan dicatat ke Audit Log.');
  };

  const handleUnhold = async (rowId: string) => {
    const res = await apiCall<TayangHarian>('unholdTayang', { id: rowId });
    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal membuka tahanan.');
      return;
    }
    onPatch({
      tayangHarian: tayangList.map((r) => (r.id === res.data!.id ? res.data! : r)),
    });
    onNotify('info', 'Baris dikembalikan ke status Draft untuk ditinjau.');
  };

  const handleConfirmExtend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extendTarget || !extendAlasan) return;
    const tambahanNum = Number(extendTambahan);
    if (!Number.isInteger(tambahanNum) || tambahanNum < 1) {
      onNotify('error', 'Tambahan hari perpanjangan harus berupa angka bulat minimal 1.');
      return;
    }
    setSavingDecision(true);
    const res = await apiCall<{ unitMedia: UnitMedia; perpanjangan: Perpanjangan }>(
      'extendUnitMedia',
      {
        unit_media_id: extendTarget.unit.id,
        tambahan: tambahanNum,
        alasan_id: extendAlasan,
        catatan: extendNote,
      }
    );
    setSavingDecision(false);
    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal memperpanjang tayang.');
      return;
    }
    onPatch({
      unitMedia: unitMedia.map((u) => (u.id === res.data!.unitMedia.id ? res.data!.unitMedia : u)),
      perpanjangan: [res.data.perpanjangan, ...(data.perpanjangan || [])],
    });
    setExtendTarget(null);
    onNotify('success', `Masa tayang diperpanjang (+${res.data.perpanjangan.tambahan} hari).`);
  };

  const handleConfirmStop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stopTarget || !stopAlasan) return;
    setSavingDecision(true);
    const res = await apiCall<{ unitMedia: UnitMedia; keputusanStop: KeputusanStop }>(
      'stopUnitMedia',
      {
        unit_media_id: stopTarget.unit.id,
        tanggal_keputusan: stopTanggal,
        alasan_id: stopAlasan,
        catatan: stopNote,
      }
    );
    setSavingDecision(false);
    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal menghentikan tayang.');
      return;
    }
    onPatch({
      unitMedia: unitMedia.map((u) => (u.id === res.data!.unitMedia.id ? res.data!.unitMedia : u)),
      keputusanStop: [res.data.keputusanStop, ...(data.keputusanStop || [])],
    });
    setStopTarget(null);
    onNotify('info', 'Keputusan STOP dicatat. Unit siap dijadwalkan pelepasan di menu Tugas & Jadwal.');
  };

  const handleConfirmReplace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replaceTarget || !replaceArmadaId || !replaceAlasan) return;
    if (replaceBuatTugas && !replaceDepoId) {
      onNotify('error', 'Pilih Depo / Pool untuk tugas pemasangan otomatis.');
      return;
    }
    setSavingDecision(true);
    const res = await apiCall<{
      unitLama: UnitMedia;
      unitBaru: UnitMedia;
      penggantian: Penggantian;
      createdTugas: Tugas[];
      order?: OrderRecord | null;
    }>('replaceActiveUnitMedia', {
      unit_media_id: replaceTarget.unit.id,
      armada_id_baru: replaceArmadaId,
      tanggal_penggantian: replaceTanggal,
      alasan_id: replaceAlasan,
      catatan: replaceNote,
      buat_tugas: replaceBuatTugas,
      depo_pool_id: replaceDepoId,
    });
    setSavingDecision(false);
    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal mengganti bus aktif.');
      return;
    }
    onPatch({
      unitMedia: [
        ...unitMedia.map((u) => (u.id === res.data!.unitLama.id ? res.data!.unitLama : u)),
        res.data.unitBaru,
      ],
      penggantian: [res.data.penggantian, ...(data.penggantian || [])],
      tugas:
        res.data.createdTugas.length > 0
          ? [...res.data.createdTugas, ...data.tugas]
          : undefined,
      order: res.data.order,
    });
    setReplaceTarget(null);
    onNotify(
      'success',
      `Bus diganti. Sisa target (${res.data.penggantian.sisa_dipindah} tayang) dipindahkan ke unit baru.`
    );
  };

  const handleConfirmReplaceBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandTarget || !brandBaru.trim() || !brandAlasan) return;
    if (brandBuatTugas && !brandDepoId) {
      onNotify('error', 'Pilih Depo / Pool untuk tugas copot-pasang otomatis.');
      return;
    }
    const targetTrim = brandTargetTayang.trim();
    if (targetTrim !== '') {
      const parsedTarget = Number(targetTrim);
      if (!Number.isInteger(parsedTarget) || parsedTarget < 1) {
        onNotify('error', 'Target tayang baru harus berupa angka bulat minimal 1 (atau kosongkan untuk order periode).');
        return;
      }
    }
    setSavingDecision(true);
    const res = await apiCall<{
      unitLama: UnitMedia;
      unitBaru: UnitMedia;
      barisOrderBaru: BarisOrder;
      keputusanStop: KeputusanStop;
      penggantian: Penggantian;
      createdTugas: Tugas[];
      order?: OrderRecord | null;
    }>('replaceBrandUnitMedia', {
      unit_media_id: brandTarget.unit.id,
      brand_baru: brandBaru.trim(),
      target_tayang_baru: targetTrim === '' ? null : Number(targetTrim),
      tanggal_jadwal: brandTanggal,
      alasan_id: brandAlasan,
      catatan: brandNote,
      buat_tugas: brandBuatTugas,
      depo_pool_id: brandDepoId,
      petugas_id: brandPetugasId,
    });
    setSavingDecision(false);
    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal menjadwalkan copot-pasang ganti iklan.');
      return;
    }
    onPatch({
      unitMedia: [
        ...unitMedia.map((u) => (u.id === res.data!.unitLama.id ? res.data!.unitLama : u)),
        res.data.unitBaru,
      ],
      barisOrders: [...barisOrders, res.data.barisOrderBaru],
      keputusanStop: [res.data.keputusanStop, ...(data.keputusanStop || [])],
      penggantian: [res.data.penggantian, ...(data.penggantian || [])],
      tugas:
        res.data.createdTugas.length > 0
          ? [...res.data.createdTugas, ...data.tugas]
          : undefined,
      order: res.data.order,
    });
    setBrandTarget(null);
    onNotify(
      'success',
      res.data.createdTugas.length > 0
        ? `Ganti iklan ke "${res.data.barisOrderBaru.brand}" dibuat di kontrak ${brandTarget.noOrder} lengkap dengan tugas Pelepasan & Pemasangan.`
        : `Ganti iklan ke "${res.data.barisOrderBaru.brand}" dibuat di kontrak ${brandTarget.noOrder}.`
    );
  };

  const brandAlasanOptions = useMemo(() => {
    const prio: Record<string, number> = { JADWAL: 0, STOP: 1, LAINNYA: 2 };
    return master.AlasanPerubahan.filter((a) => a.aktif).sort((a, b) => {
      const pa = prio[a.kategori] ?? 3;
      const pb = prio[b.kategori] ?? 3;
      if (pa !== pb) return pa - pb;
      return String(a.nama ?? '').localeCompare(String(b.nama ?? ''));
    });
  }, [master.AlasanPerubahan]);

  const brandTargetBo = useMemo(
    () => (brandTarget ? barisOrders.find((b) => b.id === brandTarget.unit.baris_order_id) || null : null),
    [barisOrders, brandTarget]
  );

  const replacementCandidates = useMemo(() => {
    if (!replaceTarget) return [];
    return master.Armada.filter((a) => a.aktif && a.id !== replaceTarget.unit.armada_id).sort(
      (a, b) => String(a.nomor_body ?? '').localeCompare(String(b.nomor_body ?? ''))
    );
  }, [master.Armada, replaceTarget]);

  return (
    <div className="space-y-5">
      {/* Sub-navigasi Tab */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-0.5 rounded-lg bg-slate-100 p-1">
            {([
              { id: 'impor', label: 'Impor & Hitung' },
              { id: 'verifikasi', label: `Verifikasi (${draftAllCount})` },
              { id: 'matriks', label: 'Matriks Harian' },
              { id: 'monitoring', label: `Monitoring & Keputusan (${decisionAlertCount})` },
            ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold min-h-[38px] whitespace-nowrap transition-colors ${
                tab === t.id ? 'bg-white text-[#0B3A6E] shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {hasLegacyRawData && (
          <button
            type="button"
            disabled={recalculating}
            onClick={() => void handleRecalculate()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#005EA8] bg-white px-3.5 py-2 text-xs font-semibold text-[#005EA8] hover:bg-[#005EA8]/5 disabled:opacity-50 min-h-[40px]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${recalculating ? 'animate-spin' : ''}`} aria-hidden="true" />
            {recalculating ? 'Menghitung...' : 'Hitung Ulang Data Lama'}
          </button>
        )}
      </div>

      {/* TAB 1: IMPOR & HITUNG (MODE HEMAT PENYIMPANAN) */}
      {tab === 'impor' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Proses &amp; Cocokkan Data Operasi (Mode Hemat Penyimpanan)</h2>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  File Dispatch (CSV titik-koma) dan/atau Realisasi (Excel/CSV bulan Indonesia) dicocokkan langsung di browser memakai <strong>Tanggal + Kode Rute + No Body</strong>. Kolom pribadi &amp; jam aktual dibuang otomatis. <strong>Data mentah tidak disimpan ke server</strong> — hanya hasil ringkas per unit per tanggal yang masuk ke database.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => downloadTayangTemplate('DISPATCH')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[38px]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Templat Dispatch
                </button>
                <button
                  type="button"
                  onClick={() => downloadTayangTemplate('REALISASI')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[38px]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Templat Realisasi
                </button>
              </div>
            </div>

            {/* Dua slot file: boleh isi keduanya sekaligus atau salah satu saja */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0B3A6E]">1. File Dispatch (DO / Trip)</span>
                    {dispatchParsed && (
                      <button
                        type="button"
                        onClick={() => setDispatchParsed(null)}
                        className="text-[11px] font-medium text-slate-500 hover:text-red-700"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                  {dispatchParsed ? (
                    <div className="mt-1.5 text-xs text-slate-700 space-y-0.5">
                      <p className="font-semibold text-slate-900 truncate">{dispatchParsed.namaFile}</p>
                      <p className="tabular-nums text-[11px] text-slate-600">
                        {dispatchParsed.totalBarisAsli} baris asli · {dispatchParsed.tanggalMin || '-'} s/d {dispatchParsed.tanggalMaks || '-'}
                      </p>
                      {dispatchParsed.droppedColumns.length > 0 && (
                        <p className="text-[11px] text-amber-800">
                          {dispatchParsed.droppedColumns.length} kolom pribadi/jam aktual dibuang.
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Opsional · CSV (`;`) atau Excel hasil unduh DO / trip realization.
                    </p>
                  )}
                </div>
                <input
                  ref={dispatchInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,.txt"
                  className="hidden"
                  onChange={(e) => void handlePickFile('DISPATCH', e.target.files?.[0])}
                />
                <button
                  type="button"
                  disabled={parsingJenis !== null || savingBatch}
                  onClick={() => dispatchInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#005EA8] bg-white px-3 py-2 text-xs font-semibold text-[#005EA8] hover:bg-[#005EA8]/5 disabled:opacity-50 min-h-[38px]"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  {parsingJenis === 'DISPATCH' ? 'Membaca Dispatch...' : dispatchParsed ? 'Ganti File Dispatch' : 'Pilih File Dispatch'}
                </button>
              </div>

              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0B3A6E]">2. File Realisasi Operasi</span>
                    {realisasiParsed && (
                      <button
                        type="button"
                        onClick={() => setRealisasiParsed(null)}
                        className="text-[11px] font-medium text-slate-500 hover:text-red-700"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                  {realisasiParsed ? (
                    <div className="mt-1.5 text-xs text-slate-700 space-y-0.5">
                      <p className="font-semibold text-slate-900 truncate">{realisasiParsed.namaFile}</p>
                      <p className="tabular-nums text-[11px] text-slate-600">
                        {realisasiParsed.totalBarisAsli} baris asli · {realisasiParsed.tanggalMin || '-'} s/d {realisasiParsed.tanggalMaks || '-'}
                      </p>
                      {realisasiParsed.droppedColumns.length > 0 && (
                        <p className="text-[11px] text-amber-800">
                          {realisasiParsed.droppedColumns.length} kolom pribadi dibuang.
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Opsional · Excel/CSV (mis. tanggal <em>17 Des 2026</em>, No Bus, Kode Rute).
                    </p>
                  )}
                </div>
                <input
                  ref={realisasiInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,.txt"
                  className="hidden"
                  onChange={(e) => void handlePickFile('REALISASI', e.target.files?.[0])}
                />
                <button
                  type="button"
                  disabled={parsingJenis !== null || savingBatch}
                  onClick={() => realisasiInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#005EA8] bg-white px-3 py-2 text-xs font-semibold text-[#005EA8] hover:bg-[#005EA8]/5 disabled:opacity-50 min-h-[38px]"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  {parsingJenis === 'REALISASI' ? 'Membaca Realisasi...' : realisasiParsed ? 'Ganti File Realisasi' : 'Pilih File Realisasi'}
                </button>
              </div>
            </div>

            {computedBatch && (
              <div className="rounded-xl border border-[#005EA8]/25 bg-[#005EA8]/[0.03] p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-slate-900 text-sm">
                      Hasil Pencocokan Lokal ({computedBatch.summary.tanggalMin || '-'} s/d {computedBatch.summary.tanggalMaks || '-'})
                    </p>
                    <p className="text-slate-600 tabular-nums mt-0.5">
                      Dari <strong>{computedBatch.summary.rawRowCount}</strong> baris mentah → hanya{' '}
                      <strong className="text-[#005EA8]">{computedBatch.results.length}</strong> baris hasil unit tayang yang disimpan.{' '}
                      Normal: <strong className="text-emerald-700">{computedBatch.summary.normal}</strong> · Rute Berbeda:{' '}
                      <strong className="text-amber-800">{computedBatch.summary.ruteBerbeda}</strong> · Hanya Realisasi:{' '}
                      <strong className="text-sky-800">{computedBatch.summary.hanyaRealisasi}</strong> · Tidak Muncul:{' '}
                      <strong className="text-rose-700">{computedBatch.summary.tidakMuncul}</strong>
                      {computedBatch.summary.skippedLocked > 0 && ` · Terkunci (tetap): ${computedBatch.summary.skippedLocked}`}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={savingBatch}
                      onClick={() => {
                        setDispatchParsed(null);
                        setRealisasiParsed(null);
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 min-h-[38px]"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={savingBatch}
                      onClick={() => void handleSaveComputedResults()}
                      className="rounded-lg bg-[#005EA8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0B3A6E] disabled:opacity-50 min-h-[38px]"
                    >
                      {savingBatch ? 'Menyimpan Hasil...' : `Simpan ${computedBatch.results.length} Hasil Verifikasi`}
                    </button>
                  </div>
                </div>

                {dispatchParsed?.hasJenisDo && (
                  <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer pt-2 border-t border-[#005EA8]/15">
                    <input
                      type="checkbox"
                      checked={filterOnlyOperational}
                      onChange={(e) => setFilterOnlyOperational(e.target.checked)}
                      className="rounded border-slate-300 text-[#005EA8]"
                    />
                    <span>
                      Hanya hitung perjalanan operasional (<strong>Reguler / BKO</strong> atau ada Kode Trip) — mengabaikan{' '}
                      <span className="tabular-nums font-semibold">{dispatchParsed.nonOperasionalCount}</span> baris non-operasional
                    </span>
                  </label>
                )}

                {computedBatch.results.length > 0 ? (
                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                    <table className="w-full text-[11px] text-left">
                      <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-1.5">Tanggal</th>
                          <th className="px-3 py-1.5">No. Body / Brand</th>
                          <th className="px-3 py-1.5">Rute Order</th>
                          <th className="px-3 py-1.5">Sumber</th>
                          <th className="px-3 py-1.5 text-right">Trip</th>
                          <th className="px-3 py-1.5">Hasil / Anomali</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {computedBatch.results.slice(0, 10).map((row, idx) => (
                          <tr key={idx}>
                            <td className="px-3 py-1.5 tabular-nums">{row.tanggal}</td>
                            <td className="px-3 py-1.5">
                              <span className="font-mono font-bold text-[#0F4880]">{row.nomor_body}</span>
                              <span className="text-slate-500"> · {row.brand}</span>
                            </td>
                            <td className="px-3 py-1.5 font-semibold text-slate-700">{row.rute_order}</td>
                            <td className="px-3 py-1.5 text-slate-600">{row.sumber}</td>
                            <td className="px-3 py-1.5 text-right tabular-nums">{row.jumlah_trip}</td>
                            <td
                              className={`px-3 py-1.5 font-semibold ${
                                row.anomali === 'NORMAL'
                                  ? 'text-emerald-700'
                                  : row.anomali === 'TIDAK_MUNCUL'
                                    ? 'text-rose-700'
                                    : 'text-amber-800'
                              }`}
                            >
                              {formatAnomaliText(row.anomali, row.rute_lain)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {computedBatch.results.length > 10 && (
                      <p className="px-3 py-1.5 text-[11px] text-slate-500 border-t border-slate-100">
                        Menampilkan 10 dari {computedBatch.results.length} hasil pencocokan.
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
                    Tidak ada unit media aktif yang jadwal tayangnya beririsan dengan rentang tanggal file ({computedBatch.summary.tanggalMin || '-'} s/d {computedBatch.summary.tanggalMaks || '-'}). Log unggahan tetap dapat disimpan bila diperlukan, atau periksa tanggal mulai tayang unit setelah persetujuan BA.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Statistik singkat hasil verifikasi */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Hasil Tayang Harian', val: tayangList.length },
              { label: 'Terverifikasi', val: verifiedTotalCount },
              { label: 'Temuan Anomali', val: anomaliTotalCount },
              { label: 'Data Terakhir', val: data.lastUploadDate ? formatTanggalID(data.lastUploadDate) : 'Belum ada', isText: true },
            ].map((s) => (
              <div key={s.label} className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
                <p className="text-xs text-slate-500">{s.label}</p>
                <p className={`mt-1 font-bold text-slate-900 tabular-nums ${s.isText ? 'text-sm leading-7' : 'text-xl'}`}>
                  {s.val}
                </p>
              </div>
            ))}
          </div>

          {/* Riwayat Unggahan */}
          <div className="rounded-xl border border-slate-200 bg-white card-accent-blue overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900">Riwayat Unggahan ({unggahanList.length})</h3>
            </div>
            {unggahanList.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-500">
                Belum ada file Dispatch atau Realisasi yang diunggah. Unduh templat di atas untuk mulai mencoba.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5">Jenis</th>
                      <th className="px-4 py-2.5">Nama File</th>
                      <th className="px-4 py-2.5">Rentang Tanggal</th>
                      <th className="px-4 py-2.5 text-right">Asli</th>
                      <th className="px-4 py-2.5 text-right">Disimpan</th>
                      <th className="px-4 py-2.5">Waktu Unggah</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {unggahanList.map((u) => (
                      <tr key={u.id}>
                        <td className="px-4 py-2.5 font-semibold text-[#0B3A6E]">{u.jenis}</td>
                        <td className="px-4 py-2.5 text-slate-900">{u.nama_file}</td>
                        <td className="px-4 py-2.5 tabular-nums text-slate-600">
                          {u.tanggal_min || '-'} s/d {u.tanggal_maks || '-'}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{u.baris_asli}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-emerald-700">{u.baris_disimpan}</td>
                        <td className="px-4 py-2.5 tabular-nums text-slate-500">{formatTanggalID(u.created_at, true)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: VERIFIKASI HARIAN */}
      {tab === 'verifikasi' && (
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-slate-100 p-1">
                {(['DRAFT', 'TERVERIFIKASI', 'DITAHAN', 'SEMUA'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium min-h-[34px] ${
                      statusFilter === st ? 'bg-white text-[#0B3A6E] shadow-xs font-semibold' : 'text-slate-600'
                    }`}
                  >
                    {st === 'SEMUA' ? 'Semua' : st}
                  </button>
                ))}
              </div>
              <SearchableSelect
                value={anomaliFilter}
                onChange={(e) => setAnomaliFilter(e.target.value as 'SEMUA' | TayangAnomali)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs min-h-[38px]"
              >
                <option value="SEMUA">Semua Anomali</option>
                <option value="NORMAL">Normal</option>
                <option value="TIDAK_MUNCUL">Tidak Muncul</option>
                <option value="RUTE_BERBEDA">Rute Berbeda</option>
                <option value="HANYA_REALISASI">Hanya Realisasi</option>
              </SearchableSelect>
              <SearchableSelect
                value={operatorFilter}
                onChange={(e) => setOperatorFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs min-h-[38px]"
                aria-label="Filter Operator"
              >
                <option value="">Semua Operator</option>
                {activeOperators.map((o) => (
                  <option key={o.id} value={o.id}>{o.nama}</option>
                ))}
              </SearchableSelect>
              <div className="relative min-w-[200px]">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="search"
                  value={searchVerif}
                  onChange={(e) => setSearchVerif(e.target.value)}
                  placeholder="Cari body / operator / brand / tgl"
                  className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs min-h-[38px]"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={verifying || draftNormalCount === 0}
              onClick={() => void handleVerifyAllNormal()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 min-h-[40px] shrink-0"
            >
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              Setujui Semua Normal ({draftNormalCount})
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white card-accent-teal overflow-hidden">
            {filteredTayang.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                Belum ada baris tayang pada filter ini. Impor file Dispatch/Realisasi lalu klik <strong>Hitung Ulang Tayang</strong>.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5">Tanggal</th>
                      <th className="px-4 py-2.5">No. Body / Brand</th>
                      <th className="px-4 py-2.5">Operator</th>
                      <th className="px-4 py-2.5">Rute</th>
                      <th className="px-4 py-2.5">Sumber</th>
                      <th className="px-4 py-2.5 text-right">Trip</th>
                      <th className="px-4 py-2.5">Anomali</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTayang.slice(0, 150).map((row) => {
                      const um = umMap.get(row.unit_media_id);
                      const bo = um ? boMap.get(um.baris_order_id) : undefined;
                      const busRec = um ? armadaMap.get(um.armada_id) : undefined;
                      const bus = busRec?.nomor_body || '-';
                      const opId = busRec?.operator_id || bo?.operator_id || '';
                      const opNama = opId ? operatorMap.get(opId) || '-' : '-';
                      const rt = bo ? ruteMap.get(bo.rute_id)?.kode_rute || '-' : '-';
                      return (
                        <tr key={row.id}>
                          <td className="px-4 py-2.5 tabular-nums font-medium text-slate-900">{row.tanggal}</td>
                          <td className="px-4 py-2.5">
                            <span className="font-mono font-bold text-[#0F4880]">{bus}</span>
                            <span className="block text-[11px] text-slate-500">{bo?.brand || '-'}</span>
                          </td>
                          <td className="px-4 py-2.5 text-slate-700 font-medium">{opNama}</td>
                          <td className="px-4 py-2.5 text-slate-700">
                            {rt}
                            {row.rute_lain && (
                              <span className="block text-[11px] text-amber-700">Lain: {row.rute_lain}</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-slate-600">{row.sumber}</td>
                          <td className="px-4 py-2.5 text-right tabular-nums">{row.jumlah_trip}</td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`font-semibold ${
                                row.anomali === 'NORMAL'
                                  ? 'text-emerald-700'
                                  : row.anomali === 'TIDAK_MUNCUL'
                                    ? 'text-red-700'
                                    : 'text-amber-800'
                              }`}
                            >
                              {formatAnomaliText(row.anomali, row.rute_lain)}
                            </span>
                          </td>
                          <td className="px-4 py-2.5">
                            <span className="font-semibold text-slate-800">{row.status}</span>
                            {row.status === 'DITAHAN' && row.alasan_id && (
                              <span className="block text-[11px] text-red-700">
                                {alasanMap.get(row.alasan_id) || row.alasan_id}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {row.status === 'DRAFT' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handleVerifyOne(row.id)}
                                    className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 min-h-[30px]"
                                  >
                                    <CheckCircle2 className="h-3 w-3" /> Setujui
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setHoldTarget(row);
                                      setHoldAlasan('');
                                      setHoldNote('');
                                    }}
                                    className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-800 hover:bg-red-100 min-h-[30px]"
                                  >
                                    <PauseCircle className="h-3 w-3" /> Tahan
                                  </button>
                                </>
                              )}
                              {row.status === 'DITAHAN' && (
                                <button
                                  type="button"
                                  onClick={() => void handleUnhold(row.id)}
                                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 min-h-[30px]"
                                >
                                  <RotateCcw className="h-3 w-3" /> Kembalikan
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: MATRIKS HARIAN */}
      {tab === 'matriks' && (
        <MatriksHarianPanel data={data} onNotify={onNotify} />
      )}

      {/* TAB 4: MONITORING & KEPUTUSAN */}
      {tab === 'monitoring' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-600">
              Ambang peringatan aktif: <strong>{ambang}%</strong> dari target tayang. Setiap keputusan Perpanjang, Ganti Iklan, Ganti Bus, atau Stop wajib mencantumkan alasan.
            </p>
            <div className="relative min-w-[220px]">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={searchMon}
                onChange={(e) => setSearchMon(e.target.value)}
                placeholder="Cari nomor body, brand, order..."
                className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs min-h-[38px]"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
            {filteredMonitoring.map((item) => {
              const canDecide = ['AKTIF', 'MENUNGGU_KEPUTUSAN', 'MENUNGGU_PELEPASAN'].includes(item.unit.status);
              return (
                <div key={item.unit.id} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="font-mono text-sm font-bold text-[#0F4880]">{item.nomorBody}</span>
                      <span className="text-xs font-semibold text-slate-700">· {item.mediaNama}</span>
                      <span className="text-xs text-slate-400">·</span>
                      <span className={`text-xs font-semibold ${item.unit.status === 'MENUNGGU_KEPUTUSAN' ? 'text-[#F47920]' : 'text-slate-700'}`}>
                        {UNIT_STATUS_LABEL[item.unit.status]}
                      </span>
                      {(item.isNearTarget || item.isOverdue) && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800">
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                          {item.isOverdue ? 'Lewat Tgl Akhir' : `≥ ${ambang}% Target`}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-800">
                      {item.brand} <span className="text-xs text-slate-500">· {item.noOrder} · {item.agencyNama} · Rute {item.ruteLabel}</span>
                    </p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 tabular-nums">
                      <span>Terverifikasi: <strong className="text-slate-900">{item.verifiedDays}</strong>{item.target ? ` / ${item.target} hari` : ' hari'}</span>
                      <span>Draft: {item.draftDays}</span>
                      <span>Ditahan: {item.heldDays}</span>
                      <span>Anomali: <strong className={item.anomaliDays > 0 ? 'text-amber-700' : 'text-slate-700'}>{item.anomaliDays}</strong></span>
                      <span>Mulai: {item.unit.tanggal_mulai_tayang ? formatTanggalID(item.unit.tanggal_mulai_tayang) : '-'}</span>
                    </div>
                    {item.target && (
                      <div className="w-full max-w-md h-2 rounded-full bg-slate-100 overflow-hidden mt-1">
                        <div
                          className={`h-full rounded-full ${item.percent >= 100 ? 'bg-emerald-600' : item.isNearTarget ? 'bg-[#F47920]' : 'bg-[#005EA8]'}`}
                          style={{ width: `${item.percent}%` }}
                        />
                      </div>
                    )}
                  </div>

                  {canDecide && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setExtendTarget(item);
                          setExtendTambahan('5');
                          setExtendAlasan('');
                          setExtendNote('');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#005EA8] bg-white px-3 py-1.5 text-xs font-semibold text-[#005EA8] hover:bg-[#005EA8]/5 min-h-[38px]"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        Perpanjang
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBrandTarget(item);
                          setBrandBaru('');
                          setBrandTargetTayang(item.target ? String(item.target) : '');
                          setBrandTanggal(todayWIB());
                          setBrandBuatTugas(true);
                          setBrandDepoId('');
                          setBrandPetugasId('');
                          setBrandAlasan('');
                          setBrandNote('');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-100 min-h-[38px]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Ganti Iklan
                      </button>
                      {['AKTIF', 'MENUNGGU_KEPUTUSAN'].includes(item.unit.status) && (
                        <button
                          type="button"
                          onClick={() => {
                            setReplaceTarget(item);
                            setReplaceArmadaId('');
                            setReplaceTanggal(todayWIB());
                            setReplaceAlasan('');
                            setReplaceDepoId('');
                            setReplaceNote('');
                            setReplaceBuatTugas(true);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 min-h-[38px]"
                        >
                          <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                          Ganti Bus
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setStopTarget(item);
                          setStopTanggal(todayWIB());
                          setStopAlasan('');
                          setStopNote('');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100 min-h-[38px]"
                      >
                        <Square className="h-3 w-3" aria-hidden="true" />
                        Stop
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            {filteredMonitoring.length === 0 && (
              <p className="p-8 text-center text-sm text-slate-500">Tidak ada unit media aktif pada filter ini.</p>
            )}
          </div>
        </div>
      )}

      {/* Modal Tahan Tayang */}
      {holdTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 modal-safe-pad">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Tahan Tayang — {holdTarget.tanggal}</h3>
              <button type="button" onClick={() => setHoldTarget(null)} className="p-1 text-slate-500"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleConfirmHold} className="p-5 space-y-4">
              {holdTarget.anomali !== 'NORMAL' && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <strong>Anomali:</strong> {formatAnomaliText(holdTarget.anomali, holdTarget.rute_lain)}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">Alasan Tahan Tayang (Wajib)</label>
                <SearchableSelect required value={holdAlasan} onChange={(e) => setHoldAlasan(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]">
                  <option value="">Pilih alasan...</option>
                  {alasanByKat('TAHAN_TAYANG').map((a) => <option key={a.id} value={a.id}>{a.nama}</option>)}
                </SearchableSelect>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">Catatan</label>
                <textarea rows={2} value={holdNote} onChange={(e) => setHoldNote(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Keterangan tambahan..." />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setHoldTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs min-h-[38px]">Batal</button>
                <button type="submit" disabled={savingDecision || !holdAlasan} className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 min-h-[38px]">Tahan Tayang</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Perpanjang */}
      {extendTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 modal-safe-pad">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Perpanjang Tayang — {extendTarget.nomorBody}</h3>
              <button type="button" onClick={() => setExtendTarget(null)} className="p-1 text-slate-500"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleConfirmExtend} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">Tambahan Hari Target Tayang</label>
                <input required type="number" min={1} value={extendTambahan} onChange={(e) => setExtendTambahan(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">Alasan Perpanjangan (Wajib)</label>
                <SearchableSelect required value={extendAlasan} onChange={(e) => setExtendAlasan(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]">
                  <option value="">Pilih alasan...</option>
                  {alasanByKat('PERPANJANG').map((a) => <option key={a.id} value={a.id}>{a.nama}</option>)}
                </SearchableSelect>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">Catatan</label>
                <textarea rows={2} value={extendNote} onChange={(e) => setExtendNote(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setExtendTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs min-h-[38px]">Batal</button>
                <button type="submit" disabled={savingDecision || !extendAlasan} className="rounded-lg bg-[#005EA8] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 min-h-[38px]">Simpan Perpanjangan</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Stop */}
      {stopTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 modal-safe-pad">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Stop Tayang — {stopTarget.nomorBody}</h3>
              <button type="button" onClick={() => setStopTarget(null)} className="p-1 text-slate-500"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleConfirmStop} className="p-5 space-y-4">
              <p className="text-xs text-slate-600">Status unit akan diubah menjadi <strong>DIJADWALKAN_LEPAS</strong> dan perhitungan tayang berhenti pada tanggal berikut.</p>
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">Tanggal Akhir Hitung</label>
                <input required type="date" value={stopTanggal} onChange={(e) => setStopTanggal(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">Alasan Penghentian (Wajib)</label>
                <SearchableSelect required value={stopAlasan} onChange={(e) => setStopAlasan(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]">
                  <option value="">Pilih alasan...</option>
                  {alasanByKat('STOP').map((a) => <option key={a.id} value={a.id}>{a.nama}</option>)}
                </SearchableSelect>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">Catatan</label>
                <textarea rows={2} value={stopNote} onChange={(e) => setStopNote(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setStopTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs min-h-[38px]">Batal</button>
                <button type="submit" disabled={savingDecision || !stopAlasan} className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 min-h-[38px]">Konfirmasi Stop</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Ganti Bus Aktif */}
      {replaceTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 modal-safe-pad">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Ganti Bus Aktif — {replaceTarget.nomorBody}</h3>
              <button type="button" onClick={() => setReplaceTarget(null)} className="p-1 text-slate-500"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleConfirmReplace} className="p-5 space-y-4">
              <p className="text-xs text-slate-600">
                Unit lama akan ditandai <strong>DIGANTI</strong>, lalu dibuat unit baru yang mewarisi sisa target tayang ({replaceTarget.target ? Math.max(1, replaceTarget.target - replaceTarget.verifiedDays) : 'periode'} hari).
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">Nomor Body Pengganti</label>
                <SearchableSelect required value={replaceArmadaId} onChange={(e) => setReplaceArmadaId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]">
                  <option value="">Pilih nomor body...</option>
                  {replacementCandidates.map((a) => <option key={a.id} value={a.id}>{a.nomor_body}</option>)}
                </SearchableSelect>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">Tgl Penggantian</label>
                  <input required type="date" value={replaceTanggal} onChange={(e) => setReplaceTanggal(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs min-h-[40px]" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">Depo / Pool</label>
                  <SearchableSelect required={replaceBuatTugas} value={replaceDepoId} onChange={(e) => setReplaceDepoId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs min-h-[40px]">
                    <option value="">Pilih Depo / Pool...</option>
                    {master.DepoPool.filter((d) => d.aktif).map((d) => <option key={d.id} value={d.id}>{d.nama}</option>)}
                  </SearchableSelect>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input type="checkbox" checked={replaceBuatTugas} onChange={(e) => setReplaceBuatTugas(e.target.checked)} className="rounded border-slate-300" />
                Buat otomatis tugas pemasangan (terbuka untuk semua petugas)
              </label>
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">Alasan Penggantian (Wajib)</label>
                <SearchableSelect required value={replaceAlasan} onChange={(e) => setReplaceAlasan(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]">
                  <option value="">Pilih alasan...</option>
                  {alasanByKat('GANTI_BUS').map((a) => <option key={a.id} value={a.id}>{a.nama}</option>)}
                </SearchableSelect>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">Catatan</label>
                <textarea rows={2} value={replaceNote} onChange={(e) => setReplaceNote(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setReplaceTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs min-h-[38px]">Batal</button>
                <button type="submit" disabled={savingDecision || !replaceArmadaId || !replaceAlasan} className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50 min-h-[38px]">Ganti Bus Aktif</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Ganti Iklan (Copot-Pasang Berpasangan dalam Kontrak Sama) */}
      {brandTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 modal-safe-pad">
          <div className="w-full max-w-md max-h-[92dvh] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold text-slate-900">
                Ganti Iklan (Copot-Pasang) — {brandTarget.nomorBody}
              </h3>
              <button
                type="button"
                onClick={() => setBrandTarget(null)}
                className="p-1 text-slate-500"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmReplaceBrand} className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="rounded-lg border border-teal-200 bg-teal-50/70 p-3 text-xs text-teal-950 space-y-1">
                <p>
                  <strong>Kontrak:</strong> <span className="font-mono">{brandTarget.noOrder}</span> ({brandTarget.agencyNama})
                </p>
                <p>
                  <strong>Iklan Lama:</strong> {brandTarget.brand} · {brandTarget.mediaNama}
                </p>
                {brandTargetBo && (
                  <p>
                    <strong>Periode Tetap:</strong> {formatTanggalID(brandTargetBo.tanggal_awal)} s.d.{' '}
                    {formatTanggalID(brandTargetBo.tanggal_akhir)}
                  </p>
                )}
                <p className="text-[11px] text-teal-900/90 pt-0.5">
                  Iklan lama otomatis ditandai <strong>DIJADWALKAN_LEPAS</strong>, iklan baru dibuat di kontrak yang sama dengan <strong>target tayang dimulai baru dari 0</strong>, dan 2 tugas berpasangan (<strong>Pelepasan + Pemasangan</strong>) dijadwalkan sekaligus.
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  Nama Brand / Iklan Baru <span className="text-red-600">*</span>
                </label>
                <input
                  required
                  type="text"
                  value={brandBaru}
                  onChange={(e) => setBrandBaru(e.target.value)}
                  placeholder="Contoh: Brand Kampanye Q2"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">
                    Target Tayang Baru
                  </label>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={brandTargetTayang}
                    onChange={(e) => setBrandTargetTayang(e.target.value)}
                    placeholder="Kosong = periode"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums min-h-[40px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">
                    Tgl Copot-Pasang <span className="text-red-600">*</span>
                  </label>
                  <input
                    required
                    type="date"
                    value={brandTanggal}
                    onChange={(e) => setBrandTanggal(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs min-h-[40px]"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={brandBuatTugas}
                  onChange={(e) => setBrandBuatTugas(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Buat otomatis 2 tugas berpasangan (Pelepasan &amp; Pemasangan)
              </label>
              {brandBuatTugas && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      Depo / Pool <span className="text-red-600">*</span>
                    </label>
                    <SearchableSelect
                      required
                      value={brandDepoId}
                      onChange={(e) => setBrandDepoId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs min-h-[40px]"
                    >
                      <option value="">Pilih Depo / Pool...</option>
                      {master.DepoPool.filter((d) => d.aktif).map((d) => (
                        <option key={d.id} value={d.id}>{d.nama}</option>
                      ))}
                    </SearchableSelect>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      Petugas (Opsional)
                    </label>
                    <SearchableSelect
                      value={brandPetugasId}
                      onChange={(e) => setBrandPetugasId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs min-h-[40px]"
                    >
                      <option value="">Semua Petugas</option>
                      {data.petugasList.map((p) => (
                        <option key={p.id} value={p.id}>{p.nama}</option>
                      ))}
                    </SearchableSelect>
                  </div>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  Alasan Ganti Iklan <span className="text-red-600">*</span>
                </label>
                <SearchableSelect
                  required
                  value={brandAlasan}
                  onChange={(e) => setBrandAlasan(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
                >
                  <option value="">Pilih alasan...</option>
                  {brandAlasanOptions.map((a) => (
                    <option key={a.id} value={a.id}>{a.nama}</option>
                  ))}
                </SearchableSelect>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">Catatan</label>
                <textarea
                  rows={2}
                  value={brandNote}
                  onChange={(e) => setBrandNote(e.target.value)}
                  placeholder="Keterangan pergantian materi / desain iklan..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setBrandTarget(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs min-h-[38px]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingDecision || !brandBaru.trim() || !brandAlasan || (brandBuatTugas && !brandDepoId)}
                  className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 min-h-[38px]"
                >
                  {savingDecision ? 'Menyimpan...' : 'Jadwalkan Copot-Pasang'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
