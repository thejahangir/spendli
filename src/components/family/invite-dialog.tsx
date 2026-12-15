"use client";

import { useMemo, useState } from "react";
import qrcode from "qrcode-generator";
import { Check, Copy, MessageCircle, RefreshCw, Share2 } from "lucide-react";
import { ErrorNote, useSaving } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { inviteText, joinLink } from "@/lib/family";
import { getNewCode } from "@/lib/family-actions";
import { buildWhatsAppUrl } from "@/lib/utils";
import type { Household } from "@/types/database";
import { Collapse } from "@/components/ui/collapse";

/** Dark squares on white in both themes, as phones need that to read it. */
function QrCode({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    const count = qr.getModuleCount();
    let d = "";
    for (let y = 0; y < count; y++) {
      for (let x = 0; x < count; x++) {
        if (qr.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
      }
    }
    return { size: count + 8, path: d };
  }, [text]);
  return (
    <svg
      role="img"
      aria-label="Code to scan with a phone camera"
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="mx-auto h-44 w-44 rounded-xl"
    >
      <rect width={size} height={size} fill="#ffffff" />
      <path d={path} fill="#000000" />
    </svg>
  );
}

interface InviteDialogProps {
  household: Household;
  /** Family heads can replace the code */
  canReplace: boolean;
  /** New people wait for a yes */
  asksFirst: boolean;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

export function InviteDialog({
  household,
  canReplace,
  asksFirst,
  onClose,
  onRefresh,
}: InviteDialogProps) {
  const [newCode, setNewCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState(false);
  const { saving, error, setError, save } = useSaving(
    "Could not get a new code. Check your internet and try again."
  );
  const code = newCode ?? household.invite_code;
  const text = inviteText(household.name, code);

  async function copy() {
    setError(null);
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Could not copy. Please write the code down.");
    }
  }

  async function share() {
    try {
      await navigator.share({ text });
    } catch {
      // The person closed the share screen
    }
  }

  async function replace() {
    const ok = await save(async () => {
      setNewCode(await getNewCode());
    });
    if (!ok) return;
    setAsking(false);
    await onRefresh();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Invite to {household.name}</DialogTitle>
          <p className="text-sm text-[#000000]/75">
            {asksFirst
              ? "They ask to join, and a family head says yes."
              : "They join as soon as they use the code."}
          </p>
        </DialogHeader>

        <div className="mt-4 space-y-4">
          <div className="rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA] p-4 text-center">
            <QrCode text={joinLink(code)} />
            <p className="mt-2 text-xs text-[#000000]/75">
              Is the person next to you? Let them scan this.
            </p>
            <p className="mt-3 text-xs text-[#000000]/75">Family code</p>
            <p
              aria-live="polite"
              className="text-3xl font-medium tracking-[0.2em] text-[#000000]"
            >
              {code}
            </p>
          </div>

          <a
            href={buildWhatsAppUrl(text)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#390099] px-6 text-base font-medium text-[#FFFFFF] shadow-sm hover:bg-[#2a0073]"
          >
            <MessageCircle className="h-5 w-5" />
            Send on WhatsApp
          </a>
          <div className="flex gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={copy}
              className="flex-1 px-2 text-sm sm:text-sm"
            >
              {copied ? (
                <Check className="h-4 w-4 text-[#008000]" />
              ) : (
                <Copy className="h-4 w-4 text-[#390099]" />
              )}
              {copied ? "Copied" : "Copy code"}
            </Button>
            {typeof navigator !== "undefined" && "share" in navigator && (
              <Button
                type="button"
                variant="outline"
                onClick={share}
                className="flex-1 px-2 text-sm sm:text-sm"
              >
                <Share2 className="h-4 w-4 text-[#390099]" />
                Other ways
              </Button>
            )}
          </div>

          {canReplace && (
            <>
              <Collapse open={asking}>
                <div className="space-y-3 rounded-xl border border-[#DFE3E8] p-3">
                  <p className="text-sm text-[#000000]">
                    The old code, its links and the people waiting with it will
                    stop working. Nobody in your family is affected.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={saving}
                      onClick={() => setAsking(false)}
                      className="px-2 text-sm sm:text-sm"
                    >
                      Keep old code
                    </Button>
                    <Button
                      type="button"
                      disabled={saving}
                      onClick={replace}
                      className="px-2 text-sm sm:text-sm"
                    >
                      {saving ? "Changing..." : "Change code"}
                    </Button>
                  </div>
                </div>
              </Collapse>
              <Collapse open={!asking}>
                <button
                  type="button"
                  onClick={() => setAsking(true)}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 text-sm font-medium text-[#390099]"
                >
                  <RefreshCw className="h-4 w-4" />
                  Get a new code
                </button>
              </Collapse>
            </>
          )}
          <ErrorNote text={error} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
