import { useMemo, useState } from "react";
import { localDate, money, paise, type Expense } from "../lib/model";

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const monthLabel = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" });

export function calendarRange(month: Date) {
  const from = new Date(month.getFullYear(), month.getMonth(), 1);
  const to = new Date(month.getFullYear(), month.getMonth() + 1, 1);
  return { from: from.toISOString(), to: to.toISOString() };
}

export function ExpenseCalendar({ month, expenses, onDay }: {
  month: Date; expenses: Expense[]; onDay: (date: string, expenses: Expense[]) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const byDay = useMemo(() => {
    const entries = new Map<string, Expense[]>();
    for (const expense of expenses) {
      const day = localDate(new Date(expense.date));
      entries.set(day, [...(entries.get(day) ?? []), expense]);
    }
    return entries;
  }, [expenses]);
  const start = new Date(month.getFullYear(), month.getMonth(), 1);
  const offset = (start.getDay() + 6) % 7;
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((offset + days) / 7) * 7 }, (_, index) => {
    const date = new Date(month.getFullYear(), month.getMonth(), index - offset + 1);
    return { date, day: date.getDate(), key: localDate(date), inMonth: date.getMonth() === month.getMonth() };
  });
  const today = localDate(new Date());

  return <section className={`panel calendar-panel${expanded ? " calendar-expanded" : ""}`}>
    <header className="section-head">
      <div><p className="eyebrow">MONTHLY VIEW</p><h2>{monthLabel.format(month)}</h2></div>
      <div className="calendar-header-actions">
        <span className="calendar-total">{money(expenses.reduce((sum, entry) => sum + paise(entry.amount), 0))}</span>
        <button className="button secondary calendar-expand" onClick={() => setExpanded((value) => !value)}>
          {expanded ? "Exit full view" : "Full view"}
        </button>
      </div>
    </header>
    <div className="calendar-weekdays">{weekdays.map((day) => <span key={day}>{day}</span>)}</div>
    <div className="calendar-grid">{cells.map(({ day, key, inMonth }) => {
      const daily = byDay.get(key) ?? [];
      const total = daily.reduce((sum, entry) => sum + paise(entry.amount), 0);
      return <button key={key} className={`calendar-day${inMonth ? "" : " outside"}${key === today ? " today" : ""}`}
        disabled={!inMonth} onClick={() => onDay(key, daily)}
        aria-label={`${monthLabel.format(month)} ${day}, ${money(total)}, ${daily.length} expenses`}>
        <span className="calendar-date">{day}</span>
        {daily.length ? <><strong>{money(total)}</strong><small>{daily.length} {daily.length === 1 ? "expense" : "expenses"}</small></> : <small>—</small>}
      </button>;
    })}</div>
    <p className="calendar-help">Select a date to view, add, or edit its expenses.</p>
  </section>;
}
