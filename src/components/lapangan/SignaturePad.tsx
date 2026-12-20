import React, { useEffect, useRef, useState } from 'react';
import { Eraser, Check } from 'lucide-react';

interface SignaturePadProps {
  label: string;
  required?: boolean;
  value: string;
  disabled?: boolean;
  onChange: (dataUrl: string) => void;
}

export const SignaturePad: React.FC<SignaturePadProps> = ({
  label,
  required = false,
  value,
  disabled = false,
  onChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasInkRef = useRef(false);
  const [editing, setEditing] = useState(!value);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    setEditing(!value);
    setDirty(false);
  }, [value]);

  useEffect(() => {
    if (!editing || disabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, rect.width, rect.height);
    ctx.strokeStyle = '#0B3A6E';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    hasInkRef.current = false;
  }, [editing, disabled]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled || !editing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const p = getPoint(e);
    drawingRef.current = true;
    hasInkRef.current = true;
    setDirty(true);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || disabled || !editing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const p = getPoint(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, rect.width, rect.height);
    hasInkRef.current = false;
    setDirty(false);
    if (value) onChange('');
  };

  const handleSaveInk = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasInkRef.current) return;
    const out = canvas.toDataURL('image/png');
    onChange(out);
    setEditing(false);
    setDirty(false);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-slate-800">
          {label} {required && <span className="text-red-600">*</span>}
        </span>
        {value && !disabled && !editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="text-xs font-medium text-[#005EA8] hover:underline"
          >
            Tanda ulang
          </button>
        )}
      </div>

      {value && !editing ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-2 flex flex-col items-center">
          <img
            src={value}
            alt={`Tanda tangan ${label}`}
            className="h-28 w-full object-contain bg-white rounded border border-slate-200"
          />
          <p className="mt-1.5 text-[11px] font-medium text-emerald-800 inline-flex items-center gap-1">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Tanda tangan tersimpan
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <div
            className={`rounded-lg border bg-white overflow-hidden ${
              disabled ? 'border-slate-200 opacity-60' : 'border-slate-300'
            }`}
          >
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="w-full h-36 block cursor-crosshair"
              style={{ touchAction: 'none' }}
              aria-label={`Area tanda tangan ${label}`}
            />
          </div>
          {!disabled && (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[38px]"
              >
                <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                Hapus
              </button>
              <button
                type="button"
                onClick={handleSaveInk}
                disabled={!dirty}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#005EA8] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0B3A6E] disabled:opacity-40 min-h-[38px]"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Gunakan Tanda Tangan
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
