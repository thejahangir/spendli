import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";

const LOOKS = {
  pink: {
    tile: "tint-pink",
    icon: "bg-[#9e0059]/10 text-[#9e0059]",
  },
  blue: {
    tile: "tint-blue",
    icon: "bg-[#1e96fc]/10 text-[#1e96fc]",
  },
  orange: {
    tile: "tint-orange",
    icon: "bg-[#ff5400]/10 text-[#ff5400]",
  },
};

export const tileClass =
  "relative block h-full w-full overflow-hidden rounded-[22px] border border-[#E6EAF0] bg-[#FFFFFF] text-left text-[#000000] shadow-[0_2px_12px_-2px_rgba(15,23,42,0.05)]";

interface MoneyTileProps {
  look: keyof typeof LOOKS;
  Icon: LucideIcon;
  title: string;
  amount: number;
  detail: ReactNode;
  /** At the top right */
  corner: ReactNode;
  className?: string;
}

/** The inside of a money card: cash, bank or emergency savings */
export function MoneyTile({
  look,
  Icon,
  title,
  amount,
  detail,
  corner,
  className,
}: MoneyTileProps) {
  const { tile, icon } = LOOKS[look];
  const money = formatCurrency(amount);
  // Lakhs must fit on the smallest phones too, never cut off
  const size =
    money.length > 8 ? "text-[min(22px,4.9vw)]" : "text-[min(22px,6vw)]";
  return (
    <span className={cn("flex h-full flex-col p-4 sm:p-5", tile, className)}>
      <span className="flex items-center justify-between gap-2">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${icon}`}
        >
          <Icon className="h-4 w-4" />
        </span>
        {corner}
      </span>
      <span className="mt-3 block text-xs font-medium">{title}</span>
      <span
        className={`mt-0.5 block truncate ${size} font-medium leading-7 tracking-tight tabular-nums sm:text-2xl ${
          amount < 0 ? "text-[#ff0054]" : ""
        }`}
      >
        {money}
      </span>
      <span className="mt-1 block text-xs">{detail}</span>
    </span>
  );
}
