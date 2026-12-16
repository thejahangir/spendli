"use client";

import { useEffect, useState } from "react";
import { Download, WifiOff } from "lucide-react";
import { InstallGuide } from "@/components/install-guide";
import { askToInstall, useInstall } from "@/lib/install";

export function PWAInstallButton() {
  const { installed, canAsk, isIos } = useInstall();
  const [guideOpen, setGuideOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    const update = () => setIsOffline(!window.navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return (
    <>
      {isOffline && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ff0054]/10 px-3 py-1.5 text-xs font-medium text-[#ff0054]">
          <WifiOff className="h-3.5 w-3.5" />
          Offline
        </span>
      )}

      {!installed && (canAsk || isIos) && (
        <button
          type="button"
          onClick={() => (canAsk ? void askToInstall() : setGuideOpen(true))}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#390099]/10 px-3.5 py-1.5 text-xs font-medium text-[#390099] transition-colors hover:bg-[#390099]/20"
        >
          <Download className="h-3.5 w-3.5" />
          Install App
        </button>
      )}

      <InstallGuide
        isIos={isIos}
        open={guideOpen}
        onOpenChange={setGuideOpen}
      />
    </>
  );
}
