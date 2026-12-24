"use client";

import { useEffect, useState } from "react";
import { CloudOff, Wifi } from "lucide-react";
import { AddTab } from "@/components/tabs/add-tab";
import { Button } from "@/components/ui/button";
import { WaitingSpendsNote } from "@/components/waiting-spends-note";
import type { LastHome } from "@/lib/last-home";

interface OfflineScreenProps {
  home: LastHome;
  onTryNow: () => Promise<void>;
  /** Opens the whole app */
  onOpen: () => void;
}

/**
 * Spendli was opened without internet. Adding a spend still works. It stays
 * until the person leaves, so nothing they are typing is lost.
 */
export function OfflineScreen({ home, onTryNow, onOpen }: OfflineScreenProps) {
  const [isOnline, setIsOnline] = useState(false);
  useEffect(() => {
    const check = () => setIsOnline(navigator.onLine);
    check();
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    return () => {
      window.removeEventListener("online", check);
      window.removeEventListener("offline", check);
    };
  }, []);
  const Icon = isOnline ? Wifi : CloudOff;

  return (
    <div className="min-h-screen bg-[#F4F6F8] pb-28 text-[#000000]">
      <div className="mx-auto max-w-5xl">
        <div className="px-4 pt-4 sm:px-6 lg:px-8 xl:px-10">
          <div className="flex items-center gap-3 rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] p-4">
            <Icon className="h-6 w-6 shrink-0 text-[#390099]" />
            <div role="status" className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[#000000]">
                {isOnline ? "Internet is back" : "No internet"}
              </p>
              <p className="text-sm text-[#000000]/75">
                {isOnline
                  ? "Open Spendli to see everything."
                  : "You can still add a spend. It is saved when the internet is back."}
              </p>
            </div>
            <Button type="button" size="sm" className="shrink-0" onClick={onOpen}>
              {isOnline ? "Open" : "Try Again"}
            </Button>
          </div>
        </div>
        <WaitingSpendsNote onTryNow={onTryNow} />
        <main className="px-4 pt-4 sm:px-6 lg:px-8 xl:px-10">
          <AddTab
            profile={home.profile}
            household={home.household}
            jars={home.jars}
            recentExpenses={home.expenses}
            onExpenseAdded={async () => {}}
          />
        </main>
      </div>
    </div>
  );
}
