export type Category = { name: string; emoji: string; subcategories: string[] };
export type Config = {
  categories: Category[];
  payment_types: string[];
  account_types: string[];
};
export type ConfigKey = keyof Config;
export type ConfigChange =
  | { key: ConfigKey; action: "save"; previous: string | null; value: Category | string }
  | { key: Exclude<ConfigKey, "account_types">; action: "delete"; previous: string }
  | { key: ConfigKey; action: "move"; previous: string; position: number }
  | { key: ConfigKey; action: "reorder"; order: string[] };

export type Expense = {
  id: string;
  date: string;
  amount: number;
  category: string;
  sub_category: string;
  note: string;
  account_type: string;
  payment_type: string;
  request_key?: string;
};

export const defaults: Config = {
  categories: [
    { name: "Food", emoji: "🍽️", subcategories: ["Restaurant", "Bakery"] },
    { name: "Grocery", emoji: "🛒", subcategories: ["Vegetable", "Meat"] },
    { name: "Utilities", emoji: "💡", subcategories: ["Mobile Recharge", "Broadband (Wi-Fi)", "EB", "Gas", "Cable TV"] },
    { name: "Automobile", emoji: "🚗", subcategories: ["Car Fuel", "Bike Fuel", "Car Service", "Bike Service", "Insurance", "Toll"] },
    { name: "Health", emoji: "❤️", subcategories: ["Hospital Bill", "Pharmacy", "Health Insurance"] },
    { name: "Entertainment", emoji: "🎬", subcategories: ["Movie", "OTT", "Sports", "Concert"] },
    { name: "Travel", emoji: "✈️", subcategories: ["Cab", "Bus", "Train", "Flight", "Hotel", "Entry Fee", "Toll"] },
    { name: "Household", emoji: "🏠", subcategories: ["Rent", "Home Maintenance", "Household Tools"] },
    { name: "Personal", emoji: "🎁", subcategories: ["Personal Care", "Gift / Donation"] },
    { name: "Others", emoji: "📦", subcategories: ["Other"] },
  ],
  payment_types: ["Cash", "UPI", "Card"],
  account_types: ["Expense"],
};

export const filters = {
  today: "Today", yesterday: "Yesterday", thisWeek: "Current week", lastWeek: "Last week",
  thisMonth: "Current month", lastMonth: "Last month", thisYear: "Current year",
  lastYear: "Last year", last30Days: "Last 30 days", last60Days: "Last 60 days",
  last90Days: "Last 90 days", last3Months: "Last 3 months", last6Months: "Last 6 months",
  thisQuarter: "Current quarter", lastQuarter: "Last quarter", custom: "Custom dates",
} as const;
export type Filter = keyof typeof filters;
export type DateRange = { from: string; to: string };

export function chartMonthRange(months: number, now = new Date()): DateRange {
  return {
    from: new Date(now.getFullYear(), now.getMonth() - months + 1, 1).toISOString(),
    to: new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString(),
  };
}

export function localDate(date: Date): string {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

export function dateRange(filter: Filter, start: string, end: string, now = new Date()): DateRange | null {
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  const monday = d - ((now.getDay() + 6) % 7);
  const rollingEnd = new Date(y, m, d + 1);
  const quarterStart = Math.floor(m / 3) * 3;
  const dates: Record<Exclude<Filter, "custom">, [Date, Date]> = {
    today: [new Date(y, m, d), new Date(y, m, d + 1)],
    yesterday: [new Date(y, m, d - 1), new Date(y, m, d)],
    thisWeek: [new Date(y, m, monday), new Date(y, m, monday + 7)],
    lastWeek: [new Date(y, m, monday - 7), new Date(y, m, monday)],
    thisMonth: [new Date(y, m, 1), new Date(y, m + 1, 1)],
    lastMonth: [new Date(y, m - 1, 1), new Date(y, m, 1)],
    thisYear: [new Date(y, 0, 1), new Date(y + 1, 0, 1)],
    lastYear: [new Date(y - 1, 0, 1), new Date(y, 0, 1)],
    last30Days: [new Date(y, m, d - 29), rollingEnd],
    last60Days: [new Date(y, m, d - 59), rollingEnd],
    last90Days: [new Date(y, m, d - 89), rollingEnd],
    last3Months: [new Date(y, m - 2, 1), rollingEnd],
    last6Months: [new Date(y, m - 5, 1), rollingEnd],
    thisQuarter: [new Date(y, quarterStart, 1), new Date(y, quarterStart + 3, 1)],
    lastQuarter: [new Date(y, quarterStart - 3, 1), new Date(y, quarterStart, 1)],
  };
  if (filter !== "custom") {
    const [from, to] = dates[filter];
    return { from: from.toISOString(), to: to.toISOString() };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || start > end) return null;
  const from = new Date(`${start}T00:00:00`);
  const to = new Date(`${end}T00:00:00`);
  if (!Number.isFinite(+from) || !Number.isFinite(+to) || localDate(from) !== start || localDate(to) !== end) return null;
  to.setDate(to.getDate() + 1);
  return { from: from.toISOString(), to: to.toISOString() };
}

export function paise(amount: number) {
  return Math.round(amount * 100);
}

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
export function money(units: number) {
  return inr.format(units / 100);
}

export function summarize(expenses: Expense[], field: "category" | "payment_type") {
  const groups = new Map<string, number>();
  for (const expense of expenses) {
    const name = expense[field];
    groups.set(name, (groups.get(name) ?? 0) + paise(expense.amount));
  }
  return Array.from(groups, ([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total);
}
