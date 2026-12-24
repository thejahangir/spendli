"use client";

import { useState, type ReactNode } from "react";
import {
  Ban,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  HandCoins,
  Heart,
  LineChart,
  Lock,
  Mail,
  MessageCircle,
  Package,
  PlusCircle,
  Receipt,
  Share2,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  TriangleAlert,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  POLICIES,
  PolicyDialog,
  type Policy,
} from "@/components/about/policy-text";
import { Questions } from "@/components/about/questions";
import { InstallGuide } from "@/components/install-guide";
import type { AppTabId } from "@/components/tabs/home-tab";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SmoothList } from "@/components/ui/collapse";
import { ABOUT, WHATS_NEW } from "@/lib/about";
import { askToInstall, useInstall } from "@/lib/install";
import { buildWhatsAppUrl } from "@/lib/utils";

const PURPLE = "bg-[#390099]/10 text-[#390099]";
const PINK = "bg-[#9e0059]/10 text-[#9e0059]";
const ORANGE = "bg-[#ff5400]/10 text-[#ff5400]";
const GREEN = "bg-[#008000]/10 text-[#008000]";
const BLUE = "bg-[#1e96fc]/10 text-[#1e96fc]";

const PARTS: {
  tab: AppTabId;
  title: string;
  detail: string;
  color: string;
  Icon: LucideIcon;
}[] = [
  {
    tab: "add",
    title: "Add Spend",
    detail: "Type it or snap the bill",
    color: PINK,
    Icon: PlusCircle,
  },
  {
    tab: "jars",
    title: "Monthly Budgets",
    detail: "See what is left",
    color: GREEN,
    Icon: Package,
  },
  {
    tab: "forecast",
    title: "Upcoming Bills",
    detail: "Know what is due next",
    color: ORANGE,
    Icon: Receipt,
  },
  {
    tab: "vendors",
    title: "Monthly Payments",
    detail: "Maid, milk and newspaper",
    color: PURPLE,
    Icon: CalendarClock,
  },
  {
    tab: "udhaar",
    title: "Udhaar",
    detail: "Who has to pay whom",
    color: PINK,
    Icon: HandCoins,
  },
  {
    tab: "shopping",
    title: "Shopping List",
    detail: "One list for everyone",
    color: BLUE,
    Icon: ShoppingCart,
  },
  {
    tab: "market",
    title: "Bring Home",
    detail: "Ask someone who is out",
    color: ORANGE,
    Icon: ShoppingBag,
  },
  {
    tab: "reports",
    title: "Month Wise Summary",
    detail: "See where it went",
    color: GREEN,
    Icon: LineChart,
  },
  {
    tab: "family",
    title: "Family",
    detail: "Add the people at home",
    color: PINK,
    Icon: Users,
  },
];

const PROMISES: { title: string; color: string; Icon: LucideIcon }[] = [
  { title: "No ads", color: PINK, Icon: Ban },
  { title: "We never sell your data", color: GREEN, Icon: HandCoins },
  { title: "Private Pocket is only for you", color: PURPLE, Icon: Lock },
];

const POLICY_ROWS: { policy: Policy; Icon: LucideIcon }[] = [
  { policy: "privacy", Icon: ShieldCheck },
  { policy: "terms", Icon: FileText },
  { policy: "credits", Icon: Heart },
];

const NEW_SHOWN = 3;

interface AboutViewProps {
  onNavigateTab: (tab: AppTabId) => void;
  onOpenAsk: () => void;
}

export function AboutView({ onNavigateTab, onOpenAsk }: AboutViewProps) {
  const [reading, setReading] = useState<Policy | null>(null);

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex items-center gap-4 rounded-[22px] bg-gradient-to-br from-[#390099] via-[#9e0059] to-[#ff5400] p-4 text-[#FFFFFF] sm:px-6 sm:py-5">
        <span className="shrink-0 rounded-xl bg-white px-3 py-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/logo-spendli.png"
            alt="Spendli"
            className="h-auto w-[88px] sm:w-[110px]"
          />
        </span>
        <div className="min-w-0">
          <h2 className="sr-only">About Spendli</h2>
          <p className="text-sm font-medium leading-snug sm:text-lg">
            Simple household expenses for the whole family
          </p>
          <p className="mt-0.5 text-xs text-white/90">
            Version {ABOUT.version}
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        <HelpCard />
        <Section title="Our promise to you">
          <ul className="grid grid-cols-3 gap-2">
            {PROMISES.map(({ title, color, Icon }) => (
              <li key={title} className="text-center">
                <IconBox color={color} Icon={Icon} className="mx-auto" />
                <p className="mt-2 text-xs font-medium text-[#000000]">
                  {title}
                </p>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <div className="grid items-start gap-4 sm:gap-6 lg:grid-cols-2">
        <div className="min-w-0 space-y-4 sm:space-y-6">
          <Section title="Common questions">
            <Questions onNavigateTab={onNavigateTab} />
          </Section>

          <Section title="What you can do">
            <ul className="grid grid-cols-2 gap-2.5">
              {PARTS.map(({ tab, title, detail, color, Icon }) => (
                <li key={tab}>
                  <button
                    type="button"
                    onClick={() => onNavigateTab(tab)}
                    className="flex h-full w-full flex-col rounded-2xl border border-[#E6EAF0] p-3 text-left transition-colors hover:bg-[#F8F9FA]"
                  >
                    <IconBox color={color} Icon={Icon} />
                    <span className="mt-2 text-sm font-medium text-[#000000]">
                      {title}
                    </span>
                    <span className="text-xs text-[#000000]/75">{detail}</span>
                  </button>
                </li>
              ))}
              <li className="col-span-2">
                <button
                  type="button"
                  onClick={onOpenAsk}
                  className="flex w-full items-center gap-3 rounded-2xl bg-[#390099]/10 p-3 text-left transition-colors hover:bg-[#390099]/20"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#390099] via-[#9e0059] to-[#ff5400] text-[#FFFFFF]">
                    <Sparkles className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-[#000000]">
                      Ask Spendli
                    </span>
                    <span className="block text-xs text-[#000000]/75">
                      Ask about your money by typing or speaking
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#390099]" />
                </button>
              </li>
            </ul>
          </Section>
        </div>

        <div className="min-w-0 space-y-4 sm:space-y-6">
          <WhatsNew />

          <Section title="Privacy and terms">
            <ul className="-mb-3 divide-y divide-dashed divide-[#DFE3E8] dark:!divide-white/15">
              {POLICY_ROWS.map(({ policy, Icon }) => (
                <li key={policy}>
                  <button
                    type="button"
                    onClick={() => setReading(policy)}
                    className="flex min-h-[48px] w-full items-center gap-3 text-left text-sm font-medium text-[#000000]"
                  >
                    <Icon className="h-5 w-5 shrink-0 text-[#390099]" />
                    <span className="flex-1">{POLICIES[policy].title}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#390099]" />
                  </button>
                </li>
              ))}
            </ul>
          </Section>

          <ShareCard />
        </div>
      </div>

      <div className="space-y-1 px-4 text-center text-xs text-[#000000]/75">
        <p>
          © {ABOUT.year} {ABOUT.company}. All rights reserved.
        </p>
        <p>{ABOUT.credit}</p>
      </div>

      {reading && (
        <PolicyDialog policy={reading} onClose={() => setReading(null)} />
      )}
    </div>
  );
}

function HelpCard() {
  const ways = [
    {
      title: "WhatsApp",
      href: buildWhatsAppUrl("Hello, I need help with Spendli.", ABOUT.phone),
      color: GREEN,
      Icon: MessageCircle,
    },
    {
      title: "Email",
      href: `mailto:${ABOUT.email}`,
      color: PURPLE,
      Icon: Mail,
    },
    {
      title: "Report a problem",
      href: `mailto:${ABOUT.email}?subject=${encodeURIComponent(
        `A problem in Spendli ${ABOUT.version}`
      )}&body=${encodeURIComponent("The page I was on:\n\nWhat went wrong:\n")}`,
      color: ORANGE,
      Icon: TriangleAlert,
    },
  ];
  return (
    <Section title="Need help?">
      <ul className="grid grid-cols-3 gap-2">
        {ways.map(({ title, href, color, Icon }) => (
          <li key={title}>
            <a
              href={href}
              target={href.startsWith("http") ? "_blank" : undefined}
              rel="noopener noreferrer"
              className="flex h-full flex-col items-center gap-2 rounded-2xl border border-[#E6EAF0] px-1.5 py-3 text-center text-xs font-medium text-[#000000] transition-colors hover:bg-[#F8F9FA]"
            >
              <IconBox color={color} Icon={Icon} />
              {title}
            </a>
          </li>
        ))}
      </ul>
      {/* For when no mail app opens, as on many computers */}
      <p className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-[#000000]/75">
        <span className="select-all">{ABOUT.phone}</span>
        <span className="select-all">{ABOUT.email}</span>
      </p>
    </Section>
  );
}

function WhatsNew() {
  const [all, setAll] = useState(false);
  return (
    <Section title="What's new">
      <SmoothList all={all}>
        {(full) => (
          <ul className="space-y-3">
            {(full ? WHATS_NEW : WHATS_NEW.slice(0, NEW_SHOWN)).map(
              ({ date, title, text }, i, list) => (
                <li key={title}>
                  {date !== list[i - 1]?.date && (
                    <p className="mb-2 text-xs font-medium text-[#9e0059]">
                      {date}
                    </p>
                  )}
                  <p className="text-sm font-medium text-[#000000]">{title}</p>
                  <p className="text-sm text-[#000000]/75">{text}</p>
                </li>
              )
            )}
          </ul>
        )}
      </SmoothList>
      {WHATS_NEW.length > NEW_SHOWN && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="-mb-2 mt-1 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-[#390099]"
        >
          {all ? "Show less" : "Show more"}
          <ChevronDown
            aria-hidden
            className={`h-4 w-4 transition-transform ${all ? "rotate-180" : ""}`}
          />
        </button>
      )}
    </Section>
  );
}

function ShareCard() {
  const { installed, canAsk, isIos } = useInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  function tellAFriend() {
    const message = `We use Spendli to keep track of our home spends, bills and shopping together. Have a look: ${window.location.origin}`;
    window.open(buildWhatsAppUrl(message), "_blank", "noopener,noreferrer");
  }

  return (
    <Section title="Like Spendli?">
      <p className="text-sm text-[#000000]/75">
        Tell a friend on WhatsApp. They start their own family and do not see
        yours.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={tellAFriend}
          className={buttonVariants({})}
        >
          <Share2 />
          Share Spendli
        </button>
        {!installed && (
          <button
            type="button"
            onClick={() => (canAsk ? void askToInstall() : setGuideOpen(true))}
            className={buttonVariants({ variant: "outline" })}
          >
            <Download />
            Install App
          </button>
        )}
      </div>
      <InstallGuide
        isIos={isIos}
        open={guideOpen}
        onOpenChange={setGuideOpen}
      />
    </Section>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader className="pb-3 sm:pb-3">
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function IconBox({
  color,
  Icon,
  className = "",
}: {
  color: string;
  Icon: LucideIcon;
  className?: string;
}) {
  return (
    <span
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${color} ${className}`}
    >
      <Icon className="h-[18px] w-[18px]" />
    </span>
  );
}
