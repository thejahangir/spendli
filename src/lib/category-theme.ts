export interface CategoryTheme {
  color: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  solidBgClass: string;
}

const THEME_PALETTE: Record<string, CategoryTheme> = {
  groceries: {
    color: "#008000",
    bgClass: "bg-[#008000]/10",
    textClass: "text-[#008000]",
    borderClass: "border-[#008000]/25",
    solidBgClass: "bg-[#008000]",
  },
  milk: {
    color: "#1e96fc",
    bgClass: "bg-[#1e96fc]/10",
    textClass: "text-[#1e96fc]",
    borderClass: "border-[#1e96fc]/25",
    solidBgClass: "bg-[#1e96fc]",
  },
  rent: {
    color: "#5B4DF0",
    bgClass: "bg-[#5B4DF0]/10",
    textClass: "text-[#5B4DF0]",
    borderClass: "border-[#5B4DF0]/25",
    solidBgClass: "bg-[#5B4DF0]",
  },
  electricity: {
    color: "#D97706",
    bgClass: "bg-[#D97706]/10",
    textClass: "text-[#D97706]",
    borderClass: "border-[#D97706]/25",
    solidBgClass: "bg-[#D97706]",
  },
  maid: {
    color: "#7C3AED",
    bgClass: "bg-[#7C3AED]/10",
    textClass: "text-[#7C3AED]",
    borderClass: "border-[#7C3AED]/25",
    solidBgClass: "bg-[#7C3AED]",
  },
  school: {
    color: "#0D9488",
    bgClass: "bg-[#0D9488]/10",
    textClass: "text-[#0D9488]",
    borderClass: "border-[#0D9488]/25",
    solidBgClass: "bg-[#0D9488]",
  },
  medical: {
    color: "#E11D48",
    bgClass: "bg-[#E11D48]/10",
    textClass: "text-[#E11D48]",
    borderClass: "border-[#E11D48]/25",
    solidBgClass: "bg-[#E11D48]",
  },
  others: {
    color: "#DB2777",
    bgClass: "bg-[#DB2777]/10",
    textClass: "text-[#DB2777]",
    borderClass: "border-[#DB2777]/25",
    solidBgClass: "bg-[#DB2777]",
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
  "bg-[#1e96fc]/15 text-[#1e96fc] ring-[#1e96fc]/20",
  "bg-[#008000]/15 text-[#008000] ring-[#008000]/20",
  "bg-[#7C3AED]/15 text-[#7C3AED] ring-[#7C3AED]/20",
  "bg-[#D97706]/15 text-[#D97706] ring-[#D97706]/20",
  "bg-[#E11D48]/15 text-[#E11D48] ring-[#E11D48]/20",
  "bg-[#0D9488]/15 text-[#0D9488] ring-[#0D9488]/20",
];

export function getAvatarTheme(index: number): string {
  return AVATAR_THEMES[Math.abs(index) % AVATAR_THEMES.length];
}
