"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { ErrorNote, useSaving } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { savePhoto } from "@/lib/profile-actions";

/** The round frame on screen, and the saved photo, in pixels */
const FRAME = 240;
const SAVED = 512;

const KEY_STEPS: Record<string, [number, number]> = {
  ArrowLeft: [-8, 0],
  ArrowRight: [8, 0],
  ArrowUp: [0, -8],
  ArrowDown: [0, 8],
};

interface PhotoDialogProps {
  userId: string;
  file: File;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

/** Shows the chosen photo, to move and zoom it before it is saved */
export function PhotoDialog({
  userId,
  file,
  onClose,
  onRefresh,
}: PhotoDialogProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const grab = useRef<{ x: number; y: number } | null>(null);
  const [url, setUrl] = useState<string>();
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [broken, setBroken] = useState(false);
  const [zoom, setZoom] = useState(1);
  // The middle of the frame, as a part of the photo from 0 to 1
  const [middle, setMiddle] = useState({ x: 0.5, y: 0.5 });
  const { saving, error, save } = useSaving(
    "Photo not saved. Check your internet and try again."
  );

  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);

  const scale = size ? (FRAME / Math.min(size.w, size.h)) * zoom : 1;
  const shown = {
    w: (size?.w ?? FRAME) * scale,
    h: (size?.h ?? FRAME) * scale,
  };
  // The photo always fills the frame
  const keepIn = (part: number, length: number) => {
    const edge = FRAME / 2 / length;
    return Math.min(1 - edge, Math.max(edge, part));
  };
  const x = keepIn(middle.x, shown.w);
  const y = keepIn(middle.y, shown.h);
  const moveBy = (dx: number, dy: number) =>
    setMiddle((now) => ({
      x: keepIn(now.x, shown.w) - dx / shown.w,
      y: keepIn(now.y, shown.h) - dy / shown.h,
    }));

  function drag(e: PointerEvent) {
    if (!grab.current) return;
    moveBy(e.clientX - grab.current.x, e.clientY - grab.current.y);
    grab.current = { x: e.clientX, y: e.clientY };
  }

  function moveWithKeys(e: KeyboardEvent) {
    const step = KEY_STEPS[e.key];
    if (!step) return;
    e.preventDefault();
    moveBy(...step);
  }

  async function submit() {
    const img = imgRef.current;
    if (!img || !size) return;
    const ok = await save(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = SAVED;
      canvas.height = SAVED;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("No canvas");
      // See-through pictures get a white back instead of a black one
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, SAVED, SAVED);
      const part = FRAME / scale;
      const left = x * size.w - part / 2;
      const top = y * size.h - part / 2;
      ctx.drawImage(img, left, top, part, part, 0, 0, SAVED, SAVED);
      await savePhoto(userId, canvas);
    });
    if (!ok) return;
    onClose();
    await onRefresh();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Your photo</DialogTitle>
        </DialogHeader>
        <div className="mt-3 space-y-4">
          {broken ? (
            <p role="alert" className="text-sm text-[#000000]">
              This photo cannot be opened. Please choose another one.
            </p>
          ) : (
            <>
              <div
                role="group"
                tabIndex={0}
                aria-label="Photo. Drag it, or use the arrow keys, to move it."
                onKeyDown={moveWithKeys}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  grab.current = { x: e.clientX, y: e.clientY };
                }}
                onPointerMove={drag}
                onPointerUp={() => {
                  grab.current = null;
                }}
                onPointerCancel={() => {
                  grab.current = null;
                }}
                style={{ width: FRAME, height: FRAME }}
                className="relative mx-auto cursor-move touch-none select-none overflow-hidden rounded-full bg-[#F4F6F8] ring-1 ring-[#919EAB]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#390099]"
              >
                {url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    ref={imgRef}
                    src={url}
                    alt=""
                    draggable={false}
                    onLoad={(e) =>
                      setSize({
                        w: e.currentTarget.naturalWidth,
                        h: e.currentTarget.naturalHeight,
                      })
                    }
                    onError={() => setBroken(true)}
                    style={{
                      width: shown.w,
                      height: shown.h,
                      left: FRAME / 2 - x * shown.w,
                      top: FRAME / 2 - y * shown.h,
                    }}
                    className={`absolute max-w-none ${size ? "" : "opacity-0"}`}
                  />
                )}
              </div>
              <div className="text-center text-sm text-[#000000]">
                <p>Drag the photo to move it. Slide to make it bigger.</p>
                <input
                  type="range"
                  aria-label="Photo size"
                  min={1}
                  max={3}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => {
                    setMiddle({ x, y });
                    setZoom(Number(e.target.value));
                  }}
                  className="h-11 w-full max-w-[240px] cursor-pointer accent-[#9e0059]"
                />
              </div>
            </>
          )}
          <ErrorNote text={error} />
          <div className="grid grid-cols-2 gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={saving || !size || broken}
              onClick={submit}
            >
              {saving ? "Saving..." : "Use Photo"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
