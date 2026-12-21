"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Config, Expense } from "../lib/model";
import { api, ApiError, message, write } from "./api";
import { Icon } from "./icon";
import { QuickEntry } from "./quick-entry";
import {
  cachedValue, cacheValue, enqueueExpense, queuedMutations, subscribeSync, syncQueue, type ExpenseMutation,
} from "./offline";

function Brand() {
  return <a className="brand quick-add-brand" href="/"><span className="brand-icon"><Icon name="wallet"/></span><span>Expense <br/>Manager</span></a>;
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
      <Brand/><p className="eyebrow">QUICK ADD</p><h1>Sign in to add an expense</h1>
      <p>After signing in once, this shortcut opens the expense form directly.</p>
      <form onSubmit={submit}>
        <label>Workspace password<input required autoComplete="current-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)}/></label>
        {error && <p className="alert" role="alert">{error}</p>}
        <button className="button primary" disabled={busy}>{busy ? "Signing in…" : "Sign in and add"}</button>
      </form>
    </main>
  </div>;
}

export default function QuickAddShortcut() {
  const [config, setConfig] = useState<Config | null>(null);
  const [account, setAccount] = useState("");
  const [loading, setLoading] = useState(true);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState<ExpenseMutation[]>([]);
  const [syncing, setSyncing] = useState(false);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const next = await api<Config>("config");
      setConfig(next);
      void cacheValue("config", next);
      const requested = new URLSearchParams(location.search).get("account") ?? localStorage.getItem("quick-add-account");
      setAccount(requested && next.account_types.includes(requested) ? requested : next.account_types[0]);
      setLocked(false);
      setOpen(true);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        setLocked(true);
      } else if (!navigator.onLine || caught instanceof TypeError) {
        const cached = await cachedValue<Config>("config");
        if (cached) {
          setConfig(cached);
          const requested = new URLSearchParams(location.search).get("account") ?? localStorage.getItem("quick-add-account");
          setAccount(requested && cached.account_types.includes(requested) ? requested : cached.account_types[0]);
          setOpen(true);
        } else setError("Connect once before using the Quick Add shortcut offline.");
      } else setError(message(caught));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    void queuedMutations().then(setPending);
    const stop = subscribeSync(({ pending: count, syncing: active, synced, message: syncMessage }) => {
      setSyncing(active);
      if (synced) setNotice(`${synced} ${synced === 1 ? "expense" : "expenses"} synced.`);
      else if (syncMessage) setNotice(syncMessage);
      void queuedMutations().then(setPending);
      void count;
    });
    const online = () => { void syncQueue(); };
    window.addEventListener("online", online);
    void syncQueue();
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => { stop(); window.removeEventListener("online", online); };
  }, []);

  function chooseAccount(value: string) {
    setAccount(value);
    localStorage.setItem("quick-add-account", value);
    setKey((count) => count + 1);
    setOpen(true);
  }

  async function saved(expense: Expense, method: "POST" | "PATCH", body: Record<string, unknown>) {
    const next = await enqueueExpense(method, body, expense);
    setPending(next);
    setNotice(`₹${expense.amount.toFixed(2)} saved to ${expense.account_type}.${navigator.onLine ? " Syncing in the background." : " It will sync when you’re online."}`);
    setKey((count) => count + 1);
    void syncQueue();
  }

  if (locked) return <SignIn onLogin={() => void load()}/>;
  if (loading || !config) return <div className="signin"><main className="panel"><Brand/>
    {error ? <><h1>Couldn’t open Quick Add</h1><p className="alert" role="alert">{error}</p><button className="button primary" onClick={() => void load()}>Retry</button></>
      : <p role="status">Opening Quick Add…</p>}
  </main></div>;

  return <div className="quick-add-page">
    <header><Brand/><a className="button secondary" href="/">Open full app</a></header>
    <main className="panel quick-add-summary">
      <div className="section-head"><div><p className="eyebrow">QUICK ADD</p><h1>Add an expense</h1></div>
        <button className="button secondary" disabled={syncing} onClick={() => void syncQueue(true)}>
          {syncing ? "Syncing…" : pending.length ? `Sync ${pending.length}` : "Sync"}
        </button>
      </div>
      <label>Account<select value={account} onChange={(event) => chooseAccount(event.target.value)}>
        {config.account_types.map((name) => <option key={name}>{name}</option>)}
      </select></label>
      {notice && !open && <p className="notice" role="status">{notice}</p>}
      <button className="button primary quick-add-open" onClick={() => { setKey((count) => count + 1); setOpen(true); setNotice(""); }}>
        <Icon name="plus"/> Add another expense
      </button>
      <p className="quick-add-tip">Bookmark this URL or pin it as an app shortcut for direct access.</p>
    </main>
    {open && <QuickEntry key={`${key}:${account}`} config={config} account={account} onClose={() => setOpen(false)}
      onSaved={saved} onDeleted={async () => {}}/>}
    {open && notice && <div className="sync-toast" role="status" aria-live="polite"><span className="sync-toast-dot"/>{notice}</div>}
  </div>;
}
