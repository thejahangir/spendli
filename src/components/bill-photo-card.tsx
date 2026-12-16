"use client";

import { primaryLook } from "@/components/ui/button";
import { useRef } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Images,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface BillPhotoCardProps {
  previewUrl: string | null;
  scanning: boolean;
  message: string | null;
  error: string | null;
  /** Shown under the picture */
  note?: string | null;
  onFile: (file: File) => void;
  onRetry: () => void;
  onRemove: () => void;
}

const secondaryButton =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#DFE3E8] bg-[#FFFFFF] px-3 text-xs font-medium text-[#000000] transition-colors hover:bg-[#F8F9FA] disabled:opacity-50 sm:text-sm";

export function BillPhotoCard({
  previewUrl,
  scanning,
  message,
  error,
  note,
  onFile,
  onRetry,
  onRemove,
}: BillPhotoCardProps) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Clear it so picking the same photo again still works
    e.target.value = "";
    if (file) onFile(file);
  }

  return (
    <Card>
      <CardHeader className="p-4 pb-3 sm:p-6 sm:pb-3">
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-[#390099]" />
          Read a bill or a payment
        </CardTitle>
        <p className="text-xs font-normal text-[#000000]/75">
          Take a photo of a bill, or choose a screenshot of a UPI payment.
          Spendli fills in the details and you check them before saving.
        </p>
      </CardHeader>
      <CardContent className="space-y-3 p-4 pt-0 sm:p-6 sm:pt-0">
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleChange}
        />
        <input
          ref={galleryRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleChange}
        />

        {!previewUrl ? (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => cameraRef.current?.click()}
              className={`flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-2xl p-3 text-sm font-medium ${primaryLook}`}
            >
              <Camera className="h-6 w-6" />
              Take Photo
            </button>
            <button
              type="button"
              onClick={() => galleryRef.current?.click()}
              className="flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-[#390099]/40 bg-[#F8F9FA] p-3 text-sm font-medium text-[#390099] transition-colors hover:bg-[#390099]/10"
            >
              <Images className="h-6 w-6" />
              Choose from Gallery
            </button>
          </div>
        ) : (
          <>
            <div className="rounded-xl border border-[#DFE3E8] bg-[#F8F9FA] p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Your picture"
                className={`max-h-48 w-full rounded-lg object-contain ${
                  scanning ? "animate-pulse" : ""
                }`}
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={scanning}
                onClick={onRetry}
                className={secondaryButton}
              >
                <RefreshCw className="h-4 w-4" />
                Try again
              </button>
              <button
                type="button"
                disabled={scanning}
                onClick={() => galleryRef.current?.click()}
                className={secondaryButton}
              >
                <Images className="h-4 w-4" />
                Change
              </button>
              <button
                type="button"
                onClick={onRemove}
                className={secondaryButton}
              >
                <Trash2 className="h-4 w-4" />
                Remove
              </button>
            </div>
            {note && <p className="text-xs text-[#000000]/75">{note}</p>}
          </>
        )}

        <div aria-live="polite">
          {scanning ? (
            <p className="flex items-center gap-2 text-sm font-medium text-[#390099]">
              <Sparkles className="h-4 w-4 animate-pulse" />
              Reading your picture...
            </p>
          ) : error ? (
            <p className="flex items-start gap-2 rounded-xl bg-[#ff0054]/10 p-3 text-sm font-medium text-[#ff0054]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </p>
          ) : message ? (
            <p className="flex items-start gap-2 rounded-xl bg-[#008000]/10 p-3 text-sm font-medium text-[#008000]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              {message}
            </p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
