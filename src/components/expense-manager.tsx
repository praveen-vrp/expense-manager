"use client";

import { useEffect, useState, type FormEvent } from "react";
import { chartMonthRange, dateRange, filters, localDate, money, paise, type Config, type ConfigChange, type Expense, type Filter } from "../lib/model";
import { api, ApiError, message, write } from "./api";
import { Icon } from "./icon";
import { Insights, SpendList } from "./insights";
import { QuickEntry } from "./quick-entry";
import { Settings } from "./settings";
import { ExpenseCalendar, calendarRange } from "./calendar";
import { SpendDialog } from "./spend-dialog";
import { DeleteDialog } from "./delete-dialog";
import { cachedValue, cacheValue, enqueueExpense, mergeQueued, queuedMutations, subscribeSync, syncQueue, type ExpenseMutation } from "./offline";
import { Charts, chartMonthFilters, chartTypes, type ChartMonths, type ChartType } from "./charts";

const tabs = ["dashboard", "expenses", "calendar", "charts", "settings"] as const;
type Tab = typeof tabs[number];
const titles = { dashboard: "Dashboard", expenses: "Spend list", calendar: "Calendar", charts: "Charts", settings: "Settings" };
const headlines = { dashboard: "Spending overview", expenses: "Your expenses", calendar: "Monthly calendar", charts: "Spending charts", settings: "Workspace settings" };
const descriptions = {
  dashboard: "See where your money goes, one expense at a time.",
  expenses: "A daily timeline of what you spent and how you paid.",
  calendar: "See daily spending and open any date for details.",
  charts: "Compare spending across categories, payment types, months, and days.",
  settings: "Make this workspace work the way you spend.",
};

function Brand() {
  return <div className="brand"><span className="brand-icon"><Icon name="wallet"/></span><span>Expense <br/>Manager</span></div>;
}

function SignIn({ onLogin }: { onLogin: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("session", write("POST", { password }));
      onLogin();
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }

  return <div className="signin">
    <main className="panel">
      <Brand/>
      <p className="eyebrow">PRIVATE WORKSPACE</p><h1>Welcome back</h1>
      <p>Sign in to log and review your spending.</p>
      <form onSubmit={submit}><label>Workspace password<input required autoComplete="current-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)}/></label>
        {error && <p className="alert" role="alert">{error}</p>}
        <button className="button primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"} <Icon name="arrow" size={17}/></button>
      </form>
    </main>
  </div>;
}

type LoadState = "loading" | "locked" | "ready" | "error";
type Results = { key: string; expenses: Expense[]; error: string };

export default function ExpenseManager() {
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [config, setConfig] = useState<Config | null>(null);
  const [tab, setTab] = useState<Tab>("dashboard");
  const [chosenAccount, setChosenAccount] = useState("");
  const [filter, setFilter] = useState<Filter>("thisMonth");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [results, setResults] = useState<Results | null>(null);
  const [revision, setRevision] = useState(0);
  const [quick, setQuick] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [initialDate, setInitialDate] = useState<string | undefined>();
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [spendPopup, setSpendPopup] = useState<{ title: string; expenses: Expense[]; day?: string } | null>(null);
  const [notice, setNotice] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);
  const [mutations, setMutations] = useState<ExpenseMutation[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [chartType, setChartType] = useState<ChartType>("category");
  const [chartMonths, setChartMonths] = useState<ChartMonths>(6);
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const account = config?.account_types.includes(chosenAccount) ? chosenAccount : config?.account_types[0] ?? "";
  const activeChart = chartTypes.find(({ value }) => value === chartType)!;
  const range = tab === "calendar" ? calendarRange(calendarMonth)
    : tab === "charts" && activeChart.monthly ? chartMonthRange(chartMonths)
      : dateRange(filter, start, end);
  const query = loadState === "ready" && tab !== "settings" && range && account
    ? new URLSearchParams({ account, ...range }).toString() : "";
  const resultKey = query ? `${revision}:${query}` : "";
  const result = results?.key === resultKey ? results : null;

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const controller = new AbortController();
    api<Config>("config", { signal: controller.signal }).then((nextConfig) => {
      if (controller.signal.aborted) return;
      setConfig(nextConfig);
      void cacheValue("config", nextConfig);
      setLoadState("ready");
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) {
        setLoadState("locked");
      } else if (!navigator.onLine || error instanceof TypeError) {
        void cachedValue<Config>("config").then((cached) => {
          if (!cached) {
            setLoadError("No offline copy is available yet. Connect once to open this workspace.");
            setLoadState("error");
          } else {
            setConfig(cached);
            setLoadState("ready");
          }
        });
      } else {
        setLoadError(message(error));
        setLoadState("error");
      }
    });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    void cachedValue<Expense[]>(`expenses:${query}`).then((cached) => {
      if (cached && !controller.signal.aborted) setResults({ key: resultKey, expenses: cached, error: "" });
    });
    api<Expense[]>(`expenses?${query}`, { signal: controller.signal }).then((expenses) => {
      if (!controller.signal.aborted) {
        setResults({ key: resultKey, expenses, error: "" });
        void cacheValue(`expenses:${query}`, expenses);
      }
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) setLoadState("locked");
      else if (!navigator.onLine || error instanceof TypeError) {
        void cachedValue<Expense[]>(`expenses:${query}`).then((cached) => {
          if (!controller.signal.aborted) setResults({ key: resultKey, expenses: cached ?? [], error: cached ? "" : "No offline copy is available for this date range." });
        });
      } else setResults({ key: resultKey, expenses: [], error: message(error) });
    });
    return () => controller.abort();
  }, [query, resultKey]);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch((error) => {
        console.warn("Offline app caching is unavailable.", error);
      });
    }
    let alive = true;
    void queuedMutations().then((items) => { if (alive) setMutations(items); });
    const stop = subscribeSync(({ syncing: active, message: syncMessage, synced }) => {
      setSyncing(active);
      if (syncMessage) setNotice(syncMessage);
      else if (synced) setNotice(`${synced} ${synced === 1 ? "change" : "changes"} synced successfully.`);
      void queuedMutations().then((items) => { if (alive) setMutations(items); });
      if (synced) setRevision((count) => count + 1);
    });
    const online = () => { void syncQueue(); };
    const retry = window.setInterval(() => {
      if (navigator.onLine) void syncQueue();
    }, 15_000);
    window.addEventListener("online", online);
    void syncQueue();
    return () => {
      alive = false;
      stop();
      window.clearInterval(retry);
      window.removeEventListener("online", online);
    };
  }, []);

  function reload() {
    setLoadState("loading");
    setAttempt((count) => count + 1);
    setRevision((count) => count + 1);
  }

  function nav(next: Tab) {
    setTab(next);
    setNotice("");
  }

  async function update(change: ConfigChange) {
    const next = await api<Config>("config", write("PATCH", change));
    if (change.key === "account_types" && change.action === "save" && change.previous === account && typeof change.value === "string") {
      setChosenAccount(change.value);
    }
    setConfig(next);
    setRevision((count) => count + 1);
  }

  async function signOut() {
    await api("session", { method: "DELETE" });
    setConfig(null);
    setChosenAccount("");
    setResults(null);
    nav("dashboard");
    setLoadState("locked");
  }

  async function saved(expense: Expense, method: "POST" | "PATCH", body: Record<string, unknown>) {
    const pending = await enqueueExpense(method, body, expense);
    setMutations(pending);
    setQuick(false);
    setEditing(null);
    setInitialDate(undefined);
    if (initialDate && tab === "calendar") {
      const nextExpenses = mergeQueued(result?.expenses ?? [], pending, account, range?.from ?? "", range?.to ?? "");
      setSpendPopup({
        title: new Intl.DateTimeFormat("en-IN", { dateStyle: "long" }).format(new Date(`${initialDate}T12:00:00`)),
        expenses: nextExpenses.filter((entry) => localDate(new Date(entry.date)) === initialDate),
        day: initialDate,
      });
    }
    const inRange = range && expense.date >= range.from && expense.date < range.to;
    setNotice(`${money(paise(expense.amount))} saved on this device.${navigator.onLine ? " Syncing in the background." : " It will sync when you’re online."}${inRange ? "" : " It’s outside the selected date range."}`);
    void syncQueue();
  }

  function editExpense(expense: Expense) {
    setEditing(expense);
    setInitialDate(undefined);
    setQuick(true);
    setNotice("");
  }

  async function deleted(expense: Expense) {
    const pending = await enqueueExpense("DELETE", { id: expense.id }, expense);
    setMutations(pending);
    setQuick(false);
    setEditing(null);
    setInitialDate(undefined);
    setDeleteTarget(null);
    setNotice(`${money(paise(expense.amount))} ${expense.sub_category} expense removed from this device.${navigator.onLine ? " Syncing in the background." : " It will sync when you’re online."}`);
    void syncQueue();
  }

  function openAdd(date?: string) {
    setEditing(null);
    setInitialDate(date);
    setSpendPopup(null);
    setQuick(true);
    setNotice("");
  }

  function shiftMonth(delta: number) {
    setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() + delta, 1));
    setSpendPopup(null);
  }

  async function manualSync() {
    const { pending } = await syncQueue(true);
    if (!navigator.onLine) return;
    try {
      const next = await api<Config>("config");
      setConfig(next);
      void cacheValue("config", next);
      setRevision((count) => count + 1);
      if (!pending) setNotice("Expenses and settings are up to date.");
    } catch (error) {
      setNotice(message(error));
    }
  }

  if (loadState === "locked") return <SignIn onLogin={reload}/>;
  if (loadState !== "ready" || !config) return <div className="signin"><main className="panel">
    <Brand/>
    {loadState === "error" ? <><h1>Couldn’t load the workspace</h1><p className="alert" role="alert">{loadError}</p><button className="button primary" onClick={reload}>Retry</button></>
      : <p role="status">Opening your workspace…</p>}
  </main></div>;

  const expenses = range ? mergeQueued(result?.expenses ?? [], mutations, account, range.from, range.to) : [];
  const total = expenses.reduce((sum, expense) => sum + paise(expense.amount), 0);
  const period = tab === "charts" && activeChart.monthly ? `Last ${chartMonths} months`
    : filter === "custom" ? "Custom range" : filters[filter];

  return <div className="app-shell">
    <aside className={`sidebar${sidebarExpanded ? " expanded" : " collapsed"}`}>
      <Brand/>
      <button className="icon-button mobile-sidebar-toggle" aria-label={sidebarExpanded ? "Collapse navigation" : "Expand navigation"}
        aria-expanded={sidebarExpanded} onClick={() => setSidebarExpanded((value) => !value)}><Icon name={sidebarExpanded ? "previous" : "menu"}/></button>
      <nav aria-label="Main navigation">{tabs.map((name) => <button key={name} title={titles[name]} onClick={() => { nav(name); setSidebarExpanded(false); }} aria-current={tab === name ? "page" : undefined}>
        <Icon name={name}/><span>{titles[name]}</span>
      </button>)}</nav>
      <p className="sidebar-note"><span/> PRIVATE WORKSPACE</p>
    </aside>
    <main className="content">
      <div className="mobile-brand"><Brand/></div>
      <header className="page-head">
        <div><p className="eyebrow">{titles[tab]}</p><h1>{headlines[tab]}</h1><p>{descriptions[tab]}</p></div>
        <div className="page-actions">
          <button className="button secondary sync-button" disabled={syncing} onClick={() => void manualSync()}>
            {syncing ? "Syncing…" : mutations.length ? `Sync ${mutations.length} pending` : "Sync"}
          </button>
          {tab !== "settings" && <button className="button primary add-expense" onClick={() => openAdd()}><Icon name="plus"/> Add expense</button>}
        </div>
      </header>
      {tab === "settings" ? <Settings config={config} onChange={update} onSignOut={signOut}/> : <>
        <section className="panel filters" aria-label="Expense filters">
          <label>Account<select value={account} onChange={(event) => { setChosenAccount(event.target.value); setNotice(""); }}>
            {config.account_types.map((name) => <option key={name}>{name}</option>)}
          </select></label>
          {tab === "charts" && <label>Chart type<select value={chartType} onChange={(event) => setChartType(event.target.value as ChartType)}>
            {chartTypes.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select></label>}
          {tab === "charts" && activeChart.monthly && <label>Compare months<select value={chartMonths} onChange={(event) => setChartMonths(Number(event.target.value) as ChartMonths)}>
            {chartMonthFilters.map((months) => <option key={months} value={months}>Last {months} months</option>)}
          </select></label>}
          {tab !== "calendar" && !(tab === "charts" && activeChart.monthly) && <label>Date range<select value={filter} onChange={(event) => {
            const value = event.target.value;
            if (Object.hasOwn(filters, value)) setFilter(value as Filter);
            if (value === "custom" && !start && !end) { const today = localDate(new Date()); setStart(today); setEnd(today); }
          }}>{Object.entries(filters).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>}
          {tab !== "calendar" && !(tab === "charts" && activeChart.monthly) && filter === "custom" && <>
            <label>From<input type="date" max={end || undefined} value={start} onChange={(event) => setStart(event.target.value)}/></label>
            <label>Through<input type="date" min={start || undefined} value={end} onChange={(event) => setEnd(event.target.value)}/></label>
          </>}
          {tab === "calendar" && <div className="month-controls" aria-label="Calendar month">
            <button className="icon-button" aria-label="Previous month" onClick={() => shiftMonth(-1)}><Icon name="previous"/></button>
            <strong>{new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(calendarMonth)}</strong>
            <button className="icon-button" aria-label="Next month" onClick={() => shiftMonth(1)}><Icon name="next"/></button>
            <button className="button secondary" onClick={() => setCalendarMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>Today</button>
          </div>}
        </section>
        {!range ? <p className="alert" role="alert">Choose valid dates. The end date must be on or after the start date.</p>
          : !result ? <section className="panel empty" role="status">Loading expenses…</section>
          : result.error ? <section className="panel empty"><p role="alert">{result.error}</p><button className="button secondary" onClick={() => setRevision((count) => count + 1)}>Try again</button></section>
          : <>
            {tab !== "calendar" && <section className="summary-card">
              <div><p className="eyebrow">TOTAL SPENT</p><strong>{money(total)}</strong><p>{account} <span aria-hidden="true">·</span> {period}</p></div>
              <div className="summary-count"><Icon name="wallet" size={21}/><span>{expenses.length} {expenses.length === 1 ? "expense" : "expenses"}</span></div>
            </section>}
            {tab === "dashboard" ? <Insights key={query} expenses={expenses} config={config}
              onSelect={(title, selected) => setSpendPopup({ title, expenses: selected })}/> :
              tab === "calendar" ? <ExpenseCalendar month={calendarMonth} expenses={expenses}
                onDay={(day, daily) => setSpendPopup({ title: new Intl.DateTimeFormat("en-IN", { dateStyle: "long" }).format(new Date(`${day}T12:00:00`)), expenses: daily, day })}/> :
              tab === "charts" ? <Charts type={chartType} expenses={expenses} config={config} monthsCount={chartMonths}
                onSelect={(title, selected) => setSpendPopup({ title, expenses: selected })}/> :
              <section className="panel activity">
              <header className="section-head"><div><p className="eyebrow">ACTIVITY</p><h2>Spend list</h2></div><Icon name="calendar"/></header>
              <SpendList expenses={expenses} config={config} onEdit={editExpense} onDelete={setDeleteTarget}/>
            </section>}
          </>}
      </>}
      {spendPopup && <SpendDialog title={spendPopup.title} expenses={spendPopup.expenses} config={config}
        onClose={() => setSpendPopup(null)} onEdit={editExpense} onAdd={spendPopup.day ? () => openAdd(spendPopup.day) : undefined}/>}
      {quick && <QuickEntry config={config} account={account} expense={editing ?? undefined} initialDate={initialDate}
        onClose={() => { setQuick(false); setEditing(null); setInitialDate(undefined); }} onSaved={saved} onDeleted={deleted}/>}
      {deleteTarget && <DeleteDialog expense={deleteTarget} onClose={() => setDeleteTarget(null)} onDeleted={deleted}/>}
      {notice && <div className="sync-toast" role="status" aria-live="polite"><span className="sync-toast-dot"/>{notice}</div>}
    </main>
  </div>;
}
