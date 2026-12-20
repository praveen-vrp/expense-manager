import { useState } from "react";
import { localDate, money, paise, summarize, type Config, type Expense } from "../lib/model";
import { Icon } from "./icon";

const colors = ["#416b51", "#94af73", "#e0aa58", "#7b9caa", "#a281a7", "#da896e", "#718466", "#5d6b91"];
const dayLabel = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const timeLabel = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });

function emoji(config: Config, category: string) {
  return config.categories.find(({ name }) => name === category)?.emoji || "🧾";
}

export function SpendList({ expenses, config, onEdit }: { expenses: Expense[]; config: Config; onEdit?: (expense: Expense) => void }) {
  const days = new Map<string, Expense[]>();
  for (const expense of expenses) {
    const day = localDate(new Date(expense.date));
    const entries = days.get(day) ?? [];
    entries.push(expense);
    days.set(day, entries);
  }
  if (!expenses.length) return <div className="empty"><Icon name="expenses" size={28}/><strong>No expenses in this period</strong><span>Choose another date range or add your first expense.</span></div>;
  return <div className="days">{Array.from(days, ([day, entries]) =>
    <section className="day" key={day}>
      <header><h3>{dayLabel.format(new Date(`${day}T12:00:00`))}</h3><strong>{money(entries.reduce((sum, entry) => sum + paise(entry.amount), 0))}</strong></header>
      <ul>{entries.map((entry) => <li key={entry.id}>
        <span className="emoji" aria-hidden="true">{emoji(config, entry.category)}</span>
        <div className="expense-copy"><strong>{entry.sub_category}</strong><small>{entry.category} · {entry.payment_type}</small>{entry.note && <p>{entry.note}</p>}</div>
        <div className="expense-amount"><strong>{money(paise(entry.amount))}</strong><small>{timeLabel.format(new Date(entry.date))}</small>
          {onEdit && <button className="button secondary expense-edit" onClick={() => onEdit(entry)} aria-label={`Edit ${entry.sub_category} expense`}>Edit</button>}
        </div>
      </li>)}</ul>
    </section>
  )}</div>;
}

export function Insights({ expenses, config, onEdit }: { expenses: Expense[]; config: Config; onEdit?: (expense: Expense) => void }) {
  const [field, setField] = useState<"category" | "payment_type">("category");
  const [selected, setSelected] = useState<string | null>(null);
  const groups = summarize(expenses, field);
  const total = groups.reduce((sum, group) => sum + group.total, 0);
  const current = groups.find(({ name }) => name === selected);
  let offset = 0;

  function toggle(name: string) {
    setSelected((old) => old === name ? null : name);
  }

  return <>
    <section className="panel breakdown">
      <header className="section-head">
        <div><p className="eyebrow">ANALYTICS</p><h2>Spending breakdown</h2></div>
        <div className="segmented" aria-label="Breakdown by">
          <button aria-pressed={field === "category"} onClick={() => { setField("category"); setSelected(null); }}>Category</button>
          <button aria-pressed={field === "payment_type"} onClick={() => { setField("payment_type"); setSelected(null); }}>Payment</button>
        </div>
      </header>
      {!groups.length ? <div className="empty"><Icon name="chart" size={30}/><strong>No spending to chart</strong><span>Expenses for this account and period will appear here.</span></div> :
        <div className="chart-layout">
          <div className="donut">
            <svg viewBox="0 0 120 120" aria-label="Spending chart">
              <circle cx="60" cy="60" r="47" fill="none" stroke="#eaf0e6" strokeWidth="15"/>
              {groups.map(({ name, total: amount }, i) => {
                const portion = amount / total * 100;
                const start = offset;
                offset += portion;
                return <circle key={name} cx="60" cy="60" r="47" pathLength="100" fill="none"
                  stroke={colors[i % colors.length]} strokeWidth={selected === name ? 19 : 15} opacity={selected && selected !== name ? 0.45 : 1}
                  strokeDasharray={`${portion} ${100 - portion}`} strokeDashoffset={-start} transform="rotate(-90 60 60)"
                  role="button" tabIndex={0} aria-pressed={selected === name} aria-label={`${name}: ${money(amount)}`}
                  onClick={() => toggle(name)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggle(name); } }}/>;
              })}
            </svg>
            <div className="donut-label"><small>{current ? current.name : "TOTAL SPENT"}</small><strong>{money(current?.total ?? total)}</strong></div>
          </div>
          <div className="legend">
            <p>Select a segment to see its expenses.</p>
            {groups.map(({ name, total: amount }, i) => <button key={name} className="legend-row" aria-pressed={selected === name} onClick={() => toggle(name)}>
              <span className="swatch" style={{ background: colors[i % colors.length] }}/><span>{field === "category" && <span aria-hidden="true">{emoji(config, name)} </span>}{name}</span>
              <strong>{money(amount)}</strong><small>{Math.round(amount / total * 100)}%</small>
            </button>)}
          </div>
        </div>}
    </section>
    {current && <section className="panel drilldown">
      <header className="section-head"><div><p className="eyebrow">SELECTED SPENDING</p><h2>{current.name}</h2></div><button className="button secondary" onClick={() => setSelected(null)}>Clear selection</button></header>
      <SpendList config={config} expenses={expenses.filter((entry) => entry[field] === current.name)} onEdit={onEdit}/>
    </section>}
  </>;
}
