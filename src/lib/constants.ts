export interface QuickTapOption {
  id: string;
  label: string;
  icon: string;
  jarHints: string[];
  defaultNote: string;
}

export const QUICK_TAP_CATEGORIES: QuickTapOption[] = [
  {
    id: "groceries",
    label: "Groceries",
    icon: "shopping-basket",
    jarHints: ["kitchen", "grocer", "food", "vegetable"],
    defaultNote: "Vegetables & groceries",
  },
  {
    id: "rent",
    label: "Rent",
    icon: "home",
    jarHints: ["rent", "bill", "house", "maintenance"],
    defaultNote: "Monthly house rent",
  },
  {
    id: "electricity",
    label: "Electricity",
    icon: "zap",
    jarHints: ["bill", "electric", "utility", "rent"],
    defaultNote: "Electricity bill",
  },
  {
    id: "milk",
    label: "Milk",
    icon: "milk",
    jarHints: ["grocer", "kitchen", "milk", "dairy"],
    defaultNote: "Daily milk",
  },
  {
    id: "home-help",
    label: "Maid",
    icon: "sparkles",
    jarHints: ["maid", "help", "daily", "cook"],
    defaultNote: "Maid & daily help",
  },
  {
    id: "medical",
    label: "Medical",
    icon: "heart-pulse",
    jarHints: ["medical", "health", "doctor", "medicine"],
    defaultNote: "Medicines & checkup",
  },
  {
    id: "kids",
    label: "School Fees",
    icon: "graduation-cap",
    jarHints: ["school", "kid", "tuition", "fee"],
    defaultNote: "School fees & books",
  },
  {
    id: "other",
    label: "Others",
    icon: "wallet",
    jarHints: ["other", "misc", "personal", "allowance"],
    defaultNote: "Household spend",
  },
];

export const JAR_ICON_OPTIONS = [
  { id: "shopping-basket", label: "Groceries" },
  { id: "receipt", label: "Bills" },
  { id: "graduation-cap", label: "School Fees" },
  { id: "sparkles", label: "Maid" },
  { id: "heart-pulse", label: "Medical" },
  { id: "wallet", label: "Personal" },
  { id: "home", label: "Home" },
  { id: "zap", label: "Power" },
  { id: "milk", label: "Milk" },
  { id: "car", label: "Travel" },
  { id: "utensils", label: "Eating Out" },
  { id: "gift", label: "Gifts" },
];
