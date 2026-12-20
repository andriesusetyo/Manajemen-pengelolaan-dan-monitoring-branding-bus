export interface StampMetadata {
  line1: string; // Contoh: "TJ 230302 · Bank Jakarta Digital · BRD-2026-0001"
  line2: string; // Contoh: "SEBELUM · Sisi Kanan"
  line3: string; // Contoh: "19 Des 2026, 14:25 WIB"
  line4: string; // Contoh: "Depo Cawang · Dedi Kurniawan"
}

export interface ProcessedPhotoResult {
  stampedDataUrl: string;
  unstampedDataUrl: string;
  sizeKb: number;
  width: number;
  height: number;
}

/** Estimasi ukuran byte dari Data URL base64. */
export function estimateDataUrlBytes(dataUrl: string): number {
  const idx = dataUrl.indexOf(',');
  if (idx === -1) return 0;
  const base64Len = dataUrl.length - idx - 1;
  return Math.floor((base64Len * 3) / 4);
}

/** Decode file gambar dengan koreksi orientasi EXIF & pembersihan memori aman. */
async function decodeImageSource(
  file: File
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; release: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        release: () => bitmap.close(),
      };
    } catch {
      // Fallback ke HTMLImageElement jika browser tidak mendukung opsi orientation
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      el.src = objectUrl;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      release: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

/** Muat data URL menjadi HTMLImageElement untuk kebutuhan kolase / re-encode. */
export async function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat pratinjau gambar.'));
    img.src = dataUrl;
  });
}

function drawFourLineStamp(ctx: CanvasRenderingContext2D, width: number, height: number, meta: StampMetadata) {
  // Ukuran huruf minimal 3.5% dari lebar foto sesuai spesifikasi keterbacaan lapangan
  const fontSize = Math.max(18, Math.round(width * 0.036));
  const lineHeight = Math.round(fontSize * 1.32);
  const padX = Math.round(width * 0.032);
  const padY = Math.round(fontSize * 0.55);
  const lines = [meta.line1, meta.line2, meta.line3, meta.line4];
  const barHeight = padY * 2 + lineHeight * lines.length;
  const startY = height - barHeight;

  ctx.fillStyle = 'rgba(7, 25, 48, 0.80)';
  ctx.fillRect(0, startY, width, barHeight);

  // Garis aksen biru Transjakarta di tepi atas bar stempel
  ctx.fillStyle = '#00A6E6';
  ctx.fillRect(0, startY, width, Math.max(3, Math.round(fontSize * 0.14)));

  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FFFFFF';
  lines.forEach((line, idx) => {
    ctx.font =
      idx === 0
        ? `700 ${fontSize}px system-ui, -apple-system, sans-serif`
        : `500 ${Math.max(15, Math.round(fontSize * 0.9))}px system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = idx === 1 ? '#7DD3FC' : '#FFFFFF';
    const maxTextWidth = width - padX * 2;
    ctx.fillText(line, padX, startY + padY + idx * lineHeight, maxTextWidth);
  });
}

/**
 * Proses foto lapangan (TANPA GPS):
 * 1. Menghasilkan salinan tanpa stempel (~800px) untuk PDF Berita Acara vektor yang tajam.
 * 2. Menghasilkan foto berstempel 4 baris pada bar gelap, dikompresi bertahap <= targetKb (maks keras hardMaxKb).
 * 3. Membersihkan bitmap, objectURL, dan canvas (width=0; height=0) setelah selesai.
 */
export async function processFieldPhoto(
  file: File,
  stamp: StampMetadata,
  targetKb = 400,
  hardMaxKb = 1000
): Promise<ProcessedPhotoResult> {
  const source = await decodeImageSource(file);
  const canvas = document.createElement('canvas');
  const pdfCanvas = document.createElement('canvas');

  try {
    // 1. Salinan kecil tanpa stempel (~800px) untuk PDF BA
    const pdfMaxDim = 800;
    const pdfScale = Math.min(1, pdfMaxDim / Math.max(source.width, source.height));
    const pw = Math.max(1, Math.round(source.width * pdfScale));
    const ph = Math.max(1, Math.round(source.height * pdfScale));
    pdfCanvas.width = pw;
    pdfCanvas.height = ph;
    const pCtx = pdfCanvas.getContext('2d');
    if (!pCtx) throw new Error('Kanvas browser tidak tersedia.');
    source.draw(pCtx, pw, ph);
    const unstampedDataUrl = pdfCanvas.toDataURL('image/jpeg', 0.72);

    // 2. Foto berstempel progresif agar <= targetKb
    const scales = [1600, 1280, 1080, 900];
    const qualities = [0.82, 0.72, 0.62, 0.52, 0.42];
    let bestUrl = '';
    let bestKb = Infinity;
    let finalW = pw;
    let finalH = ph;

    for (const maxDim of scales) {
      const sc = Math.min(1, maxDim / Math.max(source.width, source.height));
      const w = Math.max(1, Math.round(source.width * sc));
      const h = Math.max(1, Math.round(source.height * sc));
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Kanvas browser tidak tersedia.');
      source.draw(ctx, w, h);
      drawFourLineStamp(ctx, w, h, stamp);

      for (const q of qualities) {
        const candidate = canvas.toDataURL('image/jpeg', q);
        const kb = estimateDataUrlBytes(candidate) / 1024;
        if (kb < bestKb) {
          bestKb = kb;
          bestUrl = candidate;
          finalW = w;
          finalH = h;
        }
        if (kb <= targetKb) {
          return {
            stampedDataUrl: candidate,
            unstampedDataUrl,
            sizeKb: Math.max(1, Math.round(kb)),
            width: w,
            height: h,
          };
        }
      }
    }

    if (bestKb > hardMaxKb) {
      throw new Error(`Ukuran foto setelah kompresi (${Math.round(bestKb)} KB) masih melebihi batas keras ${hardMaxKb} KB.`);
    }

    return {
      stampedDataUrl: bestUrl,
      unstampedDataUrl,
      sizeKb: Math.max(1, Math.round(bestKb)),
      width: finalW,
      height: finalH,
    };
  } finally {
    source.release();
    canvas.width = 0;
    canvas.height = 0;
    pdfCanvas.width = 0;
    pdfCanvas.height = 0;
  }
}

/** Buat foto kolase otomatis (grid 2 kolom) dari daftar foto yang sudah berstempel. */
export async function generateCollagePhoto(
  dataUrls: string[],
  title: string,
  subtitle: string,
  targetKb = 400
): Promise<{ dataUrl: string; sizeKb: number }> {
  const picked = dataUrls.slice(0, 6);
  if (picked.length < 2) {
    throw new Error('Minimal diperlukan 2 foto untuk membuat kolase otomatis.');
  }

  const imgs = await Promise.all(picked.map((u) => loadImageFromDataUrl(u)));
  const cols = 2;
  const rows = Math.ceil(imgs.length / cols);
  const cellW = 600;
  const cellH = 450;
  const headerH = 86;
  const gap = 12;
  const totalW = cols * cellW + (cols + 1) * gap;
  const totalH = headerH + rows * cellH + (rows + 1) * gap;

  const canvas = document.createElement('canvas');
  canvas.width = totalW;
  canvas.height = totalH;
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Kanvas kolase tidak tersedia.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, totalW, totalH);

    // Header biru Transjakarta
    ctx.fillStyle = '#0F4880';
    ctx.fillRect(0, 0, totalW, headerH);
    ctx.fillStyle = '#F47920';
    ctx.fillRect(0, headerH - 5, totalW, 5);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 28px system-ui, -apple-system, sans-serif';
    ctx.fillText(title, 22, 38, totalW - 44);
    ctx.fillStyle = '#BAE6FD';
    ctx.font = '500 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(subtitle, 22, 67, totalW - 44);

    imgs.forEach((img, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = gap + col * (cellW + gap);
      const y = headerH + gap + row * (cellH + gap);

      // Cover crop rapi tanpa distorsi
      const imgRatio = img.width / img.height;
      const boxRatio = cellW / cellH;
      let sx = 0;
      let sy = 0;
      let sw = img.width;
      let sh = img.height;
      if (imgRatio > boxRatio) {
        sw = img.height * boxRatio;
        sx = (img.width - sw) / 2;
      } else {
        sh = img.width / boxRatio;
        sy = (img.height - sh) / 2;
      }
      ctx.drawImage(img, sx, sy, sw, sh, x, y, cellW, cellH);
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, cellW, cellH);
    });

    for (const q of [0.8, 0.68, 0.56, 0.45]) {
      const out = canvas.toDataURL('image/jpeg', q);
      const kb = estimateDataUrlBytes(out) / 1024;
      if (kb <= targetKb || q === 0.45) {
        return { dataUrl: out, sizeKb: Math.max(1, Math.round(kb)) };
      }
    }
    const fallback = canvas.toDataURL('image/jpeg', 0.45);
    return { dataUrl: fallback, sizeKb: Math.max(1, Math.round(estimateDataUrlBytes(fallback) / 1024)) };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

/** Kompres ulang data URL JPEG untuk menyesuaikan ukuran PDF Berita Acara <= 1 MB. */
export async function downscaleDataUrl(dataUrl: string, maxDim: number, quality: number): Promise<string> {
  const img = await loadImageFromDataUrl(dataUrl);
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
