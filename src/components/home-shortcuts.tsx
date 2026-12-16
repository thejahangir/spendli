import {
  CalendarClock,
  ReceiptText,
  ShoppingCart,
  type LucideIcon,
} from "lucide-react";
import type { AppTabId } from "@/components/tabs/home-tab";
import type { BillView } from "@/lib/bills";

interface HomeShortcutsProps {
  toBuy: number;
  bills: BillView[];
  /** Null when there are no monthly payments yet */
  unpaid: number | null;
  onOpen: (tab: AppTabId) => void;
}

/** Big picture buttons, like the apps on a phone */
export function HomeShortcuts({
  toBuy,
  bills,
  unpaid,
  onOpen,
}: HomeShortcutsProps) {
  const late = bills.filter((b) => b.days < 0).length;
  const soon = bills.filter((b) => b.group === "week").length;

  const buttons: {
    tab: AppTabId;
    title: string;
    detail: string;
    isDue?: boolean;
    Icon: LucideIcon;
    look: string;
  }[] = [
    {
      tab: "shopping",
      title: "Shopping List",
      detail: toBuy > 0 ? `${toBuy} to buy` : "Empty",
      Icon: ShoppingCart,
      look: "from-[#ff7a33] to-[#e04a00]",
    },
    {
      tab: "forecast",
      title: "Bills",
      detail:
        bills.length === 0
          ? "Add bills"
          : late > 0
            ? `${late} late`
            : soon > 0
              ? `${soon} due soon`
              : "All okay",
      isDue: late > 0,
      Icon: ReceiptText,
      look: "from-[#c2187a] to-[#9e0059]",
    },
    {
      tab: "vendors",
      title: "Monthly Payments",
      detail:
        unpaid === null
          ? "Maid, milk"
          : unpaid > 0
            ? `${unpaid} to pay`
            : "All paid",
      isDue: Boolean(unpaid),
      Icon: CalendarClock,
      look: "from-[#6a35d6] to-[#390099]",
    },
  ];

  return (
    <div className="grid grid-cols-3 gap-2 md:grid-cols-1 xl:grid-cols-3">
      {buttons.map(({ tab, title, detail, isDue, Icon, look }) => (
        <button
          key={tab}
          type="button"
          onClick={() => onOpen(tab)}
          className="flex flex-col items-center gap-2 rounded-2xl border border-[#E6EAF0] bg-[#FFFFFF] px-1 py-3 text-center transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#390099] md:flex-row md:px-2.5 md:py-2 md:text-left xl:flex-col xl:px-1 xl:py-3 xl:text-center"
        >
          <span
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-b text-white md:h-9 md:w-9 md:rounded-xl xl:h-12 xl:w-12 xl:rounded-2xl ${look}`}
          >
            <Icon className="h-6 w-6 md:h-5 md:w-5 xl:h-6 xl:w-6" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col justify-between">
            <span className="block text-xs font-medium leading-tight text-[#000000]">
              {title}
            </span>
            <span
              className={`mt-1 block text-[11px] leading-tight ${
                isDue ? "font-medium text-[#ff0054]" : "text-[#000000]/75"
              }`}
            >
              {detail}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}
