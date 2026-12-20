import React, { useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: string;
  type: ToastType;
  text: string;
}

interface ToastProps {
  messages: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastProps> = ({ messages, onDismiss }) => {
  useEffect(() => {
    if (messages.length === 0) return;
    const timer = setTimeout(() => {
      onDismiss(messages[0].id);
    }, 4500);
    return () => clearTimeout(timer);
  }, [messages, onDismiss]);

  if (messages.length === 0) return null;

  return (
    <div
      className="fixed bottom-20 right-4 left-4 sm:left-auto sm:bottom-6 sm:right-6 z-50 flex flex-col gap-2 max-w-md sm:w-full pointer-events-none"
      aria-live="polite"
    >
      {messages.map((m) => {
        const Icon =
          m.type === 'success' ? CheckCircle2 : m.type === 'error' ? AlertCircle : Info;
        const tone =
          m.type === 'success'
            ? 'border-emerald-200 bg-white text-emerald-900'
            : m.type === 'error'
              ? 'border-red-200 bg-white text-red-900'
              : 'border-slate-200 bg-white text-slate-900';
        const iconTone =
          m.type === 'success'
            ? 'text-emerald-600'
            : m.type === 'error'
              ? 'text-red-600'
              : 'text-[#005EA8]';

        return (
          <div
            key={m.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 shadow-lg ${tone}`}
          >
            <Icon className={`h-5 w-5 shrink-0 mt-0.5 ${iconTone}`} aria-hidden="true" />
            <p className="text-sm font-medium leading-snug flex-1">{m.text}</p>
            <button
              type="button"
              onClick={() => onDismiss(m.id)}
              className="rounded-md p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              aria-label="Tutup notifikasi"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
