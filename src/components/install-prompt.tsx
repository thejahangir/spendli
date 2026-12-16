"use client";

import { useEffect, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  BellRing,
  Check,
  Copy,
  Download,
  ExternalLink,
  Feather,
  Zap,
} from "lucide-react";
import { InstallSteps } from "@/components/install-guide";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  askToInstall,
  chromeAddress,
  closeInstallPrompt,
  rememberInstalled,
  shouldPromptInstall,
  useInstall,
} from "@/lib/install";

const REASONS = [
  { Icon: Zap, text: "Opens with one tap, on the full screen" },
  { Icon: BellRing, text: "Can alert you about bills, even when closed" },
  { Icon: Feather, text: "Free, and takes very little space" },
];

/**
 * Asks people who use Spendli in a phone browser to install it. It covers the
 * whole screen, but there is always a way past it.
 */
export function InstallPrompt({ ready }: { ready: boolean }) {
  const { canAsk, isIos, insideOtherApp } = useInstall();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"ask" | "steps" | "done">("ask");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (ready && shouldPromptInstall()) setOpen(true);
  }, [ready]);

  function close() {
    closeInstallPrompt();
    setOpen(false);
  }

  async function install() {
    if (!canAsk) return setView("steps");
    const answer = await askToInstall();
    if (answer === "accepted") setView("done");
    else if (answer === "failed") setView("steps");
    else close();
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
    } catch {
      // The address is also written on the screen
    }
  }

  // The browser may be ready to ask only after the steps are on the screen
  const showSteps = view === "steps" && !canAsk;

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          // Keeps the ring off the button until a keyboard is used
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement | null)?.focus();
          }}
          className="spendli-install fixed inset-0 z-[150] flex flex-col overflow-y-auto bg-[radial-gradient(circle_at_100%_0%,#9e0059_0%,transparent_55%),linear-gradient(160deg,#4c14b3_0%,#390099_60%)] focus:outline-none"
        >
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-6 text-center text-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/pwa-192.png"
              alt=""
              width={80}
              height={80}
              className="h-20 w-20 rounded-[22px] shadow-[0_12px_28px_-8px_rgba(0,0,0,0.55)] ring-1 ring-white/25"
            />
            <DialogPrimitive.Title className="mt-5 text-2xl font-medium leading-tight">
              {view === "done"
                ? "Spendli is on its way"
                : "Get the Spendli app"}
            </DialogPrimitive.Title>
            <p className="mt-2 max-w-[18rem] text-[15px] leading-snug text-white/90">
              {view === "done"
                ? "In a few seconds you will find it on your home screen or with your other apps. Open it from there."
                : "Spendli works best as an app on your phone. Adding it takes a few seconds."}
            </p>
          </div>

          <div className="mx-auto w-full max-w-lg shrink-0 rounded-t-3xl bg-[#FFFFFF] px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-6">
            {view === "done" ? (
              <Button size="lg" className="mb-2 w-full" onClick={close}>
                <Check />
                Okay
              </Button>
            ) : (
              <>
                {insideOtherApp ? (
                  <p className="text-sm leading-relaxed text-[#000000]">
                    {isIos
                      ? "You opened Spendli inside another app, so it cannot be installed from here. Copy the link and open it in Safari."
                      : "You opened Spendli inside another app, so it cannot be installed from here. Open it in Chrome first."}
                    {isIos && (
                      <span className="mt-2 block break-all font-medium">
                        {window.location.origin}
                      </span>
                    )}
                  </p>
                ) : showSteps ? (
                  <InstallSteps isIos={isIos} />
                ) : (
                  <ul className="space-y-3">
                    {REASONS.map(({ Icon, text }) => (
                      <li
                        key={text}
                        className="flex items-center gap-3 text-sm text-[#000000]"
                      >
                        <span
                          aria-hidden
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#390099]/10 text-[#390099]"
                        >
                          <Icon className="h-5 w-5" />
                        </span>
                        {text}
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-6 space-y-2">
                  {insideOtherApp ? (
                    isIos ? (
                      <Button
                        size="lg"
                        className="w-full"
                        onClick={() => void copyLink()}
                      >
                        {copied ? <Check /> : <Copy />}
                        {copied ? "Link copied" : "Copy the link"}
                      </Button>
                    ) : (
                      <a
                        href={chromeAddress()}
                        className={buttonVariants({
                          size: "lg",
                          className: "w-full",
                        })}
                      >
                        <ExternalLink />
                        Open in Chrome
                      </a>
                    )
                  ) : showSteps ? (
                    <Button
                      size="lg"
                      className="w-full"
                      onClick={() => {
                        rememberInstalled();
                        close();
                      }}
                    >
                      <Check />I have added it
                    </Button>
                  ) : (
                    <Button
                      size="lg"
                      className="w-full"
                      onClick={() => void install()}
                    >
                      <Download />
                      Install Spendli
                    </Button>
                  )}
                  <button
                    type="button"
                    onClick={close}
                    className="min-h-[44px] w-full rounded-xl text-sm text-[#000000]/75 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#390099]"
                  >
                    Not now, use the browser
                  </button>
                </div>
              </>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
