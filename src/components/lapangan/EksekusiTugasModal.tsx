import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  ImagePlus,
  Layers,
  Lock,
  PenTool,
  Plus,
  Trash2,
  Unlock,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  BeritaAcaraRecord,
  BootstrapData,
  ChecklistKerusakanItem,
  ChecklistNoteItem,
  FotoKategori,
  FotoRecord,
  OrderRecord,
  Tugas,
  UnitMedia,
} from '../../types';
import { apiCall } from '../../lib/api';
import { generateBeritaAcaraPdf, URAIAN_MANUAL_ID } from '../../lib/baPdfGenerator';
import {
  deleteLocalPhoto,
  enqueueUpload,
  getLocalPhotosByTugas,
  listUploadQueue,
  loadFieldDraft,
  saveFieldDraft,
  saveLocalPhoto,
  updateUploadQueueItem,
  type LocalPhotoItem,
} from '../../lib/db';
import { generateCollagePhoto, processFieldPhoto } from '../../lib/imageProcessor';
import { processUploadQueue } from '../../lib/offlineQueue';
import { formatTanggalID, generateId } from '../../lib/utils';
import { todayWIB } from '../../lib/availability';
import { SignaturePad } from './SignaturePad';
import { SearchableSelect } from '../SearchableSelect';

interface EksekusiTugasModalProps {
  data: BootstrapData;
  tugas: Tugas;
  onClose: () => void;
  onTugasUpdated: (tugas: Tugas, extra?: { unitMedia?: UnitMedia[] }) => void;
  onFotoAdded: (foto: FotoRecord) => void;
  onBASubmitted: (res: { beritaAcara: BeritaAcaraRecord; tugas: Tugas; unitMedia?: UnitMedia[]; order?: OrderRecord | null }) => void;
  onQueueChanged: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

type WizardStep = 1 | 2 | 3 | 4;

interface PhotoSlotTarget {
  kategori: FotoKategori;
  sisi: string;
  label: string;
}

function getConditionBucketIndex(sisi: string, sides: [string, string, string]): 0 | 1 | 2 {
  const low = String(sisi || '').toLowerCase();
  if (low.includes('#2') || low.includes('kondisi 2') || low.includes('foto 2')) return 1;
  if (low.includes('#3') || low.includes('kondisi 3') || low.includes('foto 3')) return 2;
  if (low.includes('#1') || low.includes('kondisi 1') || low.includes('foto 1')) return 0;
  if (low.includes(sides[1].toLowerCase()) || low.includes('belakang') || low.includes('blk')) return 1;
  if (low.includes(sides[2].toLowerCase()) || low.includes('kiri')) return 2;
  if (low.includes(sides[0].toLowerCase()) || low.includes('kanan')) return 0;
  return 0;
}

function buildSubmittedChecklistNotes(notes: ChecklistNoteItem[], uraianManual: string): ChecklistNoteItem[] {
  const cleaned = notes.filter((n) => n.id !== URAIAN_MANUAL_ID);
  const trimmed = uraianManual.trim();
  if (!trimmed) return cleaned;
  return [...cleaned, { id: URAIAN_MANUAL_ID, teks: trimmed, hasil: 'NA', catatan: '' }];
}

export const EksekusiTugasModal: React.FC<EksekusiTugasModalProps> = ({
  data,
  tugas,
  onClose,
  onTugasUpdated,
  onFotoAdded,
  onBASubmitted,
  onQueueChanged,
  onNotify,
}) => {
  const { user, master, orders, barisOrders, unitMedia, setelan, foto, beritaAcara } = data;
  const isPetugas = user.peran === 'PETUGAS';

  const bo = useMemo(() => barisOrders.find((b) => b.id === tugas.baris_order_id), [barisOrders, tugas.baris_order_id]);
  const order = useMemo(() => (bo ? orders.find((o) => o.id === bo.order_id) : undefined), [orders, bo]);
  const armada = useMemo(() => master.Armada.find((a) => a.id === tugas.armada_id), [master.Armada, tugas.armada_id]);
  const tipeBus = useMemo(() => (armada ? master.TipeBus.find((t) => t.id === armada.tipe_bus_id) : undefined), [master.TipeBus, armada]);
  const operator = useMemo(() => (armada ? master.Operator.find((o) => o.id === armada.operator_id) : undefined), [master.Operator, armada]);
  const rute = useMemo(() => (bo ? master.Rute.find((r) => r.id === bo.rute_id) : undefined), [master.Rute, bo]);
  const agency = useMemo(() => (order ? master.Agency.find((a) => a.id === order.agency_id) : undefined), [master.Agency, order]);
  const depoNama = useMemo(
    () => master.DepoPool.find((d) => d.id === tugas.depo_pool_id)?.nama || 'Depo',
    [master.DepoPool, tugas.depo_pool_id]
  );

  const relatedMedia = useMemo(() => {
    const ids = new Set(
      unitMedia
        .filter((u) => u.aktif && u.baris_order_id === tugas.baris_order_id && u.armada_id === tugas.armada_id)
        .map((u) => u.media_id)
    );
    return master.Media.filter((m) => ids.has(m.id));
  }, [unitMedia, tugas, master.Media]);

  const isFullBody = relatedMedia.some((m) => m.kategori === 'FULL_BODY');
  const mediaLabel = relatedMedia.map((m) => m.nama).join(', ') || '-';

  const setelanVal = (kunci: string, fallback: string) =>
    setelan.find((s) => s.kunci === kunci)?.nilai || fallback;

  const daftarSisi = useMemo(
    () =>
      setelanVal('daftar_sisi', 'Kanan; Belakang; Kiri')
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [setelan]
  );

  const catatanStandar = useMemo(
    () =>
      setelanVal('catatan_standar', '')
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [setelan]
  );

  const fotoTargetKb = Number(setelanVal('foto_maks_kb', '400')) || 400;
  const fotoHardMaxKb = Number(setelanVal('foto_batas_keras_kb', '1000')) || 1000;
  const pdfTargetKb = Number(setelanVal('pdf_target_kb', '750')) || 750;

  const existingBA = useMemo(
    () => beritaAcara.find((b) => b.aktif && b.tugas_id === tugas.id) || null,
    [beritaAcara, tugas.id]
  );
  const existingServerPhotos = useMemo(
    () => foto.filter((f) => f.aktif && f.tugas_id === tugas.id),
    [foto, tugas.id]
  );

  const alasanRevisiList = useMemo(
    () => master.AlasanPerubahan.filter((a) => a.aktif && (a.kategori === 'REVISI_BA' || a.kategori === 'LAINNYA')),
    [master.AlasanPerubahan]
  );

  const [step, setStep] = useState<WizardStep>(1);
  const [loadedDraft, setLoadedDraft] = useState(false);

  // Foto state
  const [customAreaLabel, setCustomAreaLabel] = useState<string>(mediaLabel && mediaLabel !== '-' ? mediaLabel : 'Interior');
  const [localPhotos, setLocalPhotos] = useState<LocalPhotoItem[]>([]);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [processingSlotKey, setProcessingSlotKey] = useState<string>('');
  const [creatingCollage, setCreatingCollage] = useState(false);
  const pendingTargetRef = useRef<PhotoSlotTarget | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  // Draft metadata, checklist, uraian manual & NOTE manual
  const [waktuMulai, setWaktuMulai] = useState<string>(new Date().toISOString());
  const [waktuSelesai, setWaktuSelesai] = useState<string>('');
  const [checklistKerusakan, setChecklistKerusakan] = useState<ChecklistKerusakanItem[]>([]);
  const [dmgSisi, setDmgSisi] = useState<string>(isFullBody ? daftarSisi[0] || 'Kanan' : 'Area Pemasangan');
  const [dmgJenis, setDmgJenis] = useState<string>(master.JenisKerusakan.find((j) => j.aktif)?.nama || 'Cat baret');
  const [dmgKet, setDmgKet] = useState<string>('');
  const [checklistNote, setChecklistNote] = useState<ChecklistNoteItem[]>([]);
  const [uraianManual, setUraianManual] = useState<string>('');
  const [customNoteText, setCustomNoteText] = useState<string>('');

  // Signatures (PIC di order sekarang adalah Sales, jadi default penanda tangan Mitra diambil dari Master Agency)
  const [namaMitra, setNamaMitra] = useState<string>(agency?.pic || '');
  const [bidangMitra, setBidangMitra] = useState<string>(agency?.nama || 'Mitra / Agency');
  const [namaK3, setNamaK3] = useState<string>('');
  const [nikK3, setNikK3] = useState<string>('');
  const [ttdPetugas, setTtdPetugas] = useState<string>('');
  const [ttdMitra, setTtdMitra] = useState<string>('');
  const [ttdK3, setTtdK3] = useState<string>('');
  const [ttdLocked, setTtdLocked] = useState<boolean>(false);

  // Unlock modal
  const [showUnlock, setShowUnlock] = useState(false);
  const [unlockAlasan, setUnlockAlasan] = useState('');
  const [unlockNote, setUnlockNote] = useState('');

  // PDF preview & submit
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string>('');
  const [pdfSizeKb, setPdfSizeKb] = useState<number>(0);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Muat draft lokal & foto lokal dari IndexedDB
  useEffect(() => {
    let active = true;
    const init = async () => {
      const [draft, savedPhotos] = await Promise.all([
        loadFieldDraft(tugas.id),
        getLocalPhotosByTugas(tugas.id),
      ]);
      if (!active) return;

      const defaultNotes: ChecklistNoteItem[] = [...master.ChecklistNote]
        .filter((c) => c.aktif)
        .sort((a, b) => a.urutan - b.urutan)
        .map((c) => ({ id: c.id, teks: c.teks, hasil: 'YA', catatan: '' }));

      if (draft) {
        const draftNotes = draft.checklist_note || [];
        const embeddedUraian = draftNotes.find((n) => n.id === URAIAN_MANUAL_ID)?.teks || '';
        const editableNotes = draftNotes.filter((n) => n.id !== URAIAN_MANUAL_ID);
        setWaktuMulai(draft.waktu_mulai || new Date().toISOString());
        setWaktuSelesai(draft.waktu_selesai || '');
        setChecklistKerusakan(draft.checklist_kerusakan || []);
        setChecklistNote(editableNotes.length ? editableNotes : defaultNotes);
        setUraianManual(draft.uraian_manual ?? embeddedUraian);
        setNamaMitra(draft.nama_mitra || agency?.pic || '');
        setBidangMitra(draft.bidang_mitra || agency?.nama || 'Mitra / Agency');
        setNamaK3(draft.nama_k3 || '');
        setNikK3(draft.nik_k3 || '');
        setTtdPetugas(draft.ttd_petugas || '');
        setTtdMitra(draft.ttd_mitra || '');
        setTtdK3(draft.ttd_k3 || '');
        setTtdLocked(Boolean(draft.ttd_locked));
      } else if (existingBA) {
        const existingNotes = existingBA.checklist_note || [];
        const embeddedUraian = existingNotes.find((n) => n.id === URAIAN_MANUAL_ID)?.teks || '';
        const editableNotes = existingNotes.filter((n) => n.id !== URAIAN_MANUAL_ID);
        setWaktuMulai(existingBA.waktu_mulai || new Date().toISOString());
        setWaktuSelesai(existingBA.waktu_selesai || '');
        setChecklistKerusakan(existingBA.checklist_kerusakan || []);
        setChecklistNote(editableNotes.length ? editableNotes : defaultNotes);
        setUraianManual(embeddedUraian);
        setNamaMitra(existingBA.nama_mitra || agency?.pic || '');
        setBidangMitra(existingBA.bidang_mitra || agency?.nama || '');
        setNamaK3(existingBA.nama_k3 || '');
        setNikK3(existingBA.nik_k3 || '');
        setTtdPetugas(existingBA.ttd_petugas_url || '');
        setTtdMitra(existingBA.ttd_mitra_url || '');
        setTtdK3(existingBA.ttd_k3_url || '');
        // Jika perlu revisi, biarkan terbuka untuk perbaikan
        setTtdLocked(existingBA.status === 'BA_DIKIRIM' || existingBA.status === 'DISETUJUI');
      } else {
        setChecklistNote(defaultNotes);
        setUraianManual('');
      }

      setLocalPhotos(savedPhotos);
      setLoadedDraft(true);
    };
    void init();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tugas.id]);

  // Auto-save draft ke IndexedDB setiap ada perubahan
  useEffect(() => {
    if (!loadedDraft) return;
    void saveFieldDraft({
      tugas_id: tugas.id,
      waktu_mulai: waktuMulai,
      waktu_selesai: waktuSelesai,
      depo_pool: depoNama,
      checklist_kerusakan: checklistKerusakan,
      checklist_note: checklistNote,
      uraian_manual: uraianManual,
      nama_mitra: namaMitra,
      bidang_mitra: bidangMitra,
      nama_k3: namaK3,
      nik_k3: nikK3,
      ttd_petugas: ttdPetugas,
      ttd_mitra: ttdMitra,
      ttd_k3: ttdK3,
      ttd_locked: ttdLocked,
      updated_at: new Date().toISOString(),
    });
  }, [
    loadedDraft,
    tugas.id,
    waktuMulai,
    waktuSelesai,
    depoNama,
    checklistKerusakan,
    checklistNote,
    uraianManual,
    namaMitra,
    bidangMitra,
    namaK3,
    nikK3,
    ttdPetugas,
    ttdMitra,
    ttdK3,
    ttdLocked,
  ]);

  // Ubah status tugas ke BERLANGSUNG bila baru dimulai
  const ensureStarted = async () => {
    if (tugas.status === 'DIJADWALKAN' || tugas.status === 'PERLU_REVISI') {
      if (navigator.onLine) {
        const res = await apiCall<Tugas>('startTugas', { tugas_id: tugas.id });
        if (res.ok && res.data) {
          onTugasUpdated(res.data);
        }
      }
    }
  };

  const threeSides: [string, string, string] = useMemo(
    () => [daftarSisi[0] || 'Kanan', daftarSisi[1] || 'Belakang', daftarSisi[2] || 'Kiri'],
    [daftarSisi]
  );

  const openSlotPicker = (source: 'camera' | 'gallery', target: PhotoSlotTarget) => {
    if (ttdLocked) {
      onNotify('error', 'Checklist & foto terkunci setelah tanda tangan pertama. Gunakan tombol Buka Kunci (Revisi).');
      return;
    }
    if (source === 'camera' && !isPetugas) {
      onNotify('error', 'Penggunaan kamera langsung hanya tersedia pada sesi Petugas Lapangan.');
      return;
    }
    pendingTargetRef.current = target;
    if (source === 'camera') cameraInputRef.current?.click();
    else galleryInputRef.current?.click();
  };

  const handlePhotoFile = async (file: File | null | undefined) => {
    if (!file) return;
    if (ttdLocked) {
      onNotify('error', 'Checklist & foto terkunci setelah tanda tangan pertama. Gunakan tombol Buka Kunci (Revisi).');
      return;
    }
    const target = pendingTargetRef.current || {
      kategori: 'SEBELUM' as FotoKategori,
      sisi: isFullBody ? threeSides[0] : customAreaLabel.trim() || 'Umum',
      label: 'Before',
    };
    const slotKey = `${target.kategori}::${target.sisi}`;
    setProcessingPhoto(true);
    setProcessingSlotKey(slotKey);
    try {
      await ensureStarted();
      const takenAt = new Date().toISOString();
      const sisiFinal = target.sisi.trim() || 'Umum';
      const result = await processFieldPhoto(
        file,
        {
          line1: `${armada?.nomor_body || '-'} · ${bo?.brand || '-'} · ${order?.no_order || '-'}`,
          line2: `${target.kategori} · ${sisiFinal}`,
          line3: formatTanggalID(takenAt, true),
          line4: `${depoNama} · ${user.nama}`,
        },
        fotoTargetKb,
        fotoHardMaxKb
      );

      const clientId = generateId();
      const localItem: LocalPhotoItem = {
        client_id: clientId,
        tugas_id: tugas.id,
        kategori: target.kategori,
        sisi: sisiFinal,
        waktu_ambil: takenAt,
        depo_pool: depoNama,
        stamped_data_url: result.stampedDataUrl,
        unstamped_data_url: result.unstampedDataUrl,
        ukuran_kb: result.sizeKb,
        created_at: takenAt,
      };
      await saveLocalPhoto(localItem);
      setLocalPhotos((prev) => [...prev, localItem]);

      const filename = `${(order?.no_order || 'ORDER').replace(/[^A-Za-z0-9-]/g, '')}_${armada?.nomor_body_norm || 'BUS'}_${target.kategori}_${clientId.slice(0, 8)}.jpg`;
      await enqueueUpload({
        client_id: clientId,
        tugas_id: tugas.id,
        kind: 'FOTO',
        filename,
        action: 'uploadFoto',
        payload: {
          client_id: clientId,
          tugas_id: tugas.id,
          kategori: target.kategori,
          sisi: sisiFinal,
          waktu_ambil: takenAt,
          depo_pool: depoNama,
          ukuran_kb: result.sizeKb,
          data_base64: result.stampedDataUrl,
        },
        size_kb: result.sizeKb,
        status: 'MENUNGGU',
        created_at: takenAt,
        retries: 0,
      });
      onQueueChanged();

      if (navigator.onLine) {
        const sync = await processUploadQueue(clientId, {
          onFotoSynced: (f) => onFotoAdded(f),
        });
        onQueueChanged();
        if (sync.sent > 0) {
          onNotify('success', `Foto ${target.label} (${result.sizeKb} KB) tersimpan & masuk ke BA.`);
        } else {
          onNotify('info', `Foto ${target.label} tersimpan di perangkat (${result.sizeKb} KB) & masuk antrean.`);
        }
      } else {
        onNotify('info', `Offline: Foto ${target.label} (${result.sizeKb} KB) disimpan & masuk Antrean.`);
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memproses foto.');
    } finally {
      setProcessingPhoto(false);
      setProcessingSlotKey('');
      pendingTargetRef.current = null;
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (galleryInputRef.current) galleryInputRef.current.value = '';
    }
  };

  const handleRemapLocalPhoto = async (clientId: string, nextKategori: FotoKategori, nextSisi: string, nextLabel: string) => {
    if (ttdLocked) return;
    const found = localPhotos.find((p) => p.client_id === clientId);
    if (!found) return;
    const updated: LocalPhotoItem = { ...found, kategori: nextKategori, sisi: nextSisi };
    await saveLocalPhoto(updated);
    setLocalPhotos((prev) => prev.map((p) => (p.client_id === clientId ? updated : p)));
    setPdfPreviewUrl('');

    // Sinkronkan perubahan ke item antrean bila masih belum terkirim
    const queue = await listUploadQueue();
    const qItem = queue.find((q) => q.client_id === clientId && q.status !== 'SELESAI');
    if (qItem) {
      await updateUploadQueueItem({
        ...qItem,
        payload: { ...qItem.payload, kategori: nextKategori, sisi: nextSisi },
      });
    }
    onNotify('success', `Foto dipindahkan ke ${nextLabel}.`);
  };

  const handleAddManualNote = () => {
    if (ttdLocked) return;
    const text = customNoteText.trim();
    if (!text) return;
    setChecklistNote((prev) => [
      ...prev,
      { id: `manual-${generateId()}`, teks: text, hasil: 'YA', catatan: '' },
    ]);
    setCustomNoteText('');
  };

  // Gabungkan foto lokal dan foto server tanpa duplikasi client_id
  const allPhotosForPreview = useMemo(() => {
    const map = new Map<
      string,
      {
        client_id: string;
        kategori: FotoKategori;
        sisi: string;
        waktu_ambil: string;
        depo_pool: string;
        ukuran_kb: number;
        displayUrl: string;
        pdfUrl: string;
        isUnstamped: boolean;
        isLocal: boolean;
      }
    >();

    for (const sf of existingServerPhotos) {
      map.set(sf.client_id || sf.id, {
        client_id: sf.client_id || sf.id,
        kategori: sf.kategori,
        sisi: sf.sisi,
        waktu_ambil: sf.waktu_ambil,
        depo_pool: sf.depo_pool,
        ukuran_kb: sf.ukuran_kb,
        displayUrl: sf.url,
        pdfUrl: sf.url,
        isUnstamped: false,
        isLocal: false,
      });
    }

    for (const lp of localPhotos) {
      map.set(lp.client_id, {
        client_id: lp.client_id,
        kategori: lp.kategori,
        sisi: lp.sisi,
        waktu_ambil: lp.waktu_ambil,
        depo_pool: lp.depo_pool,
        ukuran_kb: lp.ukuran_kb,
        displayUrl: lp.stamped_data_url,
        pdfUrl: lp.stamped_data_url || lp.unstamped_data_url,
        isUnstamped: !lp.stamped_data_url,
        isLocal: true,
      });
    }

    return Array.from(map.values());
  }, [existingServerPhotos, localPhotos]);

  const handleGenerateCollage = async () => {
    const sources = allPhotosForPreview
      .filter((p) => p.kategori !== 'KOLASE' && p.displayUrl.startsWith('data:image/'))
      .map((p) => p.displayUrl);
    if (sources.length < 2) {
      onNotify('info', 'Ambil minimal 2 foto di perangkat ini untuk membuat kolase otomatis.');
      return;
    }
    setCreatingCollage(true);
    try {
      const col = await generateCollagePhoto(
        sources,
        `${tugas.jenis} · ${armada?.nomor_body || '-'}`,
        `${bo?.brand || '-'} · ${order?.no_order || '-'} · ${depoNama}`,
        fotoTargetKb
      );
      const clientId = generateId();
      const now = new Date().toISOString();
      const item: LocalPhotoItem = {
        client_id: clientId,
        tugas_id: tugas.id,
        kategori: 'KOLASE',
        sisi: 'Kolase Otomatis',
        waktu_ambil: now,
        depo_pool: depoNama,
        stamped_data_url: col.dataUrl,
        unstamped_data_url: col.dataUrl,
        ukuran_kb: col.sizeKb,
        created_at: now,
      };
      await saveLocalPhoto(item);
      setLocalPhotos((prev) => [...prev, item]);
      await enqueueUpload({
        client_id: clientId,
        tugas_id: tugas.id,
        kind: 'FOTO',
        filename: `${(order?.no_order || 'ORDER').replace(/[^A-Za-z0-9-]/g, '')}_${armada?.nomor_body_norm || 'BUS'}_KOLASE_${clientId.slice(0, 8)}.jpg`,
        action: 'uploadFoto',
        payload: {
          client_id: clientId,
          tugas_id: tugas.id,
          kategori: 'KOLASE',
          sisi: 'Kolase Otomatis',
          waktu_ambil: now,
          depo_pool: depoNama,
          ukuran_kb: col.sizeKb,
          data_base64: col.dataUrl,
        },
        size_kb: col.sizeKb,
        status: 'MENUNGGU',
        created_at: now,
        retries: 0,
      });
      onQueueChanged();
      if (navigator.onLine) {
        await processUploadQueue(clientId, { onFotoSynced: (f) => onFotoAdded(f) });
        onQueueChanged();
      }
      onNotify('success', `Kolase otomatis (${col.sizeKb} KB) berhasil dibuat.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal membuat kolase.');
    } finally {
      setCreatingCollage(false);
    }
  };

  const handleRemoveLocalPhoto = async (clientId: string) => {
    if (ttdLocked) return;
    await deleteLocalPhoto(clientId);
    setLocalPhotos((prev) => prev.filter((p) => p.client_id !== clientId));
  };

  const handleAddDamage = () => {
    if (ttdLocked) return;
    setChecklistKerusakan((prev) => [
      ...prev,
      {
        id: generateId(),
        sisi: dmgSisi.trim() || 'Umum',
        jenis_kerusakan: dmgJenis,
        keterangan: dmgKet.trim(),
      },
    ]);
    setDmgKet('');
  };

  const handleSignatureSet = (slot: 'petugas' | 'mitra' | 'k3', val: string) => {
    if (slot === 'petugas') setTtdPetugas(val);
    if (slot === 'mitra') setTtdMitra(val);
    if (slot === 'k3') setTtdK3(val);
    // Aturan penguncian: begitu tanda tangan pertama disimpan, foto & checklist terkunci
    if (val) {
      setTtdLocked(true);
      if (!waktuSelesai) setWaktuSelesai(new Date().toISOString());
    }
  };

  const handleUnlockDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockAlasan) {
      onNotify('error', 'Wajib memilih alasan revisi (REVISI_BA).');
      return;
    }
    if (navigator.onLine) {
      await apiCall('unlockBeritaAcaraDraft', {
        tugas_id: tugas.id,
        alasan_id: unlockAlasan,
        catatan: unlockNote,
      });
    }
    setTtdLocked(false);
    setTtdPetugas('');
    setTtdMitra('');
    setTtdK3('');
    setPdfPreviewUrl('');
    setShowUnlock(false);
    setUnlockNote('');
    onNotify('info', 'Kunci dibuka & tanda tangan direset. Silakan perbarui foto/checklist lalu tanda tangani ulang.');
  };

  const handleGeneratePdf = async () => {
    setGeneratingPdf(true);
    try {
      const finishTime = waktuSelesai || new Date().toISOString();
      if (!waktuSelesai) setWaktuSelesai(finishTime);
      const pdf = await generateBeritaAcaraPdf({
        jenis: tugas.jenis,
        noOrder: order?.no_order || '-',
        agencyNama: agency?.nama || '-',
        brand: bo?.brand || '-',
        nomorBody: armada?.nomor_body || '-',
        jenisBusLabel: tipeBus?.nama || '-',
        operatorNama: operator?.nama || '-',
        ruteLabel: rute ? `${rute.kode_rute} — ${rute.nama_rute}` : '-',
        mediaLabel,
        depoPool: depoNama,
        tanggal: todayWIB(),
        waktuMulai,
        waktuSelesai: finishTime,
        petugasNama: user.nama,
        petugasNik: user.nik,
        namaMitra: namaMitra.trim() || '-',
        bidangMitra: bidangMitra.trim() || '-',
        namaK3: namaK3.trim(),
        nikK3: nikK3.trim(),
        checklistKerusakan,
        checklistNote,
        uraianManual,
        catatanStandar,
        ttdPetugas,
        ttdMitra,
        ttdK3,
        petugasBidang: user.bidang || 'Layanan Bisnis',
        daftarSisi,
        photos: allPhotosForPreview.map((p) => ({
          kategori: p.kategori,
          sisi: p.sisi,
          waktu_ambil: p.waktu_ambil,
          depo_pool: p.depo_pool,
          dataUrl: p.pdfUrl,
          isUnstamped: p.isUnstamped,
        })),
        targetKb: pdfTargetKb,
      });
      setPdfPreviewUrl(pdf.dataUrl);
      setPdfSizeKb(pdf.sizeKb);
      if (pdf.sizeKb > 1024) {
        onNotify('info', `Ukuran PDF (${pdf.sizeKb} KB) sedikit di atas 1 MB. Pertimbangkan mengurangi jumlah foto.`);
      } else {
        onNotify('success', `PDF Berita Acara siap (${pdf.sizeKb} KB, A4 3 halaman).`);
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal membuat PDF Berita Acara.');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleSubmitBA = async () => {
    if (!ttdPetugas || !ttdMitra) {
      onNotify('error', 'Tanda tangan Petugas dan Mitra/Agency wajib dilengkapi.');
      setStep(3);
      return;
    }
    setSubmitting(true);
    try {
      const finishTime = waktuSelesai || new Date().toISOString();
      let finalPdfUrl = pdfPreviewUrl;
      let finalPdfKb = pdfSizeKb;
      if (!finalPdfUrl) {
        const pdf = await generateBeritaAcaraPdf({
          jenis: tugas.jenis,
          noOrder: order?.no_order || '-',
          agencyNama: agency?.nama || '-',
          brand: bo?.brand || '-',
          nomorBody: armada?.nomor_body || '-',
          jenisBusLabel: tipeBus?.nama || '-',
          operatorNama: operator?.nama || '-',
          ruteLabel: rute ? `${rute.kode_rute} — ${rute.nama_rute}` : '-',
          mediaLabel,
          depoPool: depoNama,
          tanggal: todayWIB(),
          waktuMulai,
          waktuSelesai: finishTime,
          petugasNama: user.nama,
          petugasNik: user.nik,
          namaMitra: namaMitra.trim() || '-',
          bidangMitra: bidangMitra.trim() || '-',
          namaK3: namaK3.trim(),
          nikK3: nikK3.trim(),
          checklistKerusakan,
          checklistNote,
          uraianManual,
          catatanStandar,
          ttdPetugas,
          ttdMitra,
          ttdK3,
          petugasBidang: user.bidang || 'Layanan Bisnis',
          daftarSisi,
          photos: allPhotosForPreview.map((p) => ({
            kategori: p.kategori,
            sisi: p.sisi,
            waktu_ambil: p.waktu_ambil,
            depo_pool: p.depo_pool,
            dataUrl: p.pdfUrl,
            isUnstamped: p.isUnstamped,
          })),
          targetKb: pdfTargetKb,
        });
        finalPdfUrl = pdf.dataUrl;
        finalPdfKb = pdf.sizeKb;
        setPdfPreviewUrl(finalPdfUrl);
        setPdfSizeKb(finalPdfKb);
      }

      const clientId = generateId();
      const submittedNotes = buildSubmittedChecklistNotes(checklistNote, uraianManual);
      const payload: Record<string, unknown> = {
        client_id: clientId,
        tugas_id: tugas.id,
        tanggal: todayWIB(),
        waktu_mulai: waktuMulai,
        waktu_selesai: finishTime,
        depo_pool: depoNama,
        checklist_kerusakan: checklistKerusakan,
        checklist_note: submittedNotes,
        nama_mitra: namaMitra.trim(),
        bidang_mitra: bidangMitra.trim(),
        nama_k3: namaK3.trim(),
        nik_k3: nikK3.trim(),
        ttd_petugas_url: ttdPetugas,
        ttd_mitra_url: ttdMitra,
        ttd_k3_url: ttdK3,
        pdf_base64: finalPdfUrl,
      };

      const filename = `BA_${(order?.no_order || 'ORDER').replace(/[^A-Za-z0-9-]/g, '')}_${armada?.nomor_body_norm || 'BUS'}_${tugas.jenis}.pdf`;

      await enqueueUpload({
        client_id: clientId,
        tugas_id: tugas.id,
        kind: 'BA',
        filename,
        action: 'submitBeritaAcara',
        payload,
        size_kb: finalPdfKb || 300,
        status: 'MENUNGGU',
        created_at: new Date().toISOString(),
        retries: 0,
      });
      onQueueChanged();

      if (navigator.onLine) {
        const summary = await processUploadQueue(undefined, {
          onFotoSynced: (f) => onFotoAdded(f),
          onBASynced: (res) => onBASubmitted(res),
        });
        onQueueChanged();
        if (summary.failed === 0 && summary.sent > 0) {
          onNotify('success', 'Berita Acara terkirim ke koordinator untuk persetujuan.');
          onClose();
          return;
        }
        onNotify('info', 'Berita Acara disimpan di Antrean Unggah dan siap dikirim ulang saat jaringan stabil.');
        onClose();
        return;
      }

      onNotify('info', 'Perangkat offline. Berita Acara aman disimpan di Antrean Unggah.');
      onClose();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengirim Berita Acara.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#EEF2F6] lg:bg-slate-900/55 lg:items-center lg:justify-center lg:p-4">
      <div className="w-full h-[100dvh] lg:h-auto lg:max-h-[92vh] lg:max-w-4xl bg-white lg:rounded-2xl lg:border lg:border-slate-200 lg:shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <header className="pt-safe border-b border-slate-200 bg-white shrink-0">
          <div className="px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-bold text-[#0F4880]">{armada?.nomor_body || '-'}</span>
              <span className="text-xs font-semibold text-slate-600">· {tugas.jenis}</span>
              {ttdLocked && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800">
                  <Lock className="h-3 w-3" aria-hidden="true" /> Terkunci
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 truncate">
              {bo?.brand || '-'} · {order?.no_order || '-'} · {depoNama}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 min-h-[44px] min-w-[44px] flex items-center justify-center"
            aria-label="Tutup form lapangan"
          >
            <X className="h-5 w-5" />
          </button>
          </div>
        </header>

        {/* Peringatan Revisi jika BA sebelumnya ditolak */}
        {existingBA?.status === 'PERLU_REVISI' && existingBA.alasan_penolakan && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2.5 text-xs text-amber-900 shrink-0">
            <strong>Perlu Revisi BA:</strong> {existingBA.alasan_penolakan}. Seluruh foto sebelumnya tetap tersimpan.
          </div>
        )}

        {/* Stepper */}
        <nav aria-label="Tahapan berita acara" className="grid grid-cols-4 border-b border-slate-200 bg-slate-50 shrink-0">
          {[
            { num: 1 as WizardStep, label: 'Foto', icon: Camera },
            { num: 2 as WizardStep, label: 'Checklist', icon: ClipboardCheck },
            { num: 3 as WizardStep, label: 'TTD', icon: PenTool },
            { num: 4 as WizardStep, label: 'Kirim BA', icon: FileText },
          ].map((item) => {
            const Icon = item.icon;
            const active = step === item.num;
            return (
              <button
                key={item.num}
                type="button"
                onClick={() => setStep(item.num)}
                className={`flex flex-col sm:flex-row items-center justify-center gap-1 py-2.5 text-xs font-semibold transition-colors min-h-[46px] border-b-2 ${
                  active
                    ? 'border-[#005EA8] text-[#0B3A6E] bg-white'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.num}. {item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {ttdLocked && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900">
              <div className="flex items-start gap-2">
                <Lock className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
                <p>
                  Foto dan checklist dikunci otomatis setelah tanda tangan pertama agar dokumen sah. Untuk mengubah data, buka kunci dengan alasan revisi.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowUnlock(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap shrink-0 min-h-[38px]"
              >
                <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                Buka Kunci (Revisi)
              </button>
            </div>
          )}

          {/* STEP 1: FOTO DOKUMENTASI TERPETAKAN LANGSUNG KE HALAMAN BA */}
          {step === 1 && (() => {
            const areaLabel = customAreaLabel.trim() || 'Interior';
            const beforeSlots: PhotoSlotTarget[] = isFullBody
              ? threeSides.map((s) => ({ kategori: 'SEBELUM', sisi: s, label: `Before — ${s}` }))
              : [{ kategori: 'SEBELUM', sisi: areaLabel, label: `Before — ${areaLabel}` }];
            const afterSlots: PhotoSlotTarget[] = isFullBody
              ? threeSides.map((s) => ({ kategori: 'SESUDAH', sisi: s, label: `After — ${s}` }))
              : [{ kategori: 'SESUDAH', sisi: areaLabel, label: `After — ${areaLabel}` }];
            const kondisiSlots: PhotoSlotTarget[] = [0, 1, 2].map((idx) => {
              const sideName = isFullBody ? threeSides[idx] : areaLabel;
              return {
                kategori: 'KERUSAKAN',
                sisi: isFullBody ? `Kondisi #${idx + 1} - ${sideName}` : `Kondisi #${idx + 1}`,
                label: isFullBody ? `Kondisi Bus #${idx + 1} (${sideName})` : `Kondisi Bus #${idx + 1}`,
              };
            });

            const remapOptions: Array<{ value: string; kategori: FotoKategori; sisi: string; label: string }> = [
              ...beforeSlots.map((s) => ({
                value: `SEBELUM::${s.sisi}`,
                kategori: 'SEBELUM' as FotoKategori,
                sisi: s.sisi,
                label: `Hal. 3 · ${s.label}`,
              })),
              ...afterSlots.map((s) => ({
                value: `SESUDAH::${s.sisi}`,
                kategori: 'SESUDAH' as FotoKategori,
                sisi: s.sisi,
                label: `Hal. 3 · ${s.label}`,
              })),
              ...kondisiSlots.map((s) => ({
                value: `KERUSAKAN::${s.sisi}`,
                kategori: 'KERUSAKAN' as FotoKategori,
                sisi: s.sisi,
                label: `Hal. 2 · ${s.label}`,
              })),
              {
                value: 'PROSES::Proses Pengerjaan',
                kategori: 'PROSES' as FotoKategori,
                sisi: 'Proses Pengerjaan',
                label: 'Hal. 2 · Foto Proses',
              },
            ];

            const beforePhotosAll = allPhotosForPreview.filter((p) => String(p.kategori).toUpperCase() === 'SEBELUM');
            const afterPhotosAll = allPhotosForPreview.filter((p) => {
              const kat = String(p.kategori).toUpperCase();
              return kat === 'SESUDAH' || kat === 'KOLASE';
            });
            const kondisiPhotosAll = allPhotosForPreview.filter((p) => {
              const kat = String(p.kategori).toUpperCase();
              return kat === 'KERUSAKAN' || kat === 'PROSES' || kat.includes('KONDISI');
            });
            const prosesPhotosOnly = allPhotosForPreview.filter((p) => String(p.kategori).toUpperCase() === 'PROSES');
            const kolasePhotosOnly = allPhotosForPreview.filter((p) => String(p.kategori).toUpperCase() === 'KOLASE');

            const getPhotosForSideSlot = (kategori: FotoKategori, slotIdx: number, totalSlots: number) => {
              const pool = allPhotosForPreview.filter((p) => String(p.kategori).toUpperCase() === kategori);
              if (totalSlots === 1) return pool;
              return pool.filter((p) => getConditionBucketIndex(p.sisi, threeSides) === slotIdx);
            };

            const getPhotosForKondisiSlot = (slotIdx: number) => {
              const list = allPhotosForPreview.filter((p) => {
                const kat = String(p.kategori).toUpperCase();
                return kat === 'KERUSAKAN' || kat.includes('KONDISI');
              });
              return list.filter((p) => getConditionBucketIndex(p.sisi, threeSides) === slotIdx);
            };

            const renderPhotoCard = (p: (typeof allPhotosForPreview)[number]) => {
              const currentKey = `${String(p.kategori).toUpperCase()}::${p.sisi}`;
              const hasExactOption = remapOptions.some((o) => o.value === currentKey);
              return (
                <div key={p.client_id} className="rounded-lg border border-slate-200 bg-white overflow-hidden flex flex-col">
                  {p.displayUrl && p.displayUrl.startsWith('data:image/') ? (
                    <img src={p.displayUrl} alt={`${p.kategori} ${p.sisi}`} className="w-full h-24 object-cover bg-slate-100" />
                  ) : (
                    <div className="w-full h-24 bg-slate-100 flex items-center justify-center text-[11px] text-slate-500 p-2 text-center">
                      Tersimpan di Drive
                    </div>
                  )}
                  <div className="p-1.5 space-y-1">
                    <div className="flex items-center justify-between gap-1 text-[10px]">
                      <span className="text-slate-500 tabular-nums truncate">
                        {p.ukuran_kb} KB · {p.isLocal ? 'Lokal' : 'Drive'}
                      </span>
                      {p.isLocal && !ttdLocked && (
                        <button
                          type="button"
                          onClick={() => void handleRemoveLocalPhoto(p.client_id)}
                          className="p-1 text-red-600 hover:bg-red-50 rounded"
                          aria-label="Hapus foto lokal"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    {p.isLocal && !ttdLocked && (
                      <SearchableSelect
                        aria-label="Pindahkan foto ke slot BA lain"
                        value={hasExactOption ? currentKey : '__keep__'}
                        onChange={(e) => {
                          const opt = remapOptions.find((o) => o.value === e.target.value);
                          if (opt) void handleRemapLocalPhoto(p.client_id, opt.kategori, opt.sisi, opt.label);
                        }}
                        className="w-full rounded border border-slate-200 bg-slate-50 px-1.5 py-1 text-[10px] text-slate-700"
                      >
                        {!hasExactOption && <option value="__keep__">Saat ini: {p.sisi}</option>}
                        {remapOptions.map((o) => (
                          <option key={o.value} value={o.value}>Pindah: {o.label}</option>
                        ))}
                      </SearchableSelect>
                    )}
                  </div>
                </div>
              );
            };

            const renderSlotCard = (
              slot: PhotoSlotTarget,
              items: typeof allPhotosForPreview,
              accent: 'blue' | 'amber' | 'emerald'
            ) => {
              const slotKey = `${slot.kategori}::${slot.sisi}`;
              const isBusy = processingPhoto && processingSlotKey === slotKey;
              const borderAccent =
                items.length > 0
                  ? accent === 'amber'
                    ? 'border-amber-300 bg-amber-50/30'
                    : accent === 'emerald'
                      ? 'border-emerald-300 bg-emerald-50/30'
                      : 'border-[#005EA8]/40 bg-[#005EA8]/[0.02]'
                  : 'border-slate-200 bg-white';
              return (
                <div key={slotKey} className={`rounded-xl border p-3 flex flex-col gap-2.5 ${borderAccent}`}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900 truncate">{slot.label}</p>
                    <span className={`text-[11px] font-semibold tabular-nums shrink-0 ${items.length > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
                      {items.length} foto
                    </span>
                  </div>

                  {items.length > 0 ? (
                    <div className="grid grid-cols-2 gap-2">{items.map(renderPhotoCard)}</div>
                  ) : (
                    <div className="rounded-lg border border-dashed border-slate-200 py-3 px-2 text-center text-[11px] text-slate-400">
                      Belum ada foto
                    </div>
                  )}

                  <div className={`grid ${isPetugas ? 'grid-cols-2' : 'grid-cols-1'} gap-1.5 mt-auto`}>
                    {isPetugas && (
                      <button
                        type="button"
                        disabled={processingPhoto || ttdLocked}
                        onClick={() => openSlotPicker('camera', slot)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#005EA8] px-2.5 py-2 text-xs font-semibold text-white hover:bg-[#0B3A6E] disabled:opacity-50 min-h-[42px]"
                      >
                        <Camera className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {isBusy ? 'Proses...' : 'Kamera'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={processingPhoto || ttdLocked}
                      onClick={() => openSlotPicker('gallery', slot)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 min-h-[42px]"
                    >
                      <ImagePlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {isPetugas ? 'File' : 'Pilih File'}
                    </button>
                  </div>
                </div>
              );
            };

            return (
              <div className="space-y-5">
                {/* Hidden shared inputs */}
                {isPetugas && (
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => void handlePhotoFile(e.target.files?.[0])}
                  />
                )}
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handlePhotoFile(e.target.files?.[0])}
                />

                {/* Ringkasan pemetaan langsung */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-slate-800 tabular-nums">
                    <span>Hal. 2 Kondisi: <strong className={kondisiPhotosAll.length > 0 ? 'text-amber-700' : 'text-slate-500'}>{kondisiPhotosAll.length} foto</strong></span>
                    <span>Hal. 3 Before: <strong className={beforePhotosAll.length > 0 ? 'text-[#005EA8]' : 'text-slate-500'}>{beforePhotosAll.length} foto</strong></span>
                    <span>Hal. 3 After: <strong className={afterPhotosAll.length > 0 ? 'text-emerald-700' : 'text-slate-500'}>{afterPhotosAll.length} foto</strong></span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {isPetugas ? (
                      <>
                        Ketuk <strong>Kamera</strong> atau <strong>File</strong> langsung di kotak sesuai halaman BA. Foto otomatis diberi stempel 4 baris (tanpa GPS) & dikompresi target ≤ {fotoTargetKb} KB.
                      </>
                    ) : (
                      <>
                        Ketuk <strong>Pilih File</strong> untuk mengunggah foto dari perangkat (kamera langsung hanya aktif pada sesi Petugas Lapangan). Foto otomatis diberi stempel 4 baris (tanpa GPS) & dikompresi target ≤ {fotoTargetKb} KB.
                      </>
                    )}
                  </p>
                </div>

                {!isFullBody && (
                  <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2">
                    <label className="text-xs font-semibold text-slate-700 shrink-0">Label Area / Media:</label>
                    <input
                      type="text"
                      value={customAreaLabel}
                      disabled={ttdLocked}
                      onChange={(e) => setCustomAreaLabel(e.target.value)}
                      placeholder="Misal: Interior Pembatas / Bangku Tengah"
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs min-h-[38px]"
                    />
                  </div>
                )}

                {/* SEKSI 1: HALAMAN 3 BA - FOTO BEFORE */}
                <section className="space-y-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#0B3A6E]">1. Halaman 3 BA · Foto Sebelum (BEFORE)</h3>
                    <span className="text-[11px] text-slate-500">Kondisi awal sebelum {tugas.jenis.toLowerCase()}</span>
                  </div>
                  <div className={`grid gap-3 ${isFullBody ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'}`}>
                    {beforeSlots.map((slot, idx) =>
                      renderSlotCard(slot, getPhotosForSideSlot('SEBELUM', idx, beforeSlots.length), 'blue')
                    )}
                  </div>
                </section>

                {/* SEKSI 2: HALAMAN 3 BA - FOTO AFTER */}
                <section className="space-y-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-bold text-emerald-800">2. Halaman 3 BA · Foto Sesudah (AFTER)</h3>
                    <span className="text-[11px] text-slate-500">Hasil akhir setelah {tugas.jenis.toLowerCase()}</span>
                  </div>
                  <div className={`grid gap-3 ${isFullBody ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'}`}>
                    {afterSlots.map((slot, idx) =>
                      renderSlotCard(slot, getPhotosForSideSlot('SESUDAH', idx, afterSlots.length), 'emerald')
                    )}
                  </div>
                </section>

                {/* SEKSI 3: HALAMAN 2 BA - FOTO KONDISI BUS / KERUSAKAN */}
                <section className="space-y-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-bold text-amber-900">3. Halaman 2 BA · Foto Kondisi Bus / Kerusakan</h3>
                    <span className="text-[11px] text-slate-500">Masuk langsung ke kotak #1, #2, #3 Hal. 2 BA</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {kondisiSlots.map((slot, idx) =>
                      renderSlotCard(slot, getPhotosForKondisiSlot(idx), 'amber')
                    )}
                  </div>
                </section>

                {/* SEKSI OPSIONAL: FOTO PROSES & KOLASE */}
                <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-slate-800">Tambahan Opsional (Foto Proses & Kolase)</h4>
                      <p className="text-[11px] text-slate-500">
                        Foto Proses ikut masuk ke Hal. 2 BA. Kolase menggabungkan foto perangkat menjadi satu gambar.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {isPetugas && (
                        <button
                          type="button"
                          disabled={processingPhoto || ttdLocked}
                          onClick={() => openSlotPicker('camera', { kategori: 'PROSES', sisi: 'Proses Pengerjaan', label: 'Foto Proses' })}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 min-h-[38px]"
                        >
                          <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                          Foto Proses
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={processingPhoto || ttdLocked}
                        onClick={() => openSlotPicker('gallery', { kategori: 'PROSES', sisi: 'Proses Pengerjaan', label: 'Foto Proses' })}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 min-h-[38px]"
                      >
                        <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                        File Proses
                      </button>
                      <button
                        type="button"
                        disabled={creatingCollage || ttdLocked || allPhotosForPreview.length < 2}
                        onClick={() => void handleGenerateCollage()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 min-h-[38px]"
                      >
                        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                        {creatingCollage ? 'Membuat...' : 'Buat Kolase Otomatis'}
                      </button>
                    </div>
                  </div>

                  {(prosesPhotosOnly.length > 0 || kolasePhotosOnly.length > 0) && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {[...prosesPhotosOnly, ...kolasePhotosOnly].map(renderPhotoCard)}
                    </div>
                  )}
                </section>
              </div>
            );
          })()}

          {/* STEP 2: CHECKLIST, URAIAN MANUAL & NOTE */}
          {step === 2 && (
            <div className="space-y-6">
              {/* A. Kerusakan Fisik */}
              <section className="space-y-3">
                <h3 className="text-sm font-bold text-slate-900">A. Checklist Kerusakan Fisik (Tabel Hal. 1 BA)</h3>
                {!ttdLocked && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-500 mr-1">Pilih sisi cepat:</span>
                      {(isFullBody ? threeSides : ['Area Pemasangan', ...threeSides]).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setDmgSisi(s)}
                          className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold min-h-[30px] ${
                            dmgSisi === s
                              ? 'border-[#005EA8] bg-[#005EA8] text-white'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-500 mr-1">Pilih kerusakan:</span>
                      {master.JenisKerusakan.filter((j) => j.aktif).map((j) => (
                        <button
                          key={j.id}
                          type="button"
                          onClick={() => setDmgJenis(j.nama)}
                          className={`rounded-md border px-2.5 py-1 text-[11px] font-medium min-h-[30px] ${
                            dmgJenis === j.nama
                              ? 'border-amber-600 bg-amber-50 text-amber-900 font-semibold'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {j.nama}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Sisi / Area</label>
                        <input
                          type="text"
                          value={dmgSisi}
                          onChange={(e) => setDmgSisi(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs min-h-[40px]"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Jenis Kerusakan (bisa ketik manual)</label>
                        <input
                          type="text"
                          value={dmgJenis}
                          onChange={(e) => setDmgJenis(e.target.value)}
                          placeholder="Contoh: Cat baret / penyok"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs min-h-[40px]"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Keterangan</label>
                        <input
                          type="text"
                          value={dmgKet}
                          onChange={(e) => setDmgKet(e.target.value)}
                          placeholder="Posisi / ukuran"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs min-h-[40px]"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <button
                          type="button"
                          onClick={handleAddDamage}
                          className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-[#005EA8] px-3 py-2 text-xs font-semibold text-white min-h-[40px]"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Tambah
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {checklistKerusakan.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">Tidak ada catatan kerusakan fisik.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                    {checklistKerusakan.map((item) => (
                      <li key={item.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <p className="font-semibold text-slate-900">
                            {item.sisi} · {item.jenis_kerusakan}
                          </p>
                          {item.keterangan && <p className="text-slate-600 mt-0.5">{item.keterangan}</p>}
                        </div>
                        {!ttdLocked && (
                          <button
                            type="button"
                            onClick={() => setChecklistKerusakan((prev) => prev.filter((x) => x.id !== item.id))}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                            aria-label="Hapus item kerusakan"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* B. Uraian Tambahan / Manual */}
              <section className="space-y-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">B. Uraian Tambahan / Manual (Hal. 1 BA)</h3>
                  <p className="text-xs text-slate-500">
                    Opsional — ditampilkan di kotak <strong>URAIAN</strong> halaman 1 Berita Acara tepat sebelum kalimat penutup.
                  </p>
                </div>
                <textarea
                  rows={3}
                  disabled={ttdLocked}
                  value={uraianManual}
                  onChange={(e) => setUraianManual(e.target.value)}
                  placeholder="Contoh: Pemasangan dilakukan bertahap bersama tim vendor setelah pembersihan bodi unit bus..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm disabled:opacity-60"
                />
              </section>

              {/* C. Checklist NOTE + Input NOTE Manual */}
              <section className="space-y-3">
                <h3 className="text-sm font-bold text-slate-900">C. Checklist Verifikasi & NOTE Manual (Hal. 1 BA)</h3>
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                  {checklistNote.map((item, idx) => {
                    const isCustom = item.id.startsWith('manual-');
                    return (
                      <div key={item.id} className="p-3.5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm text-slate-900 font-medium">
                            {idx + 1}. {item.teks}
                          </p>
                          {isCustom && !ttdLocked && (
                            <button
                              type="button"
                              onClick={() => setChecklistNote((prev) => prev.filter((x) => x.id !== item.id))}
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg shrink-0"
                              aria-label="Hapus NOTE manual"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <div className="inline-flex rounded-lg bg-slate-100 p-1 shrink-0">
                            {(['YA', 'TIDAK', 'NA'] as const).map((opt) => (
                              <button
                                key={opt}
                                type="button"
                                disabled={ttdLocked}
                                onClick={() =>
                                  setChecklistNote((prev) =>
                                    prev.map((x) => (x.id === item.id ? { ...x, hasil: opt } : x))
                                  )
                                }
                                className={`px-3 py-1.5 rounded-md text-xs font-semibold min-h-[34px] ${
                                  item.hasil === opt
                                    ? opt === 'TIDAK'
                                      ? 'bg-red-600 text-white'
                                      : 'bg-[#005EA8] text-white'
                                    : 'text-slate-600'
                                } disabled:opacity-60`}
                              >
                                {opt === 'NA' ? 'N/A' : opt}
                              </button>
                            ))}
                          </div>
                          <input
                            type="text"
                            value={item.catatan}
                            disabled={ttdLocked}
                            onChange={(e) =>
                              setChecklistNote((prev) =>
                                prev.map((x) => (x.id === item.id ? { ...x, catatan: e.target.value } : x))
                              )
                            }
                            placeholder="Catatan opsional..."
                            className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs min-h-[40px]"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {!ttdLocked && (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3 flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={customNoteText}
                      onChange={(e) => setCustomNoteText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddManualNote();
                        }
                      }}
                      placeholder="Ketik poin NOTE manual tambahan..."
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs min-h-[40px]"
                    />
                    <button
                      type="button"
                      disabled={!customNoteText.trim()}
                      onClick={handleAddManualNote}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#005EA8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B3A6E] disabled:opacity-50 min-h-[40px]"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Tambah NOTE Manual
                    </button>
                  </div>
                )}
              </section>

              {/* Catatan Standar */}
              {catatanStandar.length > 0 && (
                <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                  <h4 className="text-xs font-bold text-slate-700">Catatan Standar (otomatis tercantum di PDF BA)</h4>
                  <ol className="list-decimal list-inside text-xs text-slate-600 space-y-1">
                    {catatanStandar.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ol>
                </section>
              )}
            </div>
          )}

          {/* STEP 3: TANDA TANGAN 3 PIHAK */}
          {step === 3 && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {/* Slot 1: Petugas */}
                <div className="rounded-xl border border-slate-200 p-4 space-y-3 bg-white">
                  <div>
                    <p className="text-xs font-bold text-[#0B3A6E]">1. Petugas Transjakarta</p>
                    <p className="text-sm font-semibold text-slate-900 mt-1">{user.nama}</p>
                    <p className="text-xs text-slate-500">NIK: {user.nik || '-'}</p>
                  </div>
                  <SignaturePad
                    label="TTD Petugas"
                    required
                    value={ttdPetugas}
                    onChange={(v) => handleSignatureSet('petugas', v)}
                  />
                </div>

                {/* Slot 2: Mitra / Agency */}
                <div className="rounded-xl border border-slate-200 p-4 space-y-3 bg-white">
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-[#0B3A6E]">2. Mitra / Agency</p>
                    <input
                      type="text"
                      value={namaMitra}
                      onChange={(e) => setNamaMitra(e.target.value)}
                      placeholder="Nama lengkap mitra"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs min-h-[38px]"
                    />
                    <input
                      type="text"
                      value={bidangMitra}
                      onChange={(e) => setBidangMitra(e.target.value)}
                      placeholder="Perusahaan / bidang"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs min-h-[38px]"
                    />
                  </div>
                  <SignaturePad
                    label="TTD Mitra / Agency"
                    required
                    value={ttdMitra}
                    onChange={(v) => handleSignatureSet('mitra', v)}
                  />
                </div>

                {/* Slot 3: K3 / Evdal (Opsional) */}
                <div className="rounded-xl border border-slate-200 p-4 space-y-3 bg-white">
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-slate-600">3. K3 / Evdal (Opsional)</p>
                    <input
                      type="text"
                      value={namaK3}
                      onChange={(e) => setNamaK3(e.target.value)}
                      placeholder="Nama K3 / Evdal (jika hadir)"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs min-h-[38px]"
                    />
                    <input
                      type="text"
                      value={nikK3}
                      onChange={(e) => setNikK3(e.target.value)}
                      placeholder="NIK / Jabatan"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs min-h-[38px]"
                    />
                  </div>
                  <SignaturePad
                    label="TTD K3 / Evdal"
                    value={ttdK3}
                    onChange={(v) => handleSignatureSet('k3', v)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: PRATINJAU PDF & KIRIM BA */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-slate-900">Ringkasan Dokumen Berita Acara</h3>
                    <p className="text-xs text-slate-600">
                      {allPhotosForPreview.length} foto · {checklistKerusakan.length} catatan kerusakan ·{' '}
                      {checklistNote.length} poin NOTE · TTD Petugas: {ttdPetugas ? 'Ada' : 'Belum'} · TTD Mitra: {ttdMitra ? 'Ada' : 'Belum'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={generatingPdf}
                      onClick={() => void handleGeneratePdf()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#005EA8] bg-white px-3.5 py-2 text-xs font-semibold text-[#005EA8] hover:bg-[#005EA8]/5 min-h-[40px]"
                    >
                      <FileText className="h-4 w-4" aria-hidden="true" />
                      {generatingPdf ? 'Membuat PDF...' : pdfPreviewUrl ? 'Regenerasi PDF' : 'Buat Pratinjau PDF'}
                    </button>
                    {pdfPreviewUrl && (
                      <a
                        href={pdfPreviewUrl}
                        download={`BA_${armada?.nomor_body_norm || 'BUS'}_${tugas.jenis}.pdf`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[40px]"
                      >
                        <Download className="h-4 w-4" aria-hidden="true" />
                        Unduh ({pdfSizeKb} KB)
                      </a>
                    )}
                  </div>
                </div>
                {!navigator.onLine && (
                  <p className="text-xs text-amber-800 inline-flex items-center gap-1.5 pt-1">
                    <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                    Sedang offline. PDF dan data BA akan masuk ke Antrean Unggah dan bisa dikirim saat koneksi tersedia.
                  </p>
                )}
              </div>

              {pdfPreviewUrl ? (
                <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-100">
                  <iframe
                    src={pdfPreviewUrl}
                    title="Pratinjau PDF Berita Acara"
                    className="w-full h-[460px] bg-white"
                  />
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
                  Klik <strong>Buat Pratinjau PDF</strong> untuk memeriksa 3 halaman Berita Acara A4 sebelum dikirim ke koordinator.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer navigasi */}
        <footer className="px-4 sm:px-6 pt-3 pb-safe border-t border-slate-200 bg-white shadow-[0_-4px_16px_rgba(15,23,42,0.05)] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={() => (step === 1 ? onClose() : setStep((s) => (s - 1) as WizardStep))}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 min-h-[44px]"
          >
            {step === 1 ? 'Tutup' : 'Kembali'}
          </button>

          {step < 4 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s + 1) as WizardStep)}
              className="rounded-lg bg-[#005EA8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0B3A6E] min-h-[44px]"
            >
              Lanjut
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting || !ttdPetugas || !ttdMitra}
              onClick={() => void handleSubmitBA()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#005EA8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0B3A6E] disabled:opacity-50 min-h-[44px]"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Mengirim...' : navigator.onLine ? 'Kirim Berita Acara' : 'Simpan ke Antrean'}
            </button>
          )}
        </footer>
      </div>

      {/* Modal Buka Kunci Tanda Tangan (Wajib Alasan REVISI_BA) */}
      {showUnlock && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 modal-safe-pad">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Buka Kunci untuk Revisi BA</h3>
              <button type="button" onClick={() => setShowUnlock(false)} className="p-1 text-slate-500">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleUnlockDraft} className="p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Membuka kunci akan menghapus tanda tangan yang sudah ada agar dokumen harus ditandatangani ulang setelah perubahan. Aksi ini dicatat ke Audit Log.
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">Alasan Revisi (Wajib)</label>
                <SearchableSelect
                  required
                  value={unlockAlasan}
                  onChange={(e) => setUnlockAlasan(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
                >
                  <option value="">Pilih alasan...</option>
                  {alasanRevisiList.map((a) => (
                    <option key={a.id} value={a.id}>{a.nama}</option>
                  ))}
                </SearchableSelect>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">Catatan</label>
                <textarea
                  rows={2}
                  value={unlockNote}
                  onChange={(e) => setUnlockNote(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder="Contoh: Tambah foto sisi kiri yang terlewat"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setShowUnlock(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs min-h-[38px]">
                  Batal
                </button>
                <button type="submit" disabled={!unlockAlasan} className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50 min-h-[38px]">
                  Buka Kunci & Reset TTD
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
