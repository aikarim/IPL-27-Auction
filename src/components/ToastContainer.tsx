import React from 'react';
import { X } from 'lucide-react';
import { useArenaStore } from '@/store/useArenaStore';

export const ToastContainer: React.FC = () => {
  const toasts = useArenaStore((s) => s.toasts);
  const dismissToast = useArenaStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2.5"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const bg =
          t.tone === 'success'
            ? 'bg-[#00F5A0] text-black'
            : t.tone === 'error'
              ? 'bg-[#FF2E4C] text-white'
              : t.tone === 'warning'
                ? 'bg-[#FFE600] text-black'
                : 'bg-[#FF6B00] text-black';
        return (
          <div
            key={t.id}
            className={`flex items-center justify-between gap-3 border-[3px] border-black px-4 py-2.5 shadow-[4px_4px_0px_#000] font-display text-xs sm:text-sm font-bold ${bg}`}
          >
            <span>{t.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="shrink-0 border border-black bg-white/90 p-0.5 text-black"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
