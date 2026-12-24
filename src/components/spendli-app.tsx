"use client";

import { buttonVariants } from "@/components/ui/button";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  BarChart3,
  Calendar,
  CalendarClock,
  HandCoins,
  Home,
  Info,
  Menu,
  Package,
  PlusCircle,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import type {
  Bill,
  BillPayment,
  BudgetJar,
  Expense,
  GoalJar,
  Household,
  JoinRequest,
  MarketRequest,
  PantryCycle,
  PriceBookEntry,
  Profile,
  ShoppingItem,
  HelperAbsence,
  HelperPayment,
  UdhaarPerson,
  Vendor,
} from "@/types/database";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { formatCurrency, getMonthRange, getTodayIso } from "@/lib/utils";
import { AlertsPrompt } from "@/components/alerts-prompt";
import { AboutYouScreen } from "@/components/auth/about-you-screen";
import { AuthScreen } from "@/components/auth/auth-screen";
import { forgetLastLogin, rememberLogin } from "@/lib/last-login";
import { hasPassword, loginOf, RESET_KEY } from "@/lib/login-id";
import { OnboardingScreen } from "@/components/onboarding/onboarding-screen";
import { HomeTab, type AppTabId } from "@/components/tabs/home-tab";
import { AddTab, type AddStart } from "@/components/tabs/add-tab";
import { ForecastTab } from "@/components/tabs/forecast-tab";
import { JarsTab } from "@/components/tabs/jars-tab";
import { VendorsTab } from "@/components/tabs/vendors-tab";
import { UdhaarTab } from "@/components/tabs/udhaar-tab";
import { ShoppingTab } from "@/components/tabs/shopping-tab";
import { MarketTab } from "@/components/tabs/market-tab";
import { ReportsTab } from "@/components/tabs/reports-tab";
import { FamilyTab } from "@/components/tabs/family-tab";
import { AboutView } from "@/components/about/about-view";
import { ProfileView } from "@/components/profile-view";
import { RepliesProvider } from "@/components/replies/replies-provider";
import { SpendDialog } from "@/components/reports/spend-dialog";
import { NotificationsDrawer } from "@/components/notifications-drawer";
import { UserAvatarMenu } from "@/components/user-avatar-menu";
import { AskSpendliPanel } from "@/components/ask-spendli-card";
import { forgetChat } from "@/components/ask-spendli/chat-types";
import { PWAInstallButton } from "@/components/pwa-install-button";
import { UndoToast } from "@/components/ui/undo-toast";
import {
  readOpening,
  takeOpening,
  takeSharedPicture,
  type Opening,
} from "@/lib/opening";
import { movePage } from "@/lib/page-move";
import { useExpenseDelete } from "@/lib/use-expense-delete";
import { deleteBudget, deleteGoal } from "@/lib/budget-actions";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import {
  findMatches,
  forAskSpendli,
  getBillViews,
  matchId,
} from "@/lib/bills";
import { useNotThisBill } from "@/lib/use-not-this-bill";
import { forgetJoinCode, keepJoinCode, withFamilyName } from "@/lib/family";
import { forgetThisPhone } from "@/lib/native-notify";
import { BigSpendsProvider } from "@/components/big-spends/big-spends-provider";
import type { Ask } from "@/lib/big-spends";
import { AmountsHiddenPill } from "@/components/hide-amounts-button";
import { AnnouncementBanner } from "@/components/announcement-banner";
import { OfflineScreen } from "@/components/offline-screen";
import { WaitingSpendsNote } from "@/components/waiting-spends-note";
import {
  forgetLastHome,
  keepLastHome,
  readLastHome,
  type LastHome,
} from "@/lib/last-home";
import {
  forgetWaitingSpends,
  saveWaitingSpends,
  useSavingWaitingSpends,
  useWaitingSpends,
} from "@/lib/waiting-spends";
import { deleteUdhaarPerson, isUdhaarLate } from "@/lib/udhaar";
import { useAnnouncement } from "@/lib/use-announcement";
import { useUsage } from "@/lib/use-usage";
import { applyLook, followPhoneLook } from "@/lib/theme";
import {
  LogOutDialog,
  UnsavedDialog,
} from "@/components/profile/leave-dialogs";
import { ResetPasswordScreen } from "@/components/auth/reset-password-screen";
import { deleteHelper } from "@/lib/helper-actions";
import { clearBought, deleteShoppingItem } from "@/lib/shopping-actions";
import { useAddedAlert, useShoppingTicks } from "@/lib/use-shopping-ticks";
import {
  getHelperViews,
  isMissingTable,
  toDueVendors,
} from "@/lib/helper-pay";
import { useBackButton, useBackLayer } from "@/lib/back-button";
import { useHiddenAmountsStart } from "@/lib/hide-amounts";
import { useTopBarHiding } from "@/lib/use-top-bar";
import { useDelayedDelete } from "@/lib/use-delayed-delete";
import { useMarketListDelete } from "@/lib/use-market-list-delete";
import { DashboardSkeleton } from "@/components/ui/skeleton-card";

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
    label: "Monthly Payments",
    icon: CalendarClock,
    iconBg: "bg-[#9e0059]/10",
    iconColor: "text-[#9e0059]",
  },
  {
    id: "udhaar",
    label: "Udhaar",
    icon: HandCoins,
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
    label: "Month Wise Summary",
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
  {
    id: "about",
    label: "About Spendli",
    icon: Info,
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

function NoticeStrip({
  children,
  actionLabel,
  onAction,
  onClose,
}: {
  children: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  onClose: () => void;
}) {
  return (
    <div className="px-4 pt-4 sm:px-6 lg:px-8 xl:px-10">
      <div
        role="status"
        className="flex items-center gap-1 rounded-2xl border border-[#390099]/30 bg-[#390099]/5 py-1 pl-4 pr-1 text-sm text-[#000000] dark:border-[#b79cff]/40 dark:bg-[#b79cff]/10"
      >
        <span className="min-w-0 flex-1 py-2">{children}</span>
        {onAction && (
          <button
            type="button"
            onClick={onAction}
            className="min-h-[44px] shrink-0 px-3 font-medium text-[#390099]"
          >
            {actionLabel}
          </button>
        )}
        <button
          type="button"
          aria-label="Close this message"
          onClick={onClose}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function SpendliApp({ onReady }: { onReady?: () => void }) {
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!loading) onReady?.();
  }, [loading, onReady]);
  const [loadError, setLoadError] = useState<string | null>(null);
  // On the way to the admin page
  const [isLeaving, setIsLeaving] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [myProfile, setProfile] = useState<Profile | null>(null);
  const [household, setHousehold] = useState<Household | null>(null);
  const [allMembers, setMembers] = useState<Profile[]>([]);
  // Outside Family and My Profile, people have the name the family gave them
  const profile = useMemo(
    () => myProfile && withFamilyName(myProfile),
    [myProfile]
  );
  const members = useMemo(() => allMembers.map(withFamilyName), [allMembers]);
  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([]);
  const [closedRequests, setClosedRequests] = useState<string[]>([]);
  // An invite link was opened. The notice is for people who have a family.
  const inviteOpenedRef = useRef(false);
  const [inviteNotice, setInviteNotice] = useState(false);
  const [allJars, setJars] = useState<BudgetJar[]>([]);
  const [allExpenses, setAllExpenses] = useState<Expense[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [billPayments, setBillPayments] = useState<BillPayment[]>([]);
  const [billsProblem, setBillsProblem] = useState<
    "not-set-up" | "not-loaded" | null
  >("not-loaded");
  const [openBillId, setOpenBillId] = useState<string | null>(null);
  const { answered, sayNotThisBill } = useNotThisBill();
  const [allVendors, setVendors] = useState<Vendor[]>([]);
  const [helperPayments, setHelperPayments] = useState<HelperPayment[]>([]);
  const [helperAbsences, setHelperAbsences] = useState<HelperAbsence[]>([]);
  const [helpersProblem, setHelpersProblem] = useState<
    "not-set-up" | "not-loaded" | null
  >("not-loaded");
  const [allUdhaar, setUdhaar] = useState<UdhaarPerson[]>([]);
  const [udhaarProblem, setUdhaarProblem] = useState<
    "not-set-up" | "not-loaded" | null
  >("not-loaded");
  // Spendli was opened without internet
  const [offlineHome, setOfflineHome] = useState<LastHome | null>(null);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const [allShopping, setAllShopping] = useState<ShoppingItem[]>([]);
  const [allMarketRequests, setMarketRequests] = useState<MarketRequest[]>([]);
  const [pantryCycles, setPantryCycles] = useState<PantryCycle[]>([]);
  const [allGoalJars, setGoalJars] = useState<GoalJar[]>([]);
  const [priceBookEntries, setPriceBookEntries] = useState<PriceBookEntry[]>([]);
  const [liveBanner, setLiveBanner] = useState<{
    title: string;
    tone: "blue" | "green";
  } | null>(null);
  const [activeTab, changeTab] = useState<AppTabId>("home");
  // Something typed in My Profile that is not saved yet
  const unsavedRef = useRef(false);
  const noteUnsaved = useCallback((unsaved: boolean) => {
    unsavedRef.current = unsaved;
  }, []);
  const [leaveTo, setLeaveTo] = useState<AppTabId | null>(null);
  const activeTabRef = useRef(activeTab);
  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);
  const goToTab = useCallback((tab: AppTabId) => {
    movePage(activeTabRef.current, tab, () => changeTab(tab));
  }, []);
  const setActiveTab = useCallback(
    (tab: AppTabId) => {
      if (unsavedRef.current && tab !== "profile") setLeaveTo(tab);
      else goToTab(tab);
    },
    [goToTab]
  );
  const [loggingOut, setLoggingOut] = useState(false);
  // Opened from the "Forgot password" email
  const [resetting, setResetting] = useState(false);
  const [resetFailed, setResetFailed] = useState(false);
  const [googleFailed, setGoogleFailed] = useState(false);
  const [accountDeleted, setAccountDeleted] = useState(false);
  const loadRef = useRef<() => Promise<void>>(async () => {});
  const [focusJarId, setFocusJarId] = useState<string | null>(null);
  // Budget to start with when Add Spend is opened from a budget
  const [addToJarId, setAddToJarId] = useState<string | null>(null);
  // From a shortcut on the app icon, or with a picture shared to Spendli
  const [addStart, setAddStart] = useState<AddStart | null>(null);
  const [opening, setOpening] = useState<Opening | null>(null);
  // Opened from an alert
  const [openSpendId, setOpenSpendId] = useState<string | null>(null);
  const [openAskId, setOpenAskId] = useState<string | null>(null);
  const closeOpenAsk = useCallback(() => setOpenAskId(null), []);
  const buyAsked = useCallback(
    ({ id, what, amount }: Ask) => {
      setAddStart({
        id: Date.now(),
        ask: { id, what, amount: Number(amount) },
      });
      setActiveTab("add");
    },
    [setActiveTab]
  );
  const clearFocusJar = useCallback(() => setFocusJarId(null), []);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const closeAsk = useCallback(() => setAskOpen(false), []);
  useBackButton(activeTab, setActiveTab);
  useBackLayer(mobileMenuOpen, () => setMobileMenuOpen(false));
  useBackLayer(askOpen, closeAsk);
  useHiddenAmountsStart();
  useTopBarHiding();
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
      if (keepJoinCode()) inviteOpenedRef.current = true;
      applyLook();
      return followPhoneLook();
    }
  }, []);

  // Where a shortcut, an alert or a shared picture wants to go. Kept until the
  // person is logged in and the family is loaded.
  useEffect(() => {
    const first = takeOpening();
    if (first) setOpening(first);
    const worker = navigator.serviceWorker;
    if (!worker) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== "spendli-open") return;
      const next = readOpening(String(event.data.url));
      if (next) setOpening(next);
    };
    worker.addEventListener("message", onMessage);
    worker.startMessages();
    return () => worker.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    setResetting(window.sessionStorage.getItem(RESET_KEY) !== null);
    const url = new URL(window.location.href);
    const { auth } = createClient();
    const { data } = auth.onAuthStateChange((event) => {
      if (event !== "PASSWORD_RECOVERY") return;
      // Still asked after the page is loaded again
      window.sessionStorage.setItem(RESET_KEY, "1");
      setResetting(true);
    });
    // When an admin sent the email, the login is in the link itself
    const inLink = new URLSearchParams(url.hash.slice(1));
    const accessToken = inLink.get("access_token");
    const refreshToken = inLink.get("refresh_token");
    if (
      url.searchParams.has("reset") &&
      inLink.get("type") === "recovery" &&
      accessToken &&
      refreshToken
    ) {
      window.history.replaceState(null, "", url.pathname);
      void auth
        .setSession({ access_token: accessToken, refresh_token: refreshToken })
        .then(({ error }) => {
          if (error) {
            setResetFailed(true);
            return;
          }
          window.sessionStorage.setItem(RESET_KEY, "1");
          setResetting(true);
          void loadRef.current();
        });
    } else if (url.searchParams.has("reset")) {
      // Too old, or opened in another browser than the one that asked for it
      void auth.getSession().then(({ data: { session } }) => {
        setResetFailed(!session);
        window.history.replaceState(null, "", url.pathname);
      });
    } else if (["code", "error"].some((name) => url.searchParams.has(name))) {
      // Back from Google. It fails when the person changed their mind.
      void auth.getSession().then(({ data: { session } }) => {
        setGoogleFailed(!session);
        window.history.replaceState(null, "", url.pathname);
      });
    }
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      document.documentElement.scrollTop = 0;
    }
    if (activeTab !== "add") {
      setAddToJarId(null);
      setAddStart(null);
    }
    if (activeTab !== "forecast") setOpenBillId(null);
  }, [activeTab]);

  const monthRange = getMonthRange();

  const loadedRef = useRef(false);

  const loadWorkspace = useCallback(async () => {
    setLoadError(null);
    const last = loadedRef.current ? null : readLastHome();
    // With weak internet, what is already on screen stays
    const showProblem = (message: string) => {
      if (loadedRef.current) return;
      if (last) setOfflineHome((now) => now ?? last);
      else setLoadError(message);
    };
    // Shown at once. The rest of this can take long to find out the same.
    if (last && !navigator.onLine) {
      setOfflineHome((now) => now ?? last);
      setLoading(false);
    }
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

      if (userError && isAuthRetryableFetchError(userError)) {
        showProblem("Please check your internet and try again.");
        return;
      }
      if (userError || !user) {
        loadedRef.current = false;
        forgetLastHome();
        setOfflineHome(null);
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
        showProblem(profileError.message);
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
      const login = loginOf(user);
      if (login) {
        rememberLogin({
          login,
          name: currentProfile.full_name,
          google: !hasPassword(user),
        });
      }
      setProfile(currentProfile);

      if (!currentProfile.household_id) {
        // Admins have no family. They belong on their own page.
        const { data: isAdmin } = await supabase.rpc("is_admin");
        if (isAdmin === true) {
          setIsLeaving(true);
          window.location.replace("/admin");
          return;
        }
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
        billsRes,
        billPaymentsRes,
        vendorsRes,
        shoppingRes,
        marketRes,
        pantryRes,
        goalsRes,
        priceBookRes,
        helperPaymentsRes,
        helperAbsencesRes,
        joinRequestsRes,
        udhaarRes,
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
          .from("bills")
          .select("*")
          .eq("household_id", hId)
          .order("due_date", { ascending: true }),
        supabase
          .from("bill_payments")
          .select("*")
          .eq("household_id", hId)
          .order("paid_on", { ascending: false })
          .limit(1000),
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
        supabase
          .from("helper_payments")
          .select("*")
          .eq("household_id", hId)
          .order("paid_on", { ascending: false }),
        supabase
          .from("helper_absences")
          .select("*")
          .eq("household_id", hId)
          .is("settled_by", null),
        supabase
          .from("join_requests")
          .select("*")
          .eq("household_id", hId)
          .eq("status", "waiting")
          .order("created_at", { ascending: true }),
        supabase
          .from("udhaar_people")
          .select("*")
          .eq("household_id", hId)
          .order("created_at", { ascending: true }),
      ]);

      if (householdRes.error) {
        showProblem(householdRes.error.message);
        return;
      }

      loadedRef.current = true;
      setHousehold((householdRes.data as Household) || null);
      setMembers((membersRes.data as Profile[]) || []);
      // Missing until migration 014 has been run
      if (!joinRequestsRes.error) {
        setJoinRequests((joinRequestsRes.data as JoinRequest[]) || []);
      }
      setJars((jarsRes.data as BudgetJar[]) || []);
      const loadedExpenses = (expensesRes.data as Expense[]) || [];
      setAllExpenses(loadedExpenses);
      if (householdRes.data && !jarsRes.error && !expensesRes.error) {
        keepLastHome({
          profile: withFamilyName(currentProfile),
          household: householdRes.data as Household,
          jars: (jarsRes.data as BudgetJar[]) || [],
          expenses: loadedExpenses,
        });
      }
      // With weak internet the udhaar on screen stays
      if (!udhaarRes.error) {
        setUdhaar((udhaarRes.data as UdhaarPerson[]) || []);
        setUdhaarProblem(null);
      } else if (isMissingTable(udhaarRes.error)) {
        setUdhaarProblem("not-set-up");
      }
      const billsError = billsRes.error || billPaymentsRes.error;
      // With weak internet the bills on screen stay
      if (!billsError) {
        setBills((billsRes.data as Bill[]) || []);
        setBillPayments((billPaymentsRes.data as BillPayment[]) || []);
        setBillsProblem(null);
      } else if (isMissingTable(billsError)) {
        setBillsProblem("not-set-up");
      }
      const helperError = helperPaymentsRes.error || helperAbsencesRes.error;
      // With a failed load, keep what is on screen: nobody should look unpaid
      if (!helperError && !vendorsRes.error) {
        setVendors((vendorsRes.data as Vendor[]) || []);
        setHelperPayments((helperPaymentsRes.data as HelperPayment[]) || []);
        setHelperAbsences((helperAbsencesRes.data as HelperAbsence[]) || []);
        setHelpersProblem(null);
      } else if (isMissingTable(helperError)) {
        setVendors((vendorsRes.data as Vendor[]) || []);
        setHelpersProblem("not-set-up");
      }
      // With weak internet the list on screen stays
      if (!shoppingRes.error) {
        setAllShopping((shoppingRes.data as ShoppingItem[]) || []);
      }
      setMarketRequests((marketRes.data as MarketRequest[]) || []);
      setPantryCycles((pantryRes.data as PantryCycle[]) || []);
      setGoalJars((goalsRes.data as GoalJar[]) || []);
      setPriceBookEntries((priceBookRes.data as PriceBookEntry[]) || []);
    } catch (err) {
      showProblem(
        err instanceof Error
          ? err.message
          : "Unable to connect right now. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRef.current = loadWorkspace;
  }, [loadWorkspace]);

  useEffect(() => {
    const safetyTimer = setTimeout(() => {
      // Very weak internet. A spend can be added in the meantime.
      const last = loadedRef.current ? null : readLastHome();
      if (last) setOfflineHome((now) => now ?? last);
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
          // A list meant for one person only alerts that person
          const isForMe = !row.assigned_to || row.assigned_to === profile.id;
          if (row.created_by !== profile.id && isForMe) {
            const who =
              memberMap.get(row.created_by)?.full_name || "Family";
            setLiveBanner({
              title: `${who} asked to bring home: ${row.title}`,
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
              title: `${who} bought your list: ${row.title} • ${formatCurrency(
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
  }, [household?.id, loadWorkspace, members, profile?.id, triggerSyncPulse]);

  // People who ask to join show up right away
  const hasJoinRequests = myProfile?.is_head !== undefined;
  useEffect(() => {
    if (!household?.id || !hasJoinRequests) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`spendli-join-${household.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "join_requests",
          filter: `household_id=eq.${household.id}`,
        },
        () => {
          loadWorkspace();
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [household?.id, hasJoinRequests, loadWorkspace]);

  // A bill that was added, paid or changed shows on the other phones
  useEffect(() => {
    if (!household?.id || billsProblem) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`spendli-bills-${household.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "bills",
          filter: `household_id=eq.${household.id}`,
        },
        () => {
          loadWorkspace();
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [household?.id, billsProblem, loadWorkspace]);

  // Udhaar that was added, paid or changed shows on the other phones
  useEffect(() => {
    if (!household?.id || udhaarProblem) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`spendli-udhaar-${household.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "udhaar_people",
          filter: `household_id=eq.${household.id}`,
        },
        () => {
          loadWorkspace();
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [household?.id, udhaarProblem, loadWorkspace]);

  const waitingSpends = useWaitingSpends();
  const onWaitingSaved = useCallback(
    (count: number, isBalanceRight: boolean) => {
      setSavedNote(
        `${count === 1 ? "The spend" : `${count} spends`} you added without internet ${
          count === 1 ? "is" : "are"
        } saved now.${isBalanceRight ? "" : " Please check your cash and bank balance."}`
      );
      void loadWorkspace();
    },
    [loadWorkspace]
  );
  const spendHome = household ?? offlineHome?.household ?? null;
  useSavingWaitingSpends(
    profile?.id ?? offlineHome?.profile.id ?? null,
    spendHome,
    onWaitingSaved
  );
  const saveWaitingNow = async () => {
    if (spendHome) await saveWaitingSpends(spendHome, onWaitingSaved, true);
  };

  const hasFamily = Boolean(household);
  useEffect(() => {
    if (loading || !userId || !inviteOpenedRef.current) return;
    inviteOpenedRef.current = false;
    if (!hasFamily) return;
    forgetJoinCode();
    setInviteNotice(true);
  }, [hasFamily, loading, userId]);

  const openPage = !hasFamily ? "start" : askOpen ? "ask" : activeTab;
  useUsage(loading || isLeaving || !userId ? null : openPage);
  const {
    message: news,
    messages: allNews,
    close: closeNews,
  } = useAnnouncement(hasFamily);

  const canOpen = !loading && Boolean(userId) && hasFamily && !resetting;
  useEffect(() => {
    if (!canOpen || !opening) return;
    setOpening(null);
    setAskOpen(false);
    setMobileMenuOpen(false);
    switch (opening.to) {
      case "add":
      case "shopping":
        setActiveTab(opening.to);
        break;
      case "scan":
        setAddStart({ id: Date.now() });
        setActiveTab("add");
        break;
      case "shared":
        void takeSharedPicture().then((photo) => {
          setAddStart({
            id: Date.now(),
            photo: photo ?? undefined,
            photoMissing: !photo,
          });
          setActiveTab("add");
        });
        break;
      case "bill":
        setOpenBillId(opening.id);
        setActiveTab("forecast");
        break;
      case "ask":
        setOpenAskId(opening.id);
        break;
      case "spend":
        setOpenSpendId(opening.id);
        // It can be newer than what is on screen
        void loadWorkspace();
    }
  }, [canOpen, loadWorkspace, opening, setActiveTab]);

  async function handleLeftFamily() {
    if (profile) forgetChat(profile.id);
    setAskOpen(false);
    setActiveTab("home");
    await loadWorkspace();
  }

  /** Only this phone. False when it did not work. */
  async function handleSignOut(): Promise<boolean> {
    await forgetThisPhone();
    const { error } = await createClient().auth.signOut({ scope: "local" });
    if (error) return false;
    window.sessionStorage.removeItem(RESET_KEY);
    if (profile) forgetChat(profile.id);
    loadedRef.current = false;
    forgetLastHome();
    setSavedNote(null);
    setAskOpen(false);
    setUserId(null);
    setProfile(null);
    setHousehold(null);
    setLoadError(null);
    changeTab("home");
    return true;
  }

  async function handleAccountDeleted() {
    if (userId) forgetWaitingSpends(userId);
    await handleSignOut();
    forgetLastLogin();
    setAccountDeleted(true);
  }

  const logOutDialog = loggingOut && (
    <LogOutDialog
      unsaved={unsavedRef.current}
      waiting={waitingSpends.length}
      onLogOut={handleSignOut}
      onClose={() => setLoggingOut(false)}
    />
  );

  const { hiddenIds, deleteExpense, undoToast, dismissUndoToast } =
    useExpenseDelete(household, loadWorkspace);
  const { hiddenListIds, deleteList, listToast, dismissListToast } =
    useMarketListDelete(loadWorkspace);
  const {
    hidden: hiddenBudgetIds,
    startDelete,
    toast: budgetToast,
    dismissToast: dismissBudgetToast,
  } = useDelayedDelete(loadWorkspace);
  const patchShoppingItem = useCallback(
    (id: string, change: Partial<ShoppingItem>) =>
      setAllShopping((now) =>
        now.map((i) => (i.id === id ? { ...i, ...change } : i))
      ),
    []
  );
  const {
    withTicks,
    toggle: toggleShoppingItem,
    forgetTicks,
    waiting: waitingTicks,
  } = useShoppingTicks(
    household?.id ?? null,
    profile?.id ?? null,
    patchShoppingItem
  );
  const alertAdded = useAddedAlert();
  // The balances can change while the Undo time runs
  const householdRef = useRef(household);
  useEffect(() => {
    householdRef.current = household;
  }, [household]);

  if (loading || isLeaving) {
    return <DashboardSkeleton />;
  }

  if (offlineHome) {
    return (
      <OfflineScreen
        home={offlineHome}
        onTryNow={saveWaitingNow}
        onOpen={() => {
          if (!loadedRef.current) setLoading(true);
          setOfflineHome(null);
          void loadWorkspace();
        }}
      />
    );
  }

  if (resetting && userId) {
    return (
      <ResetPasswordScreen
        onDone={() => {
          window.sessionStorage.removeItem(RESET_KEY);
          setResetting(false);
        }}
      />
    );
  }

  if (loadError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F4F6F8] px-6 text-center text-[#000000]">
        <div className="w-full max-w-md rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] tint-purple p-6 shadow-sm">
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
              className={buttonVariants()}
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={() => setLoggingOut(true)}
              className={buttonVariants({ variant: "outline" })}
            >
              Log Out
            </button>
          </div>
        </div>
        {logOutDialog}
      </div>
    );
  }

  if (!userId) {
    return (
      <AuthScreen
        resetFailed={resetFailed}
        googleFailed={googleFailed}
        accountDeleted={accountDeleted}
        onResetByPhone={() => {
          window.sessionStorage.setItem(RESET_KEY, "1");
          setResetting(true);
          setLoading(true);
          loadWorkspace();
        }}
        onAuthSuccess={() => {
          setResetFailed(false);
          setAccountDeleted(false);
          // Keeps "start a family" from flashing by while the family is found
          setLoading(true);
          loadWorkspace();
        }}
      />
    );
  }

  // Google does not tell the WhatsApp number
  if (profile && !profile.household_id && !profile.phone_number) {
    return (
      <>
        <AboutYouScreen
          profile={profile}
          onDone={loadWorkspace}
          onSignOut={() => setLoggingOut(true)}
        />
        {logOutDialog}
      </>
    );
  }

  if (!profile?.household_id || !myProfile || !household) {
    return (
      <>
        <OnboardingScreen
          userId={userId}
          userName={profile?.full_name || ""}
          onHouseholdReady={loadWorkspace}
          onSignOut={() => setLoggingOut(true)}
        />
        {logOutDialog}
      </>
    );
  }

  const jars = allJars.filter((j) => !hiddenBudgetIds[j.id]);
  const goalJars = allGoalJars.filter((g) => !hiddenBudgetIds[g.id]);
  const helpers = getHelperViews(
    allVendors.filter((v) => !hiddenBudgetIds[v.id]),
    helperPayments,
    helperAbsences
  );
  const vendors = helpersProblem === "not-set-up" ? allVendors : toDueVendors(helpers);
  const udhaar = allUdhaar.filter((p) => !hiddenBudgetIds[p.id]);
  const lateUdhaarCount = udhaar.filter(isUdhaarLate).length;
  const shoppingList = withTicks(
    allShopping.filter((i) => !hiddenBudgetIds[i.id])
  );
  const marketRequests = allMarketRequests.filter((r) => !hiddenListIds[r.id]);
  const visibleExpenses = allExpenses.filter((e) => !hiddenIds[e.id]);
  const billViews = getBillViews(bills, billPayments);
  const billMatches = findMatches(
    billViews,
    visibleExpenses,
    billPayments
  ).filter((m) => !answered.includes(matchId(m)));
  const monthExpenses = visibleExpenses.filter(
    (e) =>
      e.expense_date >= monthRange.startIso &&
      e.expense_date <= monthRange.endIso
  );

  const toAnswer = myProfile.is_head ? joinRequests : [];
  const requestKey = (r: JoinRequest) => `${r.user_id} ${r.created_at}`;
  const newRequests = toAnswer.filter(
    (r) => !closedRequests.includes(requestKey(r))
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

  const sidebarAlertCount =
    unpaidVendorsCount + openMarketCount + toAnswer.length + lateUdhaarCount;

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
          : item.id === "udhaar" && lateUdhaarCount > 0
          ? { count: lateUdhaarCount, color: "bg-[#ff0054] text-[#FFFFFF]" }
          : item.id === "shopping" && toBuyCount > 0
          ? { count: toBuyCount, color: "bg-[#390099]/15 text-[#390099]" }
          : item.id === "family" && toAnswer.length > 0
          ? { count: toAnswer.length, color: "bg-[#390099]/15 text-[#390099]" }
          : item.id === "market" && openMarketCount > 0
          ? { count: openMarketCount, color: "bg-[#390099]/15 text-[#390099]" }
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
          <div
              className={`fixed inset-0 z-[90] bg-black/40 backdrop-blur-[1px] md:hidden transition-opacity duration-300 ${
                mobileMenuOpen ? "opacity-100" : "pointer-events-none opacity-0"
              }`}
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />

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
                  Logged in as{" "}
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

  const openBill = (id: string) => {
    setOpenBillId(id);
    setActiveTab("forecast");
  };
  const openSpend = visibleExpenses.find((e) => e.id === openSpendId);
  const screen = (
    <div className="flex min-h-screen w-full bg-[#F4F6F8] text-[#000000]">
      {logOutDialog}
      <AlertsPrompt
        userId={profile.id}
        householdId={household.id}
        quiet={
          activeTab === "home" &&
          !askOpen &&
          !opening &&
          !openAskId &&
          !openSpendId &&
          !loggingOut
        }
      />
      {leaveTo && (
        <UnsavedDialog
          onStay={() => setLeaveTo(null)}
          onLeave={() => {
            goToTab(leaveTo);
            setLeaveTo(null);
          }}
        />
      )}
      {/* Desktop/Tablet Sidebar Navigation */}
      <aside className="hidden md:block md:w-[260px] md:shrink-0 md:border-r md:border-dashed md:border-[#919EAB]/30 md:bg-[#FFFFFF] dark:md:!bg-[#1e293b]">
        <div className="flex h-screen flex-col md:sticky md:top-0">
        <div className="flex flex-col gap-1 px-5 py-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/logo-spendli.png"
            alt="Spendli"
            className="h-auto w-[150px] self-start object-contain dark:hidden"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/logo-spendli-dark.png"
            alt="Spendli"
            loading="lazy"
            className="hidden h-auto w-[150px] self-start object-contain dark:block"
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
              Logged in as{" "}
              <span className="font-medium text-[#000000]">
                {profile.full_name}
              </span>
            </p>
          </div>
        </div>
        </div>
      </aside>

      {/* Fluid Main Content Wrapper */}
      <div className="page-main-wrap flex min-w-0 flex-1 flex-col">
        {/* Fluid Sticky Header */}
        <header className="top-bar sticky top-0 z-30 border-b border-dashed border-[#919EAB]/25 bg-[#F4F6F8]/90 px-4 py-2.5 backdrop-blur-md sm:px-6 lg:px-8 xl:px-10 md:py-4">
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
              className="pointer-events-none absolute left-1/2 h-9 w-auto max-[359px]:h-7 -translate-x-1/2 object-contain mix-blend-multiply dark:hidden md:hidden"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/logo-spendli-dark.png"
              alt="Spendli"
              loading="lazy"
              className="pointer-events-none absolute left-1/2 hidden h-9 w-auto max-[359px]:h-7 -translate-x-1/2 object-contain dark:max-md:block"
            />

            <div className="hidden items-center gap-3 md:flex">
              {/* The other pages start with their own title */}
              {["home", "profile", "about"].includes(activeTab) && (
                <h2 className="text-xl font-medium tracking-tight text-[#000000]">
                  {activeNavTitle}
                </h2>
              )}
              <span
                title="Updates live for your whole family"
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
                Updated Live
              </span>
            </div>

            {/* Right Controls: Notification icon (mobile) & PWA Install, Notifications & User Avatar Menu (desktop) */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <div className="hidden md:block">
                <PWAInstallButton />
              </div>
              <AmountsHiddenPill className="relative hidden md:inline-flex" />
              <NotificationsDrawer
                profile={profile}
                household={household}
                members={members}
                jars={jars}
                monthExpenses={monthExpenses}
                recentExpenses={visibleExpenses}
                bills={billViews}
                vendors={vendors}
                shoppingList={shoppingList}
                marketRequests={marketRequests}
                news={allNews}
                onNavigateTab={setActiveTab}
                onOpenBill={openBill}
                onOpenSpend={setOpenSpendId}
                onOpenAsk={setOpenAskId}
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
                  onSignOut={() => setLoggingOut(true)}
                />
              </div>
            </div>
          </div>
          {/* On phones it sits on the line under the logo and moves nothing */}
          <AmountsHiddenPill className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 md:hidden" />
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

        <AnnouncementBanner message={news} onClose={closeNews} />
        <WaitingSpendsNote onTryNow={saveWaitingNow} />
        {savedNote && (
          <NoticeStrip onClose={() => setSavedNote(null)}>
            {savedNote}
          </NoticeStrip>
        )}
        {inviteNotice && (
          <NoticeStrip onClose={() => setInviteNotice(false)}>
            You opened an invite, but you are already in {household.name}. To
            join another family, leave this one first on the Family page.
          </NoticeStrip>
        )}
        {newRequests.length > 0 && activeTab !== "family" && (
          <NoticeStrip
            actionLabel="Answer"
            onAction={() => setActiveTab("family")}
            onClose={() =>
              setClosedRequests((now) => [...now, ...newRequests.map(requestKey)])
            }
          >
            {newRequests.length === 1
              ? `${newRequests[0].full_name} wants to join your family`
              : `${newRequests.length} people want to join your family`}
          </NoticeStrip>
        )}

        {/* Fluid Content Area */}
        <main className="page-main relative flex w-full flex-1 flex-col gap-4 px-4 pb-28 pt-4 sm:gap-6 sm:px-6 lg:px-8 xl:px-10 md:pb-6 md:pt-6">
          {activeTab === "home" && (
            <HomeTab
              profile={profile}
              household={household}
              members={members}
              jars={jars}
              monthExpenses={monthExpenses}
              recentExpenses={visibleExpenses}
              billViews={billViews}
              billMatches={billMatches}
              onNotThisBill={sayNotThisBill}
              onOpenBill={openBill}
              vendors={vendors}
              udhaar={udhaar}
              shoppingList={shoppingList}
              marketRequests={marketRequests}
              pantryCycles={pantryCycles}
              goalJars={goalJars}
              monthLabel={monthRange.label}
              onNavigateTab={setActiveTab}
              onOpenBudget={(jarId) => {
                setFocusJarId(jarId);
                setActiveTab("jars");
              }}
              onDeleteExpense={deleteExpense}
              onRefresh={loadWorkspace}
            />
          )}

          {activeTab === "add" && (
            <AddTab
              key={addStart?.id}
              profile={profile}
              household={household}
              jars={jars}
              priceBookEntries={priceBookEntries}
              recentExpenses={visibleExpenses}
              startJarId={addToJarId}
              startScan={addStart}
              onExpenseAdded={loadWorkspace}
            />
          )}

          {activeTab === "forecast" && (
            <ForecastTab
              key={openBillId}
              profile={profile}
              household={household}
              members={members}
              jars={jars}
              bills={bills}
              views={billViews}
              payments={billPayments}
              helpers={helpers}
              recentExpenses={visibleExpenses}
              matches={billMatches}
              onNotThisBill={sayNotThisBill}
              problem={billsProblem}
              openBillId={openBillId}
              onOpenHelpers={() => setActiveTab("vendors")}
              onRefresh={loadWorkspace}
            />
          )}

          {activeTab === "jars" && (
            <JarsTab
              profile={profile}
              members={members}
              household={household}
              jars={jars}
              goalJars={goalJars}
              monthExpenses={monthExpenses}
              recentExpenses={visibleExpenses}
              focusJarId={focusJarId}
              onFocusHandled={clearFocusJar}
              onAddSpend={(jarId) => {
                setAddToJarId(jarId);
                setActiveTab("add");
              }}
              onDeleteBudget={(jar, moveToId) =>
                startDelete({
                  id: jar.id,
                  name: jar.name,
                  run: () => deleteBudget(jar, moveToId, profile.id),
                })
              }
              onDeleteGoal={(goal, place) =>
                startDelete({
                  id: goal.id,
                  name: goal.title,
                  run: () =>
                    deleteGoal(goal, householdRef.current ?? household, place),
                })
              }
              onNavigateTab={setActiveTab}
              onRefresh={loadWorkspace}
            />
          )}

          {activeTab === "vendors" && (
            <VendorsTab
              profile={profile}
              household={household}
              members={members}
              jars={jars}
              helpers={helpers}
              problem={helpersProblem}
              onDeleteHelper={(vendor) =>
                startDelete({
                  id: vendor.id,
                  name: vendor.name,
                  run: () => deleteHelper(vendor),
                })
              }
              onRefresh={loadWorkspace}
            />
          )}

          {activeTab === "udhaar" && (
            <UdhaarTab
              profile={profile}
              household={household}
              members={members}
              jars={jars}
              people={udhaar}
              problem={udhaarProblem}
              onDeletePerson={(person) =>
                startDelete({
                  id: person.id,
                  name: person.name,
                  run: () => deleteUdhaarPerson(person.id),
                })
              }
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
              expenses={visibleExpenses}
              marketRequests={marketRequests}
              pantryCycles={pantryCycles}
              priceBookEntries={priceBookEntries}
              waiting={waitingTicks}
              onToggle={toggleShoppingItem}
              onForgetTicks={forgetTicks}
              onAdded={(added, urgent) =>
                alertAdded(household.id, profile.full_name, added, urgent)
              }
              onDeleteItem={(item) =>
                startDelete({
                  id: item.id,
                  name: item.item_name,
                  run: () => deleteShoppingItem(item.id),
                })
              }
              onClearBought={(bought) => {
                const upTo = bought
                  .map((i) => i.settled_at ?? "")
                  .sort()
                  .pop();
                if (!upTo) return;
                startDelete({
                  id: `bought-${upTo}`,
                  name: "bought things",
                  alsoHide: bought.map((i) => i.id),
                  run: () => clearBought(household.id, upTo),
                });
              }}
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
              onDeleteList={deleteList}
              onRefresh={loadWorkspace}
            />
          )}

          {activeTab === "reports" && (
            <ReportsTab
              profile={profile}
              household={household}
              members={members}
              jars={jars}
              hiddenIds={hiddenIds}
              version={allExpenses}
              onDeleteExpense={deleteExpense}
              onRefresh={loadWorkspace}
            />
          )}

          {activeTab === "profile" && (
            <ProfileView
              profile={myProfile}
              household={household}
              onUnsaved={noteUnsaved}
              onOpenFamily={() => setActiveTab("family")}
              onRefresh={loadWorkspace}
              alone={members.length < 2}
              onOpenReports={() => setActiveTab("reports")}
              onSignOut={() => setLoggingOut(true)}
              onDeleted={handleAccountDeleted}
            />
          )}

          {activeTab === "about" && (
            <AboutView
              onNavigateTab={setActiveTab}
              onOpenAsk={() => setAskOpen(true)}
            />
          )}

          {activeTab === "family" && (
            <FamilyTab
              profile={myProfile}
              members={allMembers}
              household={household}
              jars={jars}
              requests={joinRequests}
              monthExpenses={monthExpenses}
              recentExpenses={visibleExpenses}
              monthLabel={monthRange.label}
              version={allExpenses}
              onOpenProfile={() => setActiveTab("profile")}
              onRefresh={loadWorkspace}
              onLeft={handleLeftFamily}
            />
          )}

        </main>
      </div>

      {/* Mobile Floating Dock Navigation Bar */}
      <AskSpendliPanel
        data={{
          today: getTodayIso(),
          utcOffset: new Date().getTimezoneOffset(),
          me: profile,
          household,
          members,
          jars,
          goals: goalJars,
          expenses: visibleExpenses,
          vendors,
          ...forAskSpendli(billViews),
          pantry: pantryCycles,
          prices: priceBookEntries,
          marketRequests,
          shopping: shoppingList,
        }}
        tab={activeTab}
        open={askOpen}
        onClose={closeAsk}
        onToggle={() => setAskOpen((open) => !open)}
        onNavigateTab={setActiveTab}
        onRefresh={loadWorkspace}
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
              ? "text-[#9e0059]"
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
                className={`relative isolate flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-2xl py-1.5 text-[11px] font-medium transition-all max-[359px]:text-[9px] ${activeClass}`}
              >
                {active && (
                  <span
                    aria-hidden
                    className="page-pill absolute inset-0 -z-10 rounded-2xl bg-[#9e0059]/10"
                  />
                )}
                {item.id === "profile" ? (
                  profile.avatar_url ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={profile.avatar_url}
                      referrerPolicy="no-referrer"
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
                      <span className="absolute -right-1.5 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#390099] px-1 text-[9px] font-medium text-[#FFFFFF]">
                        {openMarketCount}
                      </span>
                    )}
                  </div>
                )}
                <span className="-my-0.5 max-w-full truncate leading-4">
                  {item.label}
                </span>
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
              ? "text-[#9e0059]"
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
                className={`relative isolate flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-2xl py-1.5 text-[11px] font-medium transition-all max-[359px]:text-[9px] ${activeClass}`}
              >
                {active && (
                  <span
                    aria-hidden
                    className="page-pill absolute inset-0 -z-10 rounded-2xl bg-[#9e0059]/10"
                  />
                )}
                {item.id === "profile" ? (
                  profile.avatar_url ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={profile.avatar_url}
                      referrerPolicy="no-referrer"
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
                      <span className="absolute -right-1.5 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#390099] px-1 text-[9px] font-medium text-[#FFFFFF]">
                        {openMarketCount}
                      </span>
                    )}
                  </div>
                )}
                <span className="-my-0.5 max-w-full truncate leading-4">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
      {mobileSidebarDrawer}
      <UndoToast
        toast={budgetToast ?? listToast ?? undoToast}
        onDismiss={
          budgetToast
            ? dismissBudgetToast
            : listToast
              ? dismissListToast
              : dismissUndoToast
        }
      />
      {openSpend && (
        <SpendDialog
          spend={openSpend}
          who={
            openSpend.user_id === profile.id
              ? "You"
              : members.find((m) => m.id === openSpend.user_id)?.full_name ||
                "Family"
          }
          isMine={openSpend.user_id === profile.id}
          jars={jars}
          onClose={() => setOpenSpendId(null)}
          onDelete={() => {
            deleteExpense(openSpend);
            setOpenSpendId(null);
          }}
          onChanged={loadWorkspace}
        />
      )}
    </div>
  );

  return (
    <RepliesProvider
      profile={profile}
      householdId={household.id}
      members={members}
    >
      <BigSpendsProvider
        profile={profile}
        household={household}
        members={members}
        openId={openAskId}
        onCloseOpen={closeOpenAsk}
        onBuy={buyAsked}
      >
        {screen}
      </BigSpendsProvider>
    </RepliesProvider>
  );
}
