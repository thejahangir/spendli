"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BarChart3,
  Calendar,
  CalendarClock,
  Home,
  Menu,
  Package,
  PlusCircle,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import type {
  AISuggestion,
  BudgetJar,
  Expense,
  GoalJar,
  Household,
  MarketRequest,
  PantryCycle,
  PriceBookEntry,
  Profile,
  RecurringSubscription,
  ShoppingItem,
  Vendor,
} from "@/types/database";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { formatCurrency, getMonthRange } from "@/lib/utils";
import { AuthScreen } from "@/components/auth/auth-screen";
import { OnboardingScreen } from "@/components/onboarding/onboarding-screen";
import { HomeTab, type AppTabId } from "@/components/tabs/home-tab";
import { AddTab } from "@/components/tabs/add-tab";
import { ForecastTab } from "@/components/tabs/forecast-tab";
import { JarsTab } from "@/components/tabs/jars-tab";
import { VendorsTab } from "@/components/tabs/vendors-tab";
import { ShoppingTab } from "@/components/tabs/shopping-tab";
import { MarketTab } from "@/components/tabs/market-tab";
import { ReportsTab } from "@/components/tabs/reports-tab";
import { FamilyTab } from "@/components/tabs/family-tab";
import { ProfileView } from "@/components/profile-view";
import { NotificationsDrawer } from "@/components/notifications-drawer";
import { UserAvatarMenu } from "@/components/user-avatar-menu";
import { AskSpendliPanel } from "@/components/ask-spendli-card";
import { PWAInstallButton } from "@/components/pwa-install-button";
import { Card, CardContent } from "@/components/ui/card";
import { DashboardSkeleton } from "@/components/ui/skeleton-card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const DESKTOP_NAV_ITEMS: Array<{
  id: AppTabId;
  label: string;
  icon: typeof Home;
  iconBg: string;
  iconColor: string;
}> = [
  {
    id: "home",
    label: "Home",
    icon: Home,
    iconBg: "bg-[#9e0059]/10",
    iconColor: "text-[#9e0059]",
  },
  {
    id: "add",
    label: "Add Spend",
    icon: PlusCircle,
    iconBg: "bg-[#9e0059]/10",
    iconColor: "text-[#9e0059]",
  },
  {
    id: "jars",
    label: "Monthly Budgets",
    icon: Package,
    iconBg: "bg-[#9e0059]/10",
    iconColor: "text-[#9e0059]",
  },
  {
    id: "vendors",
    label: "Bill & Payment",
    icon: CalendarClock,
    iconBg: "bg-[#9e0059]/10",
    iconColor: "text-[#9e0059]",
  },
  {
    id: "shopping",
    label: "Shopping List",
    icon: ShoppingCart,
    iconBg: "bg-[#9e0059]/10",
    iconColor: "text-[#9e0059]",
  },
  {
    id: "market",
    label: "Bring Home",
    icon: ShoppingBag,
    iconBg: "bg-[#9e0059]/10",
    iconColor: "text-[#9e0059]",
  },
  {
    id: "reports",
    label: "Past Months",
    icon: BarChart3,
    iconBg: "bg-[#9e0059]/10",
    iconColor: "text-[#9e0059]",
  },
  {
    id: "family",
    label: "Family",
    icon: Users,
    iconBg: "bg-[#9e0059]/10",
    iconColor: "text-[#9e0059]",
  },
  {
    id: "forecast",
    label: "Upcoming Bills",
    icon: Sparkles,
    iconBg: "bg-[#9e0059]/10",
    iconColor: "text-[#9e0059]",
  },
];

const MOBILE_BOTTOM_NAV_ITEMS: Array<{
  id: AppTabId;
  label: string;
  icon: typeof Home;
}> = [
  { id: "home", label: "Home", icon: Home },
  { id: "add", label: "Add", icon: PlusCircle },
  { id: "market", label: "Bring Home", icon: ShoppingBag },
  { id: "profile", label: "Me", icon: Users },
];

export function SpendliApp() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [household, setHousehold] = useState<Household | null>(null);
  const [members, setMembers] = useState<Profile[]>([]);
  const [jars, setJars] = useState<BudgetJar[]>([]);
  const [allExpenses, setAllExpenses] = useState<Expense[]>([]);
  const [suggestions, setSuggestions] = useState<AISuggestion[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [shoppingList, setShoppingList] = useState<ShoppingItem[]>([]);
  const [marketRequests, setMarketRequests] = useState<MarketRequest[]>([]);
  const [subscriptions, setSubscriptions] = useState<RecurringSubscription[]>([]);
  const [pantryCycles, setPantryCycles] = useState<PantryCycle[]>([]);
  const [goalJars, setGoalJars] = useState<GoalJar[]>([]);
  const [priceBookEntries, setPriceBookEntries] = useState<PriceBookEntry[]>([]);
  const subscriptionScanDoneRef = useRef(false);
  const [liveBanner, setLiveBanner] = useState<{
    title: string;
    tone: "blue" | "green";
  } | null>(null);
  const [activeTab, setActiveTab] = useState<AppTabId>("home");
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [liveSyncPulsing, setLiveSyncPulsing] = useState(false);

  const triggerSyncPulse = useCallback(() => {
    setLiveSyncPulsing(true);
    setTimeout(() => {
      setLiveSyncPulsing(false);
    }, 2400);
  }, []);

  useEffect(() => {
    setMounted(true);
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem("spendli_theme");
      document.documentElement.classList.toggle("dark", saved === "dark");
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      document.documentElement.scrollTop = 0;
    }
  }, [activeTab]);

  const monthRange = getMonthRange();

  const loadWorkspace = useCallback(async () => {
    setLoadError(null);
    if (!isSupabaseConfigured()) {
      setUserId(null);
      setLoading(false);
      return;
    }

    try {
      const supabase = createClient();
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        setUserId(null);
        setProfile(null);
        setHousehold(null);
        return;
      }

      setUserId(user.id);

      const { data: profileRow, error: profileError } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError) {
        setLoadError(profileError.message);
        return;
      }

      const currentProfile: Profile = profileRow || {
        id: user.id,
        full_name:
          (user.user_metadata?.full_name as string) ||
          user.email?.split("@")[0] ||
          "Family Member",
        avatar_url: null,
        phone_number: (user.user_metadata?.phone_number as string) || null,
        household_id: null,
        created_at: new Date().toISOString(),
      };
      setProfile(currentProfile);

      if (!currentProfile.household_id) {
        setHousehold(null);
        return;
      }

      const hId = currentProfile.household_id;
      const sixtyDaysAgo = new Date();
      sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 62);
      const sixtyIso = `${sixtyDaysAgo.getFullYear()}-${String(
        sixtyDaysAgo.getMonth() + 1
      ).padStart(2, "0")}-${String(sixtyDaysAgo.getDate()).padStart(2, "0")}`;

      const [
        householdRes,
        membersRes,
        jarsRes,
        expensesRes,
        suggestionsRes,
        vendorsRes,
        shoppingRes,
        marketRes,
        subsRes,
        pantryRes,
        goalsRes,
        priceBookRes,
      ] = await Promise.all([
        supabase.from("households").select("*").eq("id", hId).maybeSingle(),
        supabase
          .from("profiles")
          .select("*")
          .eq("household_id", hId)
          .order("created_at", { ascending: true }),
        supabase
          .from("budget_jars")
          .select("*")
          .eq("household_id", hId)
          .order("created_at", { ascending: true }),
        supabase
          .from("expenses")
          .select("*")
          .eq("household_id", hId)
          .gte("expense_date", sixtyIso)
          .order("expense_date", { ascending: false })
          .order("created_at", { ascending: false }),
        supabase
          .from("ai_suggestions")
          .select("*")
          .eq("household_id", hId)
          .order("expected_date", { ascending: true }),
        supabase
          .from("vendors")
          .select("*")
          .eq("household_id", hId)
          .order("status", { ascending: false })
          .order("due_date", { ascending: true }),
        supabase
          .from("shopping_list")
          .select("*")
          .eq("household_id", hId)
          .order("is_checked", { ascending: true })
          .order("created_at", { ascending: false }),
        supabase
          .from("market_requests")
          .select("*, market_request_items(*)")
          .eq("household_id", hId)
          .order("created_at", { ascending: false }),
        supabase
          .from("recurring_subscriptions")
          .select("*")
          .eq("household_id", hId)
          .order("next_due_date", { ascending: true }),
        supabase
          .from("pantry_cycles")
          .select("*")
          .eq("household_id", hId)
          .order("next_expected_date", { ascending: true }),
        supabase
          .from("goal_jars")
          .select("*")
          .eq("household_id", hId)
          .order("target_date", { ascending: true }),
        supabase
          .from("price_book_entries")
          .select("*")
          .eq("household_id", hId)
          .order("recorded_date", { ascending: false })
          .limit(120),
      ]);

      if (householdRes.error) {
        setLoadError(householdRes.error.message);
        return;
      }

      setHousehold((householdRes.data as Household) || null);
      setMembers((membersRes.data as Profile[]) || []);
      setJars((jarsRes.data as BudgetJar[]) || []);
      const loadedExpenses = (expensesRes.data as Expense[]) || [];
      setAllExpenses(loadedExpenses);
      setSuggestions((suggestionsRes.data as AISuggestion[]) || []);
      setVendors((vendorsRes.data as Vendor[]) || []);
      setShoppingList((shoppingRes.data as ShoppingItem[]) || []);
      setMarketRequests((marketRes.data as MarketRequest[]) || []);
      setSubscriptions((subsRes.data as RecurringSubscription[]) || []);
      setPantryCycles((pantryRes.data as PantryCycle[]) || []);
      setGoalJars((goalsRes.data as GoalJar[]) || []);
      setPriceBookEntries((priceBookRes.data as PriceBookEntry[]) || []);

      if (!subscriptionScanDoneRef.current && loadedExpenses.length > 0) {
        subscriptionScanDoneRef.current = true;
        fetch("/api/detect-subscriptions", { method: "POST" })
          .then((r) => (r.ok ? r.json() : null))
          .then((d: { detectedCount?: number; subscriptions?: RecurringSubscription[] } | null) => {
            if (d?.detectedCount && d.detectedCount > 0 && d.subscriptions) {
              setSubscriptions(d.subscriptions);
            }
          })
          .catch(() => {
            // Silent background check
          });
      }
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : "Unable to connect right now. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const safetyTimer = setTimeout(() => {
      setLoading(false);
    }, 10000);
    loadWorkspace().finally(() => clearTimeout(safetyTimer));
    return () => clearTimeout(safetyTimer);
  }, [loadWorkspace]);

  // Realtime Market Request live alert banner + gentle chime
  useEffect(() => {
    if (!household?.id || !profile?.id) return;

    const playSoftChime = () => {
      try {
        const AudioCtx =
          window.AudioContext ||
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(660, now);
        osc.frequency.setValueAtTime(880, now + 0.12);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.36);
      } catch {
        // Ignore audio restrictions
      }
    };

    const supabase = createClient();
    const memberMap = new Map(members.map((m) => [m.id, m]));

    const channel = supabase
      .channel(`spendli-market-board-${household.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "market_requests",
          filter: `household_id=eq.${household.id}`,
        },
        (payload) => {
          const row = payload.new as MarketRequest;
          if (row.created_by !== profile.id) {
            const who =
              memberMap.get(row.created_by)?.full_name || "Family";
            setLiveBanner({
              title: `${who} asked to Bring Home (${row.title}) • Tap to View`,
              tone: "blue",
            });
            playSoftChime();
          }
          triggerSyncPulse();
          // Brief delay so nested items finish inserting before refresh
          setTimeout(() => {
            loadWorkspace();
          }, 450);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "market_requests",
          filter: `household_id=eq.${household.id}`,
        },
        (payload) => {
          const row = payload.new as MarketRequest;
          const buyerId = row.assigned_to;
          const requesterShouldHear =
            row.status === "completed" &&
            row.created_by === profile.id &&
            buyerId !== profile.id;
          if (requesterShouldHear) {
            const who = buyerId
              ? memberMap.get(buyerId)?.full_name || "Family"
              : "Family";
            setLiveBanner({
              title: `${who} bought your list (${row.title}) • ${formatCurrency(
                Number(row.total_spent || 0)
              )} added`,
              tone: "green",
            });
            playSoftChime();
          }
          triggerSyncPulse();
          loadWorkspace();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "market_request_items",
        },
        () => {
          triggerSyncPulse();
          loadWorkspace();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [household?.id, loadWorkspace, members, profile?.id]);

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    setUserId(null);
    setProfile(null);
    setHousehold(null);
    setActiveTab("home");
  }

  if (loading) {
    return <DashboardSkeleton />;
  }

  if (loadError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F4F6F8] px-6 text-center text-[#000000]">
        <div className="w-full max-w-md rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] p-6 shadow-sm">
          <p className="text-lg font-medium text-[#000000]">
            Could not open your family home
          </p>
          <p className="mt-2 text-sm font-normal text-[#ff0054]">{loadError}</p>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                loadWorkspace();
              }}
              className="min-h-[48px] rounded-xl bg-[#390099] px-5 py-2.5 text-sm font-medium text-[#FFFFFF] hover:bg-[#2a0073]"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="min-h-[48px] rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-5 py-2.5 text-sm font-medium text-[#000000] hover:bg-[#F8F9FA]"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!userId) {
    return <AuthScreen onAuthSuccess={loadWorkspace} />;
  }

  if (!profile?.household_id || !household) {
    return (
      <OnboardingScreen
        userName={profile?.full_name || ""}
        onHouseholdReady={loadWorkspace}
        onSignOut={handleSignOut}
      />
    );
  }

  const monthExpenses = allExpenses.filter(
    (e) =>
      e.expense_date >= monthRange.startIso &&
      e.expense_date <= monthRange.endIso
  );

  const unpaidVendorsCount = vendors.filter((v) => v.status === "unpaid").length;
  const toBuyCount = shoppingList.filter((i) => !i.is_checked).length;
  const openMarketCount = marketRequests.filter(
    (r) => r.status !== "completed"
  ).length;

  const activeNavTitle =
    activeTab === "profile"
      ? "My Profile"
      : DESKTOP_NAV_ITEMS.find((item) => item.id === activeTab)?.label || "Home";

  const sidebarAlertCount = unpaidVendorsCount + openMarketCount;

  function renderSidebarNavItems(onAfterSelect?: () => void) {
    return DESKTOP_NAV_ITEMS.map((item) => {
      const Icon = item.icon;
      const active = activeTab === item.id;
      const activeStyle = active
        ? "bg-[#9e0059]/10 text-[#9e0059]"
        : "text-[#000000] hover:bg-[#F4F6F8]";

      const badge =
        item.id === "vendors" && unpaidVendorsCount > 0
          ? { count: unpaidVendorsCount, color: "bg-[#ff0054] text-[#FFFFFF]" }
          : item.id === "shopping" && toBuyCount > 0
          ? { count: toBuyCount, color: "bg-[#390099]/15 text-[#390099]" }
          : item.id === "market" && openMarketCount > 0
          ? { count: openMarketCount, color: "bg-[#ff0054] text-[#FFFFFF]" }
          : null;

      return (
        <button
          key={item.id}
          type="button"
          onClick={() => {
            setActiveTab(item.id);
            onAfterSelect?.();
          }}
          className={`flex min-h-[48px] w-full items-center justify-between gap-2 rounded-2xl px-3 py-2 text-sm font-medium transition-all ${activeStyle}`}
        >
          <span className="flex items-center gap-3">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors ${
                active
                  ? "bg-[#9e0059]/15 text-[#9e0059]"
                  : `${item.iconBg} ${item.iconColor}`
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
            </span>
            <span>{item.label}</span>
          </span>
          {badge && (
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-medium ${badge.color}`}
            >
              {badge.count}
            </span>
          )}
        </button>
      );
    });
  }

  const mobileSidebarDrawer = mounted
    ? createPortal(
        <>
          {mobileMenuOpen && (
            <div
              className="fixed inset-0 z-[90] bg-black/40 backdrop-blur-[1px] md:hidden"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
          )}

          <aside
            aria-label="Mobile Sidebar Menu"
            aria-hidden={!mobileMenuOpen}
            className={`fixed inset-y-0 left-0 z-[100] flex w-[280px] max-w-[85vw] flex-col border-r border-[#DFE3E8] bg-[#FFFFFF] text-[#000000] shadow-2xl transition-all duration-300 ease-out md:hidden ${
              mobileMenuOpen
                ? "visible translate-x-0 opacity-100"
                : "invisible pointer-events-none -translate-x-full opacity-0"
            }`}
          >
            <div className="flex items-center justify-between gap-2 border-b border-dashed border-[#919EAB]/25 px-4 py-4">
              <div className="flex min-w-0 items-center gap-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/icons/pwa-512.png"
                  alt="Spendli"
                  className="h-10 w-10 shrink-0 rounded-xl object-cover"
                />
                <div className="min-w-0">
                  <p className="text-base font-medium leading-tight text-[#000000]">
                    Spendli
                  </p>
                  <p className="truncate text-xs font-normal text-[#000000]">
                    {household.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#000000] hover:bg-[#F8F9FA]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="px-4 pb-1 pt-3">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#000000]">
                Menu
              </p>
            </div>

            <nav
              aria-label="Mobile Sidebar Navigation"
              className="flex-1 space-y-1 overflow-y-auto px-3 py-1"
            >
              {renderSidebarNavItems(() => setMobileMenuOpen(false))}
            </nav>

            <div className="space-y-2 p-4 pb-6">
              <div className="flex justify-start">
                <PWAInstallButton />
              </div>
              <div className="rounded-2xl border border-[#DFE3E8] bg-[#F4F6F8] p-3.5">
                <div className="flex items-center gap-2 text-xs font-medium text-[#000000]">
                  <Calendar className="h-4 w-4 text-[#390099]" />
                  <span>{monthRange.label}</span>
                </div>
                <p className="mt-1.5 text-xs font-normal text-[#000000]">
                  Signed in as{" "}
                  <span className="font-medium text-[#000000]">
                    {profile.full_name}
                  </span>
                </p>
              </div>
            </div>
          </aside>
        </>,
        document.body
      )
    : null;

  return (
    <div className="flex min-h-screen w-full bg-[#F4F6F8] text-[#000000]">
      {/* Desktop/Tablet Sidebar Navigation */}
      <aside className="hidden md:block md:w-[260px] md:shrink-0 md:border-r md:border-dashed md:border-[#919EAB]/30 md:bg-[#FFFFFF]">
        <div className="flex h-screen flex-col md:sticky md:top-0">
        <div className="flex flex-col gap-1 px-5 py-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/logo-spendli.png"
            alt="Spendli"
            className="h-auto w-[150px] self-start object-contain dark:rounded-xl dark:bg-[#FFFFFF] dark:px-2 dark:py-0.5"
          />
          <p className="truncate pl-1 text-xs font-normal text-[#000000]">
            {household.name}
          </p>
        </div>

        <div className="px-5 pb-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#000000]">
            Menu
          </p>
        </div>

        <nav
          aria-label="Desktop Navigation"
          className="flex-1 space-y-1 overflow-y-auto px-3 py-1"
        >
          {renderSidebarNavItems()}
        </nav>

        <div className="p-4 pb-6">
          <div className="rounded-2xl border border-[#DFE3E8] bg-[#F4F6F8] p-3.5">
            <div className="flex items-center gap-2 text-xs font-medium text-[#000000]">
              <Calendar className="h-4 w-4 text-[#390099]" />
              <span>{monthRange.label}</span>
            </div>
            <p className="mt-1.5 text-xs font-normal text-[#000000]">
              Signed in as{" "}
              <span className="font-medium text-[#000000]">
                {profile.full_name}
              </span>
            </p>
          </div>
        </div>
        </div>
      </aside>

      {/* Fluid Main Content Wrapper */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Fluid Sticky Header */}
        <header className="sticky top-0 z-30 border-b border-dashed border-[#919EAB]/25 bg-[#F4F6F8]/90 px-4 py-2.5 backdrop-blur-md sm:px-6 lg:px-8 xl:px-10 md:py-4">
          <div className="relative flex w-full items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center md:hidden">
              <button
                type="button"
                aria-label="Open menu"
                onClick={() => setMobileMenuOpen(true)}
                className="relative inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-[#000000] transition-colors hover:bg-[#000000]/5"
              >
                <Menu className="h-6 w-6" />
                {sidebarAlertCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#ff0054]" />
                )}
              </button>
            </div>

            {/* Centered Logo on Mobile */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/logo-spendli.png"
              alt="Spendli"
              className="pointer-events-none absolute left-1/2 h-9 w-auto -translate-x-1/2 object-contain mix-blend-multiply dark:rounded-xl dark:bg-[#FFFFFF] dark:px-2 dark:py-0.5 dark:mix-blend-normal md:hidden"
            />

            <div className="hidden items-center gap-3 md:flex">
              <h2 className="text-xl font-medium tracking-tight text-[#000000]">
                {activeNavTitle}
              </h2>
              <span
                title="Connected to Supabase Realtime household sync"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#DFE3E8] bg-[#FFFFFF] px-2.5 py-0.5 text-[11px] font-medium text-[#000000]/75"
              >
                <span className="relative flex h-2 w-2">
                  {liveSyncPulsing && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#008000] opacity-75" />
                  )}
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full transition-colors ${
                      liveSyncPulsing ? "bg-[#008000]" : "bg-[#10b981]"
                    }`}
                  />
                </span>
                Live Sync
              </span>
            </div>

            {/* Right Controls: Notification icon (mobile) & PWA Install, Notifications & User Avatar Menu (desktop) */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <div className="hidden md:block">
                <PWAInstallButton />
              </div>
              <NotificationsDrawer
                profile={profile}
                household={household}
                members={members}
                jars={jars}
                monthExpenses={monthExpenses}
                suggestions={suggestions}
                vendors={vendors}
                shoppingList={shoppingList}
                marketRequests={marketRequests}
                onNavigateTab={setActiveTab}
                onRealtimeRefresh={() => {
                  triggerSyncPulse();
                  return loadWorkspace();
                }}
              />
              <div className="hidden md:block">
                <UserAvatarMenu
                  profile={profile}
                  onOpenProfile={() => setActiveTab("profile")}
                  onOpenReports={() => setActiveTab("reports")}
                  onSignOut={handleSignOut}
                />
              </div>
            </div>
          </div>
        </header>

        {/* Live Realtime Market Errand Alert Banner */}
        {liveBanner && (
          <div className="px-4 pt-4 sm:px-6 lg:px-8 xl:px-10">
            <div
              className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 shadow-sm ${
                liveBanner.tone === "green"
                  ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF]"
                  : "border-[#390099] bg-[#390099] text-[#FFFFFF]"
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setActiveTab("market");
                  setLiveBanner(null);
                }}
                className="flex min-h-[40px] flex-1 items-center gap-2.5 text-left text-sm font-medium text-[#FFFFFF]"
              >
                <ShoppingBag className="h-5 w-5 shrink-0" />
                <span>{liveBanner.title}</span>
              </button>
              <button
                type="button"
                aria-label="Dismiss notification banner"
                onClick={() => setLiveBanner(null)}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#FFFFFF] hover:bg-white/15"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Fluid Content Area */}
        <main className="flex w-full flex-1 flex-col gap-4 px-4 pb-28 pt-4 sm:gap-6 sm:px-6 lg:px-8 xl:px-10 md:pb-6 md:pt-6">
          {activeTab === "home" && (
            <HomeTab
              profile={profile}
              household={household}
              members={members}
              jars={jars}
              monthExpenses={monthExpenses}
              suggestions={suggestions}
              vendors={vendors}
              shoppingList={shoppingList}
              marketRequests={marketRequests}
              subscriptions={subscriptions}
              pantryCycles={pantryCycles}
              goalJars={goalJars}
              monthLabel={monthRange.label}
              onNavigateTab={setActiveTab}
              onRefresh={loadWorkspace}
            />
          )}

          {activeTab === "add" && (
            <AddTab
              profile={profile}
              household={household}
              jars={jars}
              priceBookEntries={priceBookEntries}
              recentExpenses={allExpenses.slice(0, 40)}
              onExpenseAdded={loadWorkspace}
            />
          )}

          {activeTab === "forecast" && (
            <ForecastTab
              profile={profile}
              household={household}
              jars={jars}
              allExpenses={allExpenses}
              suggestions={suggestions}
              subscriptions={subscriptions}
              monthLabel={monthRange.label}
              onRefresh={loadWorkspace}
            />
          )}

          {activeTab === "jars" && (
            <JarsTab
              household={household}
              jars={jars}
              goalJars={goalJars}
              monthExpenses={monthExpenses}
              onRefresh={loadWorkspace}
            />
          )}

          {activeTab === "vendors" && (
            <VendorsTab
              profile={profile}
              household={household}
              jars={jars}
              vendors={vendors}
              onRefresh={loadWorkspace}
            />
          )}

          {activeTab === "shopping" && (
            <ShoppingTab
              profile={profile}
              household={household}
              members={members}
              jars={jars}
              items={shoppingList}
              onRefresh={loadWorkspace}
            />
          )}

          {activeTab === "market" && (
            <MarketTab
              profile={profile}
              household={household}
              members={members}
              jars={jars}
              marketRequests={marketRequests}
              priceBookEntries={priceBookEntries}
              onRefresh={loadWorkspace}
            />
          )}

          {activeTab === "reports" && (
            <ReportsTab
              profile={profile}
              household={household}
              members={members}
              jars={jars}
            />
          )}

          {activeTab === "profile" && (
            <ProfileView
              profile={profile}
              household={household}
              members={members}
              onRefresh={loadWorkspace}
              onSignOut={handleSignOut}
            />
          )}

          {activeTab === "family" && (
            <FamilyTab
              profile={profile}
              household={household}
              members={members}
              monthExpenses={monthExpenses}
              monthLabel={monthRange.label}
              onRefresh={loadWorkspace}
              onSignOut={handleSignOut}
            />
          )}

          {/* Compact Body Panel Footer Card */}
          <Card className="shrink-0 bg-[#FFFFFF]">
            <CardContent className="flex flex-col items-center justify-between gap-2 px-5 pb-3.5 pt-3.5 text-center sm:flex-row sm:px-6 sm:pb-3.5 sm:pt-3.5 sm:text-left">
              <p className="text-xs font-normal text-[#000000]">
                Copyright © 2026-27{" "}
                <span className="font-medium text-[#000000]">Jahangir A</span>.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 sm:justify-end">
                <button
                  type="button"
                  onClick={() => setPrivacyOpen(true)}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-[#390099] transition-colors hover:bg-[#390099]/10"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Privacy Policy
                </button>
                <span className="hidden text-xs text-[#919EAB] sm:inline">•</span>
                <p className="text-xs font-normal text-[#000000] sm:text-right">
                  Crafted by{" "}
                  <span className="font-medium text-[#000000]">Jahangir A</span>
                </p>
              </div>
            </CardContent>
          </Card>
        </main>
      </div>

      <Dialog open={privacyOpen} onOpenChange={setPrivacyOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#9e0059]" />
              Spendli Privacy Policy
            </DialogTitle>
          </DialogHeader>
          <div className="mt-3 space-y-3 text-sm font-normal text-[#000000]">
            <p>
              <span className="font-medium">Private Family Data:</span>{" "}
              Your expenses, Monthly Budgets, bill &amp; payment records, shopping
              list, and Bring Home lists are kept strictly inside your own family
              account.
            </p>
            <p>
              <span className="font-medium">Personal Spends:</span>{" "}
              Spends marked as Private Pocket are visible only to the person who
              added them and hidden from other family members.
            </p>
            <p>
              <span className="font-medium">Bill &amp; List Photos:</span>{" "}
              Photos you snap for bills or handwritten lists are used only to
              read items and totals for your home, and are never shared or sold.
            </p>
            <div className="border-t border-dashed border-[#DFE3E8] pt-3 text-xs text-[#000000]">
              Copyright © 2026-27 Jahangir A. Crafted by Jahangir A
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Mobile Floating Dock Navigation Bar */}
      <AskSpendliPanel
        jars={jars}
        tab={activeTab}
        open={askOpen}
        onClose={() => setAskOpen(false)}
        onToggle={() => setAskOpen((open) => !open)}
      />

      <nav
        aria-label="Mobile Navigation"
        className={`fixed bottom-3 left-3 right-3 z-40 rounded-[26px] border bg-[#FFFFFF]/95 px-1.5 py-1.5 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.18)] backdrop-blur-xl transition-colors md:hidden ${
          askOpen ? "border-[#390099]/40" : "border-[#E6EAF0]/90"
        }`}
      >
        <div className="grid w-full grid-cols-5 items-end gap-0.5">
          {MOBILE_BOTTOM_NAV_ITEMS.slice(0, 2).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const activeClass = active
              ? "bg-[#9e0059]/10 text-[#9e0059]"
              : "bg-transparent text-[#000000] hover:bg-[#F4F6F8]";
            const userInitial = (profile.full_name || "U")
              .trim()
              .charAt(0)
              .toUpperCase();

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setAskOpen(false);
                  setActiveTab(item.id);
                }}
                className={`relative flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-2xl px-1 py-1.5 text-[11px] font-medium transition-all ${activeClass}`}
              >
                {item.id === "profile" ? (
                  profile.avatar_url ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={profile.avatar_url}
                      alt={profile.full_name}
                      className={`h-6 w-6 rounded-full object-cover ${
                        active ? "ring-2 ring-[#9e0059]" : ""
                      }`}
                    />
                  ) : (
                    <span
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-[#9e0059]/15 text-xs font-medium text-[#9e0059]"
                    >
                      {userInitial}
                    </span>
                  )
                ) : (
                  <div className="relative">
                    <Icon className="h-5 w-5 shrink-0 text-[#9e0059]" />
                    {item.id === "market" && openMarketCount > 0 && (
                      <span className="absolute -right-1.5 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#ff0054] px-1 text-[9px] font-medium text-[#FFFFFF]">
                        {openMarketCount}
                      </span>
                    )}
                  </div>
                )}
                <span className="truncate leading-none">{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            aria-label={askOpen ? "Close Ask Spendli" : "Ask Spendli"}
            aria-expanded={askOpen}
            onClick={() => setAskOpen((open) => !open)}
            className="relative flex flex-col items-center justify-end pb-0.5"
          >
            <span
              className={`absolute -top-6 flex h-14 w-14 items-center justify-center rounded-full text-[#FFFFFF] shadow-[0_8px_18px_-4px_rgba(57,0,153,0.75)] transition-transform ${
                askOpen
                  ? "rotate-90 bg-[#0f172a]"
                  : "bg-gradient-to-br from-[#390099] via-[#9e0059] to-[#ff5400]"
              }`}
            >
              {askOpen ? (
                <X className="h-6 w-6" />
              ) : (
                <Sparkles className="h-6 w-6" />
              )}
            </span>
            <span
              className={`mt-8 text-[11px] font-medium leading-none ${
                askOpen ? "text-[#390099]" : "text-[#000000]"
              }`}
            >
              Ask
            </span>
          </button>

          {MOBILE_BOTTOM_NAV_ITEMS.slice(2).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const activeClass = active
              ? "bg-[#9e0059]/10 text-[#9e0059]"
              : "bg-transparent text-[#000000] hover:bg-[#F4F6F8]";
            const userInitial = (profile.full_name || "U")
              .trim()
              .charAt(0)
              .toUpperCase();

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setAskOpen(false);
                  setActiveTab(item.id);
                }}
                className={`relative flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-2xl px-1 py-1.5 text-[11px] font-medium transition-all ${activeClass}`}
              >
                {item.id === "profile" ? (
                  profile.avatar_url ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={profile.avatar_url}
                      alt={profile.full_name}
                      className={`h-6 w-6 rounded-full object-cover ${
                        active ? "ring-2 ring-[#9e0059]" : ""
                      }`}
                    />
                  ) : (
                    <span
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-[#9e0059]/15 text-xs font-medium text-[#9e0059]"
                    >
                      {userInitial}
                    </span>
                  )
                ) : (
                  <div className="relative">
                    <Icon className="h-5 w-5 shrink-0 text-[#9e0059]" />
                    {item.id === "market" && openMarketCount > 0 && (
                      <span className="absolute -right-1.5 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#ff0054] px-1 text-[9px] font-medium text-[#FFFFFF]">
                        {openMarketCount}
                      </span>
                    )}
                  </div>
                )}
                <span className="truncate leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
      {mobileSidebarDrawer}
    </div>
  );
}
