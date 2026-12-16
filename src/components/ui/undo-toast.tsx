"use client";

import { useEffect } from "react";
import { AlertCircle, CheckCircle2, RotateCcw, X } from "lucide-react";

export interface UndoToastState {
  id: string;
  message: string;
  tone?: "default" | "success" | "error";
  onUndo?: () => void;
}

interface UndoToastProps {
  toast: UndoToastState | null;
  onDismiss: () => void;
  durationMs?: number;
}

export function UndoToast({
  toast,
  onDismiss,
  durationMs = 5000,
}: UndoToastProps) {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      onDismiss();
    }, durationMs);
    return () => clearTimeout(timer);
  }, [toast, durationMs, onDismiss]);

  if (!toast) return null;

  const isError = toast.tone === "error";
  const isSuccess = toast.tone === "success";

  return (
    <div
      role="status"
      aria-live="polite"
      className="page-toast fixed bottom-24 left-1/2 z-50 flex w-[92vw] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] px-4 py-3 text-[#000000] shadow-[0_14px_34px_-8px_rgba(15,23,42,0.28)] transition-all duration-200 md:bottom-6"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {isError ? (
          <AlertCircle className="h-5 w-5 shrink-0 text-[#c00c0c]" />
        ) : (
          <CheckCircle2
            className={`h-5 w-5 shrink-0 ${
              isSuccess ? "text-[#008000]" : "text-[#1e96fc]"
            }`}
          />
        )}
        <p className="truncate text-sm font-medium text-[#000000]">
          {toast.message}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {toast.onUndo && (
          <button
            type="button"
            onClick={() => {
              toast.onUndo?.();
              onDismiss();
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1e96fc]/10 px-3.5 text-xs font-medium text-[#1e96fc] transition-colors hover:bg-[#1e96fc] hover:text-[#FFFFFF]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Undo
          </button>
        )}
        <button
          type="button"
          aria-label="Close notification"
          onClick={onDismiss}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#000000]/60 transition-colors hover:bg-[#F8F9FA] hover:text-[#000000]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
