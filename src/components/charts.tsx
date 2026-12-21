import { useEffect, useState } from "react";
import { localDate, money, paise, type Config, type Expense } from "../lib/model";

export type ChartType = "category" | "payment" | "categoryPayment" | "monthlyCompare" | "monthlyTrend";
export const chartTypes: { value: ChartType; label: string; monthly: boolean }[] = [
  { value: "category", label: "Category chart", monthly: false },
  { value: "payment", label: "Payment type chart", monthly: false },
  { value: "categoryPayment", label: "Category payment chart", monthly: false },
  { value: "monthlyCompare", label: "Monthly compare chart", monthly: true },
  { value: "monthlyTrend", label: "Monthly expense trends", monthly: true },
];
export const chartMonthFilters = [3, 6, 12, 24] as const;
export type ChartMonths = typeof chartMonthFilters[number];
const colors = ["#416b51", "#94af73", "#e0aa58", "#7b9caa", "#a281a7", "#da896e", "#718466", "#5d6b91", "#c08c69", "#6aa18a"];
const shortMonth = new Intl.DateTimeFormat("en-IN", { month: "short", year: "2-digit" });

function compactInr(value: number) {
  const rupees = value / 100;
  if (rupees >= 100000) return `₹${(rupees / 100000).toFixed(rupees >= 1000000 ? 0 : 1)}L`;
  if (rupees >= 1000) return `₹${(rupees / 1000).toFixed(rupees >= 10000 ? 0 : 1)}k`;
  return `₹${Math.round(rupees)}`;
}

function keyDown(event: React.KeyboardEvent, action: () => void) {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    action();
  }
}

function Axis({ max, left, top, chartHeight, width }: {
  max: number; left: number; top: number; chartHeight: number; width: number;
}) {
  return <g className="chart-axis">
    {[0, 1, 2, 3, 4].map((tick) => {
      const y = top + chartHeight - chartHeight * tick / 4;
      return <g key={tick}><line x1={left} x2={width - 15} y1={y} y2={y}/>
        <text x={left - 8} y={y + 4} textAnchor="end">{compactInr(max * tick / 4)}</text></g>;
    })}
  </g>;
}

function EmptyChart() {
  return <div className="empty"><strong>No spending to chart</strong><span>Select another account or date range.</span></div>;
}

function ChartLegend({ names, hidden, onToggle }: { names: string[]; hidden: Set<string>; onToggle: (name: string) => void }) {
  return <div className="bar-legend" aria-label="Chart legend">{names.map((name, index) => <button type="button" key={name}
    className={hidden.has(name) ? "legend-hidden" : ""} aria-pressed={!hidden.has(name)} onClick={() => onToggle(name)}>
    <i style={{ background: colors[index % colors.length] }}/>{name}
  </button>)}</div>;
}

function CategoryBars({ expenses, legendNames, hidden, onToggle, onSelect }: {
  expenses: Expense[]; legendNames: string[]; hidden: Set<string>; onToggle: (name: string) => void;
  onSelect: (title: string, expenses: Expense[]) => void;
}) {
  const categories = new Map<string, Map<string, number>>();
  for (const expense of expenses) {
    const items = categories.get(expense.category) ?? new Map<string, number>();
    items.set(expense.sub_category, (items.get(expense.sub_category) ?? 0) + paise(expense.amount));
    categories.set(expense.category, items);
  }

  const bars = [...categories].map(([name, items]) => ({ name, items: [...items], total: [...items.values()].reduce((a, b) => a + b, 0) }))
    .sort((a, b) => b.total - a.total);
  const subNames = legendNames;
  const max = Math.max(...bars.map(({ total }) => total), 1);
  const width = Math.max(720, bars.length * 115 + 110), left = 72, top = 20, chartHeight = 250, bottom = 58;
  if (!bars.length) return <><EmptyChart/><ChartLegend names={subNames} hidden={hidden} onToggle={onToggle}/></>;
  return <>
    <div className="chart-scroll"><svg className="bar-chart" width={width} height={top + chartHeight + bottom} viewBox={`0 0 ${width} ${top + chartHeight + bottom}`} aria-label="Category spending stacked by subcategory">
      <Axis max={max} left={left} top={top} chartHeight={chartHeight} width={width}/>
      {bars.map(({ name, items, total }, index) => {
        const band = (width - left - 15) / bars.length;
        const barWidth = Math.min(58, band * .58), x = left + band * index + (band - barWidth) / 2;
        let accumulated = 0;
        return <g key={name}>
          {items.sort((a, b) => b[1] - a[1]).map(([sub, amount]) => {
            const height = amount / max * chartHeight;
            const y = top + chartHeight - accumulated - height;
            accumulated += height;
            const selected = expenses.filter((expense) => expense.category === name && expense.sub_category === sub);
            const select = () => onSelect(`${name} · ${sub}`, selected);
            return <rect key={sub} x={x} y={y} width={barWidth} height={height} rx="3"
              fill={colors[subNames.indexOf(sub) % colors.length]} className="chart-target"
              role="button" tabIndex={0} aria-label={`${name}, ${sub}: ${money(amount)}`}
              onClick={select} onKeyDown={(event) => keyDown(event, select)}/>;
          })}
          <text className="bar-value" x={x + barWidth / 2} y={top + chartHeight - total / max * chartHeight - 7} textAnchor="middle">{compactInr(total)}</text>
          <text className="bar-label" x={x + barWidth / 2} y={top + chartHeight + 20} textAnchor="middle">{name}</text>
        </g>;
      })}
    </svg></div><ChartLegend names={subNames} hidden={hidden} onToggle={onToggle}/>
  </>;
}

function CategoryPaymentBars({ expenses, legendNames, hidden, onToggle, onSelect }: {
  expenses: Expense[]; legendNames: string[]; hidden: Set<string>; onToggle: (name: string) => void;
  onSelect: (title: string, expenses: Expense[]) => void;
}) {
  const categories = new Map<string, Map<string, number>>();
  for (const expense of expenses) {
    const payments = categories.get(expense.category) ?? new Map<string, number>();
    payments.set(expense.payment_type, (payments.get(expense.payment_type) ?? 0) + paise(expense.amount));
    categories.set(expense.category, payments);
  }
  const bars = [...categories].map(([name, payments]) => ({
    name, items: [...payments], total: [...payments.values()].reduce((sum, amount) => sum + amount, 0),
  })).sort((a, b) => b.total - a.total);
  const max = Math.max(...bars.map(({ total }) => total), 1);
  const width = Math.max(720, bars.length * 115 + 110), left = 72, top = 20, chartHeight = 250, bottom = 58;
  if (!bars.length) return <><EmptyChart/><ChartLegend names={legendNames} hidden={hidden} onToggle={onToggle}/></>;
  return <>
    <div className="chart-scroll"><svg className="bar-chart" width={width} height={top + chartHeight + bottom}
      viewBox={`0 0 ${width} ${top + chartHeight + bottom}`} aria-label="Category spending stacked by payment type">
      <Axis max={max} left={left} top={top} chartHeight={chartHeight} width={width}/>
      {bars.map(({ name, items, total }, index) => {
        const band = (width - left - 15) / bars.length;
        const barWidth = Math.min(58, band * .58), x = left + band * index + (band - barWidth) / 2;
        let accumulated = 0;
        return <g key={name}>
          {items.sort((a, b) => b[1] - a[1]).map(([payment, amount]) => {
            const height = amount / max * chartHeight;
            const y = top + chartHeight - accumulated - height;
            accumulated += height;
            const selected = expenses.filter((expense) => expense.category === name && expense.payment_type === payment);
            const select = () => onSelect(`${name} · ${payment}`, selected);
            return <rect key={payment} x={x} y={y} width={barWidth} height={height} rx="3"
              fill={colors[legendNames.indexOf(payment) % colors.length]} className="chart-target"
              role="button" tabIndex={0} aria-label={`${name}, ${payment}: ${money(amount)}`}
              onClick={select} onKeyDown={(event) => keyDown(event, select)}/>;
          })}
          <text className="bar-value" x={x + barWidth / 2} y={top + chartHeight - total / max * chartHeight - 7} textAnchor="middle">{compactInr(total)}</text>
          <text className="bar-label" x={x + barWidth / 2} y={top + chartHeight + 20} textAnchor="middle">{name}</text>
        </g>;
      })}
    </svg></div><ChartLegend names={legendNames} hidden={hidden} onToggle={onToggle}/>
  </>;
}

function PaymentBars({ expenses, legendNames, hidden, onToggle, onSelect }: {
  expenses: Expense[]; legendNames: string[]; hidden: Set<string>; onToggle: (name: string) => void;
  onSelect: (title: string, expenses: Expense[]) => void;
}) {
  const payments = new Map<string, Map<string, number>>();
  for (const expense of expenses) {
    const categories = payments.get(expense.payment_type) ?? new Map<string, number>();
    categories.set(expense.category, (categories.get(expense.category) ?? 0) + paise(expense.amount));
    payments.set(expense.payment_type, categories);
  }
  const bars = [...payments].map(([name, categories]) => ({
    name, items: [...categories], total: [...categories.values()].reduce((sum, amount) => sum + amount, 0),
  })).sort((a, b) => b.total - a.total);
  const max = Math.max(...bars.map(({ total }) => total), 1);
  const width = Math.max(620, bars.length * 130 + 110), left = 72, top = 20, chartHeight = 250, bottom = 50;
  if (!bars.length) return <><EmptyChart/><ChartLegend names={legendNames} hidden={hidden} onToggle={onToggle}/></>;
  return <><div className="chart-scroll"><svg className="bar-chart" width={width} height={top + chartHeight + bottom} viewBox={`0 0 ${width} ${top + chartHeight + bottom}`} aria-label="Spending by payment type">
    <Axis max={max} left={left} top={top} chartHeight={chartHeight} width={width}/>
    {bars.map(({ name, items, total }, index) => {
      const band = (width - left - 15) / bars.length, barWidth = Math.min(72, band * .58);
      const x = left + band * index + (band - barWidth) / 2;
      let accumulated = 0;
      return <g key={name}>
        {items.sort((a, b) => b[1] - a[1]).map(([category, amount]) => {
          const height = amount / max * chartHeight;
          const y = top + chartHeight - accumulated - height;
          accumulated += height;
          const selected = expenses.filter((expense) => expense.payment_type === name && expense.category === category);
          const select = () => onSelect(`${name} · ${category}`, selected);
          return <rect key={category} x={x} y={y} width={barWidth} height={height} rx="3"
            fill={colors[legendNames.indexOf(category) % colors.length]} className="chart-target"
            role="button" tabIndex={0} aria-label={`${name}, ${category}: ${money(amount)}`}
            onClick={select} onKeyDown={(event) => keyDown(event, select)}/>;
        })}
        <text className="bar-value" x={x + barWidth / 2} y={top + chartHeight - total / max * chartHeight - 7} textAnchor="middle">{compactInr(total)}</text>
        <text className="bar-label" x={x + barWidth / 2} y={top + chartHeight + 20} textAnchor="middle">{name}</text>
      </g>;
    })}
  </svg></div><ChartLegend names={legendNames} hidden={hidden} onToggle={onToggle}/></>;
}

function MonthBars({ expenses, monthsCount, legendNames, hidden, onToggle, onSelect }: {
  expenses: Expense[]; monthsCount: number; legendNames: string[]; hidden: Set<string>;
  onToggle: (name: string) => void; onSelect: (title: string, expenses: Expense[]) => void;
}) {
  const categories = [...new Set(expenses.map(({ category }) => category))];
  const months = new Map<string, Expense[]>();
  for (const expense of expenses) {
    const key = localDate(new Date(expense.date)).slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), expense]);
  }
  const keys = Array.from({ length: monthsCount }, (_, index) => {
    const date = new Date(new Date().getFullYear(), new Date().getMonth() - monthsCount + index + 1, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  });
  const groups = keys.map((key) => {
    const items = months.get(key) ?? [];
    const values = new Map(categories.map((category) => [category, 0]));
    for (const expense of items) values.set(expense.category, (values.get(expense.category) ?? 0) + paise(expense.amount));
    return { key, items, values, total: [...values.values()].reduce((a, b) => a + b, 0) };
  });
  const max = Math.max(...groups.map(({ total }) => total), 1);
  const width = Math.max(720, groups.length * 72 + 110), left = 72, top = 20, chartHeight = 250, bottom = 58;
  if (!groups.length) return <EmptyChart/>;
  return <>
    <div className="chart-scroll"><svg className="bar-chart" width={width} height={top + chartHeight + bottom} viewBox={`0 0 ${width} ${top + chartHeight + bottom}`} aria-label="Monthly spending stacked by category">
      <Axis max={max} left={left} top={top} chartHeight={chartHeight} width={width}/>
      {groups.map(({ key, items, values, total }, index) => {
        const band = (width - left - 15) / groups.length, barWidth = Math.min(42, band * .6);
        const x = left + band * index + (band - barWidth) / 2;
        let accumulated = 0;
        return <g key={key}>
          {[...values].map(([category, amount], categoryIndex) => {
            const height = amount / max * chartHeight, y = top + chartHeight - accumulated - height;
            accumulated += height;
            if (!amount) return null;
            const select = () => onSelect(`${shortMonth.format(new Date(`${key}-01T12:00:00`))} · ${category}`, items.filter((expense) => expense.category === category));
            return <rect key={category} x={x} y={y} width={barWidth} height={height} fill={colors[categoryIndex % colors.length]} className="chart-target"
              role="button" tabIndex={0} aria-label={`${key}, ${category}: ${money(amount)}`} onClick={select} onKeyDown={(event) => keyDown(event, select)}/>;
          })}
          <text className="bar-value" x={x + barWidth / 2} y={top + chartHeight - total / max * chartHeight - 7} textAnchor="middle">{compactInr(total)}</text>
          <text className="bar-label" x={x + barWidth / 2} y={top + chartHeight + 20} textAnchor="middle">{shortMonth.format(new Date(`${key}-01T12:00:00`))}</text>
        </g>;
      })}
    </svg></div><ChartLegend names={legendNames} hidden={hidden} onToggle={onToggle}/>
  </>;
}

function MonthTrends({ expenses, monthsCount, legendNames, hidden, onToggle, onSelect }: {
  expenses: Expense[]; monthsCount: number; legendNames: string[]; hidden: Set<string>;
  onToggle: (name: string) => void; onSelect: (title: string, expenses: Expense[]) => void;
}) {
  const byMonth = new Map<string, Map<number, Expense[]>>();
  for (const expense of expenses) {
    const date = localDate(new Date(expense.date));
    const key = date.slice(0, 7), day = Number(date.slice(8));
    const days = byMonth.get(key) ?? new Map<number, Expense[]>();
    days.set(day, [...(days.get(day) ?? []), expense]);
    byMonth.set(key, days);
  }
  const keys = Array.from({ length: monthsCount }, (_, index) => {
    const date = new Date(new Date().getFullYear(), new Date().getMonth() - monthsCount + index + 1, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  });
  const months = keys.map((key) => [key, byMonth.get(key) ?? new Map<number, Expense[]>()] as const);
  const totals = months.map(([, days]) =>
    [...days.values()].flat().reduce((sum, expense) => sum + paise(expense.amount), 0)
  );
  const max = Math.max(...totals, 1);
  const width = 900, left = 72, top = 20, chartHeight = 265, bottom = 58, plotWidth = width - left - 18;
  if (!months.length) return <EmptyChart/>;
  return <>
    <div className="chart-scroll"><svg className="bar-chart trend-chart" width={width} height={top + chartHeight + bottom}
      viewBox={`0 0 ${width} ${top + chartHeight + bottom}`} aria-label="Daily expense trends by month">
      <Axis max={max} left={left} top={top} chartHeight={chartHeight} width={width}/>
      {[1, 5, 10, 15, 20, 25, 31].map((day) => {
        const x = left + (day - 1) / 30 * plotWidth;
        return <text key={day} className="bar-label" x={x} y={top + chartHeight + 22} textAnchor="middle">{day}</text>;
      })}
      {months.map(([key, days], monthIndex) => {
        let runningTotal = 0;
        const points = Array.from({ length: 31 }, (_, index) => {
          const entries = days.get(index + 1) ?? [];
          const dailyAmount = entries.reduce((sum, entry) => sum + paise(entry.amount), 0);
          runningTotal += dailyAmount;
          return {
            x: left + index / 30 * plotWidth,
            y: top + chartHeight - runningTotal / max * chartHeight,
            amount: runningTotal,
            dailyAmount,
            entries,
            day: index + 1,
          };
        });
        const label = shortMonth.format(new Date(`${key}-01T12:00:00`));
        return <g key={key}>
          <polyline points={points.map(({ x, y }) => `${x},${y}`).join(" ")}
            fill="none" stroke={colors[monthIndex % colors.length]} strokeWidth="3" strokeLinejoin="round"/>
          {points.filter(({ dailyAmount }) => dailyAmount > 0).map(({ x, y, amount, entries, day }) => {
            const select = () => onSelect(`${label} · ${day}`, entries);
            return <circle key={day} cx={x} cy={y} r="4.5" fill={colors[monthIndex % colors.length]} className="chart-target"
              role="button" tabIndex={0} aria-label={`${label}, day ${day}: ${money(amount)}`} onClick={select} onKeyDown={(event) => keyDown(event, select)}/>;
          })}
        </g>;
      })}
    </svg></div><ChartLegend names={legendNames} hidden={hidden} onToggle={onToggle}/>
  </>;
}

export function Charts({ type, expenses, config, monthsCount, onSelect }: {
  type: ChartType; expenses: Expense[]; config: Config; monthsCount: number;
  onSelect: (title: string, expenses: Expense[]) => void;
}) {
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  useEffect(() => setHidden(new Set()), [type, monthsCount]);
  const label = chartTypes.find(({ value }) => value === type)?.label ?? "Chart";
  const monthNames = Array.from({ length: monthsCount }, (_, index) => {
    const date = new Date(new Date().getFullYear(), new Date().getMonth() - monthsCount + index + 1, 1);
    return shortMonth.format(date);
  });
  const legendNames = type === "category"
    ? [...new Set(expenses.map(({ sub_category }) => sub_category))]
    : type === "payment"
      ? [...new Set(expenses.map(({ category }) => category))]
      : type === "categoryPayment"
        ? [...new Set(expenses.map(({ payment_type }) => payment_type))]
      : type === "monthlyCompare"
        ? [...new Set(expenses.map(({ category }) => category))]
        : monthNames;
  const visibleExpenses = expenses.filter((expense) => {
    const name = type === "category" ? expense.sub_category
      : type === "payment" ? expense.category
        : type === "categoryPayment" ? expense.payment_type
        : type === "monthlyCompare" ? expense.category
          : shortMonth.format(new Date(expense.date));
    return !hidden.has(name);
  });
  const toggle = (name: string) => setHidden((current) => {
    const next = new Set(current);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    return next;
  });
  return <section className="panel chart-panel">
    <header className="section-head"><div><p className="eyebrow">SPENDING CHARTS</p><h2>{label}</h2></div>
      <span className="chart-total">{money(visibleExpenses.reduce((sum, expense) => sum + paise(expense.amount), 0))}</span></header>
    <p className="chart-hint">Select a bar, segment, or point to view its expenses.</p>
    {type === "category" && <CategoryBars expenses={visibleExpenses} legendNames={legendNames} hidden={hidden} onToggle={toggle} onSelect={onSelect}/>}
    {type === "payment" && <PaymentBars expenses={visibleExpenses} legendNames={legendNames} hidden={hidden} onToggle={toggle} onSelect={onSelect}/>}
    {type === "categoryPayment" && <CategoryPaymentBars expenses={visibleExpenses} legendNames={legendNames} hidden={hidden} onToggle={toggle} onSelect={onSelect}/>}
    {type === "monthlyCompare" && <MonthBars expenses={visibleExpenses} monthsCount={monthsCount} legendNames={legendNames} hidden={hidden} onToggle={toggle} onSelect={onSelect}/>}
    {type === "monthlyTrend" && <MonthTrends expenses={visibleExpenses} monthsCount={monthsCount} legendNames={legendNames} hidden={hidden} onToggle={toggle} onSelect={onSelect}/>}
  </section>;
}
