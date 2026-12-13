export interface CategoryTheme {
  color: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  solidBgClass: string;
}

const THEME_PALETTE: Record<string, CategoryTheme> = {
  groceries: {
    color: "#9e0059",
    bgClass: "bg-[#9e0059]/10",
    textClass: "text-[#9e0059]",
    borderClass: "border-[#9e0059]/25",
    solidBgClass: "bg-[#9e0059]",
  },
  milk: {
    color: "#390099",
    bgClass: "bg-[#390099]/10",
    textClass: "text-[#390099]",
    borderClass: "border-[#390099]/25",
    solidBgClass: "bg-[#390099]",
  },
  rent: {
    color: "#ff0054",
    bgClass: "bg-[#ff0054]/10",
    textClass: "text-[#ff0054]",
    borderClass: "border-[#ff0054]/25",
    solidBgClass: "bg-[#ff0054]",
  },
  electricity: {
    color: "#ff5400",
    bgClass: "bg-[#ff5400]/10",
    textClass: "text-[#ff5400]",
    borderClass: "border-[#ff5400]/25",
    solidBgClass: "bg-[#ff5400]",
  },
  maid: {
    color: "#9e0059",
    bgClass: "bg-[#9e0059]/10",
    textClass: "text-[#9e0059]",
    borderClass: "border-[#9e0059]/25",
    solidBgClass: "bg-[#9e0059]",
  },
  school: {
    color: "#9e0059",
    bgClass: "bg-[#9e0059]/15",
    textClass: "text-[#9e0059]",
    borderClass: "border-[#9e0059]/30",
    solidBgClass: "bg-[#9e0059]",
  },
  medical: {
    color: "#ff0054",
    bgClass: "bg-[#ff0054]/10",
    textClass: "text-[#ff0054]",
    borderClass: "border-[#ff0054]/25",
    solidBgClass: "bg-[#ff0054]",
  },
  others: {
    color: "#390099",
    bgClass: "bg-[#390099]/10",
    textClass: "text-[#390099]",
    borderClass: "border-[#390099]/25",
    solidBgClass: "bg-[#390099]",
  },
};

export function getCategoryTheme(label?: string | null): CategoryTheme {
  const lower = (label || "").toLowerCase();

  if (/(grocer|kitchen|food|veg|fruit|rice|atta|oil)/.test(lower)) {
    return THEME_PALETTE.groceries;
  }
  if (/(milk|daily|dairy|bread|curd|egg)/.test(lower)) {
    return THEME_PALETTE.milk;
  }
  if (/(rent|house|home|maintenance|society)/.test(lower)) {
    return THEME_PALETTE.rent;
  }
  if (/(electric|bill|power|wifi|gas|recharge|cable|water)/.test(lower)) {
    return THEME_PALETTE.electricity;
  }
  if (/(maid|help|cook|driver|clean)/.test(lower)) {
    return THEME_PALETTE.maid;
  }
  if (/(school|kid|tuition|fee|education|book)/.test(lower)) {
    return THEME_PALETTE.school;
  }
  if (/(medical|health|doctor|medicine|pharma|hospital)/.test(lower)) {
    return THEME_PALETTE.medical;
  }
  if (/(treat|dinner|gift|festival|other|personal|allow|fuel)/.test(lower)) {
    return THEME_PALETTE.others;
  }

  return THEME_PALETTE.milk;
}

const AVATAR_THEMES = [
  "bg-[#390099]/15 text-[#390099] ring-[#390099]/20",
  "bg-[#9e0059]/15 text-[#9e0059] ring-[#9e0059]/20",
  "bg-[#9e0059]/15 text-[#9e0059] ring-[#9e0059]/20",
  "bg-[#ff5400]/15 text-[#ff5400] ring-[#ff5400]/20",
  "bg-[#ff0054]/15 text-[#ff0054] ring-[#ff0054]/20",
  "bg-[#9e0059]/15 text-[#9e0059] ring-[#9e0059]/25",
];

export function getAvatarTheme(index: number): string {
  return AVATAR_THEMES[Math.abs(index) % AVATAR_THEMES.length];
}
