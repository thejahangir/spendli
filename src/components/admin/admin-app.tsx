"use client";

import { useEffect, useState, type ComponentType } from "react";
import {
  Activity,
  ClipboardList,
  Clock,
  Gauge,
  Globe,
  House,
  KeyRound,
  LayoutGrid,
  LogOut,
  Megaphone,
  TrendingUp,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  AnnouncementsPage,
  RecordPage,
} from "@/components/admin/message-pages";
import {
  FeaturesPage,
  GrowthPage,
  HealthPage,
  OverviewPage,
  ScreenTimePage,
  VisitorsPage,
} from "@/components/admin/number-pages";
import { FamiliesPage, UsersPage } from "@/components/admin/people-pages";
import { Pill } from "@/components/budgets/parts";
import { ChangePasswordModal } from "@/components/change-password-modal";
import { openAdmin } from "@/lib/admin";
import { createClient } from "@/lib/supabase/client";

interface AdminPageInfo {
  id: string;
  label: string;
  detail: string;
  icon: LucideIcon;
  Page: ComponentType<{ days: number }>;
  /** Shows numbers of the chosen days */
  hasDays?: boolean;
}

const PAGES: AdminPageInfo[] = [
  {
    id: "overview",
    label: "Overview",
    detail: "How Spendli is doing right now",
    icon: LayoutGrid,
    Page: OverviewPage,
    hasDays: true,
  },
  {
    id: "users",
    label: "Users",
    detail: "Everyone with an account, and help for them",
    icon: Users,
    Page: UsersPage,
  },
  {
    id: "families",
    label: "Families",
    detail: "Family homes and how active they are",
    icon: House,
    Page: FamiliesPage,
  },
  {
    id: "time",
    label: "Screen Time",
    detail: "How long and when people use Spendli",
    icon: Clock,
    Page: ScreenTimePage,
    hasDays: true,
  },
  {
    id: "features",
    label: "Feature Use",
    detail: "Which pages people open most and least",
    icon: Gauge,
    Page: FeaturesPage,
    hasDays: true,
  },
  {
    id: "visitors",
    label: "Visitors",
    detail: "Who opens the website, from where and on what",
    icon: Globe,
    Page: VisitorsPage,
    hasDays: true,
  },
  {
    id: "growth",
    label: "Growth",
    detail: "Do new people start using it, and do they come back?",
    icon: TrendingUp,
    Page: GrowthPage,
    hasDays: true,
  },
  {
    id: "health",
    label: "App Health",
    detail: "Errors, photo reading and alerts",
    icon: Activity,
    Page: HealthPage,
    hasDays: true,
  },
  {
    id: "messages",
    label: "Announcements",
    detail: "Tell something to every user",
    icon: Megaphone,
    Page: AnnouncementsPage,
  },
  {
    id: "record",
    label: "Admin Record",
    detail: "Who did what in this admin area",
    icon: ClipboardList,
    Page: RecordPage,
  },
];

const RANGES = [7, 30, 90];

const menuButton =
  "flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium transition-colors";

export function AdminApp({ email }: { email: string }) {
  const [pageId, setPageId] = useState(PAGES[0].id);
  const [days, setDays] = useState(30);
  const [changing, setChanging] = useState(false);
  const { label, detail, Page, hasDays } =
    PAGES.find((p) => p.id === pageId) ?? PAGES[0];

  useEffect(() => {
    void openAdmin().catch(() => {});
    // The page stays where it was after a reload
    const follow = () =>
      setPageId(window.location.hash.slice(1) || PAGES[0].id);
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);

  async function logOut() {
    await createClient().auth.signOut({ scope: "local" });
    window.location.replace("/admin");
  }

  return (
    <div className="flex min-h-screen min-w-[1024px] bg-[#F4F6F8] text-[#000000]">
      <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col border-r border-[#DFE3E8] bg-[#FFFFFF]">
        <div className="flex items-center gap-3 px-5 py-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/pwa-192.png"
            alt=""
            className="h-10 w-10 rounded-xl"
          />
          <div>
            <p className="font-medium leading-tight">Spendli</p>
            <p className="text-xs text-[#000000]/75">Super Admin</p>
          </div>
        </div>
        <nav
          aria-label="Admin pages"
          className="flex-1 space-y-1 overflow-y-auto px-3"
        >
          {PAGES.map(({ id, label: name, icon: Icon }) => (
            <a
              key={id}
              href={`#${id}`}
              aria-current={id === pageId ? "page" : undefined}
              className={`${menuButton} ${
                id === pageId
                  ? "bg-[#9e0059]/10 text-[#9e0059]"
                  : "hover:bg-[#F4F6F8]"
              }`}
            >
              <Icon aria-hidden className="h-4 w-4 shrink-0 text-[#9e0059]" />
              {name}
            </a>
          ))}
        </nav>
        <div className="space-y-1 border-t border-[#DFE3E8] p-3">
          <p className="truncate px-3 py-1 text-xs text-[#000000]/75">
            {email}
          </p>
          <button
            type="button"
            onClick={() => setChanging(true)}
            className={`${menuButton} hover:bg-[#F4F6F8]`}
          >
            <KeyRound aria-hidden className="h-4 w-4 shrink-0" />
            Change password
          </button>
          <button
            type="button"
            onClick={logOut}
            className={`${menuButton} hover:bg-[#F4F6F8]`}
          >
            <LogOut aria-hidden className="h-4 w-4 shrink-0" />
            Log Out
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 p-8">
        <div className="mx-auto max-w-[1400px]">
          <div className="mb-6 flex items-end justify-between gap-6">
            <div>
              <h1 className="text-2xl font-medium">{label}</h1>
              <p className="mt-1 text-sm text-[#000000]/75">{detail}</p>
            </div>
            {hasDays && (
              <div role="group" aria-label="Which days" className="flex gap-2">
                {RANGES.map((n) => (
                  <Pill key={n} active={days === n} onClick={() => setDays(n)}>
                    {n} days
                  </Pill>
                ))}
              </div>
            )}
          </div>
          <Page key={pageId} days={days} />
        </div>
      </main>
      <ChangePasswordModal open={changing} onOpenChange={setChanging} />
    </div>
  );
}
