export type SuggestionStatus = "pending" | "paid" | "dismissed";
export type PaymentMethod = "cash" | "bank";
export type VendorStatus = "paid" | "unpaid";
export type MarketRequestStatus = "open" | "in_progress" | "completed";
export type SubscriptionBillingCycle = "monthly" | "yearly";
export type SubscriptionStatus = "active" | "cancelled" | "ignored";

/** A bill or subscription that comes back by itself. */
export interface Bill {
  id: string;
  household_id: string;
  name: string;
  /** What is expected next. 0 = not known yet. */
  amount: number;
  category: string;
  jar_id: string | null;
  every_months: number;
  due_day: number;
  /** The next one that is not paid yet */
  due_date: string;
  remind_days: number;
  is_subscription: boolean;
  status: "active" | "stopped";
  created_at: string;
}

export interface BillPayment {
  id: string;
  household_id: string;
  bill_id: string;
  expense_id: string | null;
  /** linked = the spend was there already, done = paid without a spend */
  kind: "paid" | "linked" | "done" | "skip";
  due_date: string;
  next_due: string;
  amount: number;
  paid_on: string;
  paid_by: string | null;
  created_at: string;
}

/** A subscription the way Ask Spendli reads it. Made from bills. */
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
  /** Spends of this much are asked first. Missing until migration 022. */
  ask_above?: number | null;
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
  // Missing until migration 014 has been run
  /** What the family calls this person */
  nickname?: string | null;
  is_head?: boolean;
  joined_at?: string | null;
  // Missing until migration 016 has been run
  /** The kinds of phone alerts this person does not want */
  alerts_off?: string[];
  created_at: string;
}

/** Someone who used the family code and waits for a yes. */
export interface JoinRequest {
  user_id: string;
  household_id: string;
  household_name: string;
  full_name: string;
  status: "waiting" | "declined";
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
  /** Empty until migration 011 has been run */
  kind?: HelperKind | null;
  pay_day?: number | null;
  /** First month that has to be paid */
  start_month?: string | null;
  created_at: string;
}

export type HelperKind = "person" | "delivery" | "bill";

export interface HelperPayment {
  id: string;
  household_id: string;
  vendor_id: string;
  expense_id: string | null;
  /** skip = paid outside Spendli, early = part of the pay given before */
  kind: "full" | "early" | "skip";
  /** First day of the month it is for */
  month: string;
  amount: number;
  payment_method: PaymentMethod;
  paid_on: string;
  absent_days: number;
  early_used: number;
  paid_by: string | null;
  created_at: string;
}

export interface HelperAbsence {
  id: string;
  household_id: string;
  vendor_id: string;
  absent_on: string;
  added_by: string | null;
  /** The payment this day was taken off from */
  settled_by: string | null;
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
  // Missing until migration 012 has been run
  quantity_label?: string | null;
  /** A sub category from the Bring Home list, e.g. "Vegetables" */
  category?: string | null;
  is_urgent?: boolean;
  checked_by?: string | null;
  /** Set when the shopping is finished. Ticked without it = in the basket */
  settled_at?: string | null;
  trip_id?: string | null;
  expense_id?: string | null;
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

/** A bill to pay the way Home, alerts and Ask Spendli read it. Made from bills. */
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

/** The budget from this month on, until the next row. From migration 013. */
export interface BudgetHistoryRow {
  /** A budget id, or the household id for the whole family budget */
  budget_id: string;
  /** First day of the month */
  month: string;
  amount: number;
}

/** Something big that somebody would like to buy */
export interface SpendAsk {
  id: string;
  household_id: string;
  asked_by: string;
  what: string;
  amount: number;
  note: string | null;
  status: "open" | "bought" | "dropped";
  created_at: string;
}

export interface SpendAskAnswer {
  ask_id: string;
  user_id: string;
  household_id: string;
  answer: "yes" | "talk";
  created_at: string;
}

export type UdhaarKind = "gave" | "got" | "credit";
export type UdhaarPlace = PaymentMethod | "none";

/** Somebody the family gave money to or took it from, or a shop khata */
export interface UdhaarPerson {
  id: string;
  household_id: string;
  name: string;
  phone: string | null;
  kind: "person" | "shop";
  /** Above zero: they have to give us. Below zero: we have to give them. */
  balance: number;
  due_on: string | null;
  changed_at: string;
  created_at: string;
}

export interface UdhaarEntry {
  id: string;
  household_id: string;
  person_id: string;
  /** credit = things taken from a shop, to pay later */
  kind: UdhaarKind;
  amount: number;
  /** none = the cash and bank balance stays the same */
  place: UdhaarPlace;
  happened_on: string;
  note: string | null;
  expense_id: string | null;
  added_by: string | null;
  created_at: string;
}

export interface SpendReply {
  id: string;
  expense_id: string;
  household_id: string;
  user_id: string;
  kind: "heart" | "thanks" | "ask" | "answer";
  /** Only for an answer */
  body: string | null;
  created_at: string;
}
