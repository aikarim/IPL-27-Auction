import React, { useEffect, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'warning' | 'danger';
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'warning',
  onConfirm,
  onCancel,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      onClose={onCancel}
      onClick={(e) => {
        if (e.target === dialogRef.current) onCancel();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md border-[3px] border-black bg-[var(--bg-secondary)] p-0 text-[var(--text-primary)] shadow-[8px_8px_0px_#000] backdrop:bg-black/75"
    >
      <div
        className={`flex items-center justify-between border-b-[3px] border-black px-5 py-3.5 ${
          tone === 'danger' ? 'bg-[#FF2E4C] text-white' : 'bg-[#FFE600] text-black'
        }`}
      >
        <div className="flex items-center gap-2 font-display text-lg font-bold uppercase">
          <AlertTriangle className="h-5 w-5" />
          <span>{title}</span>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close confirmation"
          className="border-2 border-black bg-white p-1 text-black hover:bg-black hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="p-5">
        <p className="text-sm font-medium leading-relaxed text-[var(--text-primary)]">
          {description}
        </p>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="neo-btn bg-[var(--bg-elevated)] px-4 py-2 text-xs text-[var(--text-primary)]"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
            }}
            className={`neo-btn px-5 py-2 text-xs ${
              tone === 'danger' ? 'bg-[#FF2E4C] text-white' : 'bg-[#FF6B00] text-black'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
};
