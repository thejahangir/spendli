import {
  ShoppingBasket,
  Receipt,
  GraduationCap,
  Sparkles,
  HeartPulse,
  Wallet,
  Home,
  Zap,
  Milk,
  Car,
  Utensils,
  Gift,
  type LucideIcon,
} from "lucide-react";

const ICON_MAP: Record<string, LucideIcon> = {
  "shopping-basket": ShoppingBasket,
  receipt: Receipt,
  "graduation-cap": GraduationCap,
  sparkles: Sparkles,
  "heart-pulse": HeartPulse,
  wallet: Wallet,
  home: Home,
  zap: Zap,
  milk: Milk,
  car: Car,
  utensils: Utensils,
  gift: Gift,
};

export function CategoryIcon({
  name,
  className = "h-6 w-6",
}: {
  name?: string | null;
  className?: string;
}) {
  const Icon = (name && ICON_MAP[name]) || Wallet;
  return <Icon className={className} />;
}
