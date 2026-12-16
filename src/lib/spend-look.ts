import { getCategoryTheme } from "@/lib/category-theme";
import { getSpendCategory, toSpendCategory } from "@/lib/spend-categories";

/** The picture and colour of a spend: the same as its category in Add Spend */
export function spendLook(spend: { category: string; note: string | null }) {
  const { label, icon } = getSpendCategory(
    toSpendCategory(spend.category, spend.note ?? "")
  );
  return { icon, theme: getCategoryTheme(label) };
}
