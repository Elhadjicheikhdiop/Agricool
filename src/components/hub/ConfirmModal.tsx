import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  message,
  confirmLabel,
  destructive = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1D15]/45 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-xl border border-[#E6ECE8] bg-white p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            {destructive && (
              <AlertTriangle className="h-4.5 w-4.5 shrink-0 text-[#DC2626]" />
            )}
            <h3 className="font-display text-[16px] font-semibold text-[#0F1D15]">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Fermer"
            className="rounded-lg p-1 text-[#5F7368] hover:bg-[#F2F6F4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-[13px] text-[#485C51] leading-relaxed">{message}</p>

        <div className="flex justify-end gap-2 border-t border-[#EDF2EE] pt-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[#D4DFD8] bg-white px-3.5 py-1.5 text-[12px] font-semibold text-[#485C51] hover:bg-[#F7FAF8]"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`rounded-lg px-4 py-1.5 text-[12px] font-semibold text-white ${
              destructive
                ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                : 'bg-[#16A34A] hover:bg-[#15803D]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
