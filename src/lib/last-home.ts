import type { BudgetJar, Expense, Household, Profile } from "@/types/database";

/**
 * What Add Spend needs, kept on this phone. So Spendli can be opened without
 * internet and a spend can still be added. Gone after logging out.
 */
export interface LastHome {
  profile: Profile;
  household: Household;
  jars: BudgetJar[];
  /** Newest first */
  expenses: Expense[];
}

const KEY = "spendli_last_home";

export function keepLastHome(home: LastHome) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(home));
  } catch {
    // Too much for this phone. An older one would show wrong amounts.
    forgetLastHome();
  }
}

export function readLastHome(): LastHome | null {
  try {
    const home = JSON.parse(window.localStorage.getItem(KEY) || "null");
    return home?.profile?.id &&
      home.household?.id &&
      Array.isArray(home.jars) &&
      Array.isArray(home.expenses)
      ? home
      : null;
  } catch {
    return null;
  }
}

export function forgetLastHome() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing was kept
  }
}
