export type SuggestionStatus = "pending" | "paid" | "dismissed";
export type PaymentMethod = "cash" | "bank";
export type VendorStatus = "paid" | "unpaid";
export type MarketRequestStatus = "open" | "in_progress" | "completed";
export type SubscriptionBillingCycle = "monthly" | "yearly";
export type SubscriptionStatus = "active" | "cancelled" | "ignored";

export interface RecurringSubscription {
  id: string;
  household_id: string;
  title: string;
  amount: number;
  billing_cycle: SubscriptionBillingCycle;
  next_due_date: string;
  status: SubscriptionStatus;
  detected_automatically: boolean;
  created_at: string;
}

export interface PantryCycle {
  id: string;
  household_id: string;
  item_name: string;
  average_days_between_orders: number;
  last_bought_date: string;
  next_expected_date: string;
  default_quantity: string;
  created_at: string;
}

export interface GoalJar {
  id: string;
  household_id: string;
  title: string;
  icon: string;
  target_amount: number;
  saved_amount: number;
  target_date: string;
  is_family_treat_jar: boolean;
  created_at: string;
}

export interface PriceBookEntry {
  id: string;
  household_id: string;
  item_name: string;
  unit_label: string;
  unit_price: number;
  store_or_note: string | null;
  recorded_date: string;
  created_at: string;
}

export interface Household {
  id: string;
  name: string;
  invite_code: string;
  monthly_budget_limit: number;
  cash_in_hand_balance: number;
  bank_balance: number;
  rainy_day_savings: number;
  created_by: string | null;
  created_at: string;
}

export interface Profile {
  id: string;
  full_name: string;
  avatar_url: string | null;
  phone_number: string | null;
  household_id: string | null;
  sunday_brief_time?: string | null;
  created_at: string;
}

export interface BudgetJar {
  id: string;
  household_id: string;
  name: string;
  icon: string;
  monthly_limit: number;
  created_at: string;
}

export interface Vendor {
  id: string;
  household_id: string;
  name: string;
  default_amount: number;
  due_date: string;
  status: VendorStatus;
  created_at: string;
}

export interface ShoppingItem {
  id: string;
  household_id: string;
  item_name: string;
  estimated_cost: number | null;
  added_by: string;
  is_checked: boolean;
  checked_at: string | null;
  created_at: string;
}

export interface Expense {
  id: string;
  household_id: string;
  jar_id: string | null;
  vendor_id?: string | null;
  user_id: string;
  amount: number;
  category: string;
  note: string | null;
  receipt_url: string | null;
  expense_date: string;
  is_recurring: boolean;
  is_private: boolean;
  payment_method: PaymentMethod;
  created_at: string;
  profiles?: Pick<Profile, "id" | "full_name" | "avatar_url"> | null;
  budget_jars?: Pick<BudgetJar, "id" | "name" | "icon"> | null;
}

export interface AISuggestion {
  id: string;
  household_id: string;
  jar_id: string | null;
  title: string;
  predicted_amount: number;
  category: string;
  expected_date: string;
  status: SuggestionStatus;
  created_at: string;
}

export interface MarketRequestItem {
  id: string;
  request_id: string;
  item_name: string;
  quantity_label: string;
  category: string;
  is_bought: boolean;
  created_at?: string;
}

export interface MarketRequest {
  id: string;
  household_id: string;
  created_by: string;
  assigned_to: string | null;
  title: string;
  status: MarketRequestStatus;
  total_spent: number | null;
  payment_method: PaymentMethod;
  created_at: string;
  completed_at: string | null;
  market_request_items?: MarketRequestItem[];
}

export interface HouseholdWorkspaceData {
  profile: Profile;
  household: Household;
  members: Profile[];
  jars: BudgetJar[];
  expenses: Expense[];
  suggestions: AISuggestion[];
  vendors: Vendor[];
  shoppingList: ShoppingItem[];
  marketRequests: MarketRequest[];
}

export interface WeeklyBriefTopDrift {
  category: string;
  amount: number;
  delta_percent: number;
  insight: string;
}

export interface WeeklyBriefErrandsSnapshot {
  completed_count: number;
  pending_count: number;
  top_pending_items: string[];
}

export interface WeeklyBriefSummaryPayload {
  total_spent: number;
  previous_week_spent: number;
  percent_change: number;
  top_spending_drift: WeeklyBriefTopDrift;
  errands_snapshot: WeeklyBriefErrandsSnapshot;
  actionable_tip: string;
  headline: string;
}

export interface WeeklyHouseholdBrief {
  id: string;
  household_id: string;
  week_start_date: string;
  week_end_date: string;
  summary_payload: WeeklyBriefSummaryPayload;
  is_dismissed: boolean;
  created_at: string;
}
