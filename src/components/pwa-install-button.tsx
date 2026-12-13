"use client";

import { useEffect, useState } from "react";
import { Download, Smartphone, WifiOff } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export function PWAInstallButton() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      Boolean((window.navigator as any).standalone);
    setIsInstalled(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIos(/iphone|ipad|ipod/.test(ua));

    setIsOffline(!window.navigator.onLine);

    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  async function handleInstallClick() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
      }
      return;
    }

    if (isIos) {
      setIosGuideOpen(true);
    }
  }

  return (
    <>
      {isOffline && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ff0054]/10 px-3 py-1.5 text-xs font-medium text-[#ff0054]">
          <WifiOff className="h-3.5 w-3.5" />
          Offline
        </span>
      )}

      {!isInstalled && (deferredPrompt || isIos) && (
        <button
          type="button"
          onClick={handleInstallClick}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#390099]/10 px-3.5 py-1.5 text-xs font-medium text-[#390099] transition-colors hover:bg-[#390099]/20"
        >
          <Download className="h-3.5 w-3.5" />
          Install App
        </button>
      )}

      <Dialog open={iosGuideOpen} onOpenChange={setIosGuideOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-[#390099]" />
              Install Spendli on iPhone / iPad
            </DialogTitle>
          </DialogHeader>
          <ol className="mt-3 list-decimal space-y-2.5 pl-5 text-sm font-normal text-[#000000]">
            <li>
              Tap the <span className="font-medium">Share</span> button at the
              bottom of Safari.
            </li>
            <li>
              Scroll down and tap{" "}
              <span className="font-medium">Add to Home Screen</span>.
            </li>
            <li>
              Tap <span className="font-medium">Add</span> — Spendli will open
              like a native app!
            </li>
          </ol>
        </DialogContent>
      </Dialog>
    </>
  );
}
