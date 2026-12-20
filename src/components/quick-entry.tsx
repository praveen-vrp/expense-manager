import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Config, Expense } from "../lib/model";
import { api, message, write } from "./api";
import { Icon } from "./icon";

function localDateTime(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export function QuickEntry({ config, account, expense, initialDate, onClose, onSaved, onDeleted }: {
  config: Config; account: string; expense?: Expense; initialDate?: string; onClose: () => void;
  onSaved: (expense: Expense) => void; onDeleted: (expense: Expense) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [amount, setAmount] = useState(expense?.amount.toFixed(2) ?? "");
  const [category, setCategory] = useState(expense?.category ?? config.categories[0]?.name ?? "");
  const selected = config.categories.find(({ name }) => name === category);
  const [subcategory, setSubcategory] = useState(expense?.sub_category ?? selected?.subcategories[0] ?? "");
  const [payment, setPayment] = useState(expense?.payment_type ?? config.payment_types.find((name) => name.toLowerCase() === "cash") ?? config.payment_types[0] ?? "");
  const [date, setDate] = useState(localDateTime(expense ? new Date(expense.date) : initialDate ? new Date(`${initialDate}T${new Date().toTimeString().slice(0, 5)}`) : new Date()));
  const [note, setNote] = useState(expense?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [paymentNames, setPaymentNames] = useState(config.payment_types);
  const [showAllPayments, setShowAllPayments] = useState(Boolean(expense));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const categoryUnavailable = !selected && category !== expense?.category;
  const paymentUnavailable = !config.payment_types.includes(payment) && payment !== expense?.payment_type;
  const unavailable = categoryUnavailable || paymentUnavailable || !subcategory;

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    if (expense) return;
    const controller = new AbortController();
    api<{ payment_type: string; uses: number }[]>(`expenses?${new URLSearchParams({ account, payment_usage: "true" })}`, { signal: controller.signal })
      .then((usage) => {
        const recent = usage.map(({ payment_type }) => payment_type).filter((name) => config.payment_types.includes(name));
        const cash = config.payment_types.find((name) => name.toLowerCase() === "cash");
        const popular = Array.from(new Set(recent.slice(0, 4)));
        if (cash && !popular.includes(cash)) popular.splice(3, popular.length, cash);
        if (!controller.signal.aborted) setPaymentNames(popular);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setError(message(error));
      });
    return () => controller.abort();
  }, [account, config.payment_types, expense]);

  function changeAmount(next: string) {
    const normalized = next.replace(",", ".");
    if (/^\d{0,10}(\.\d{0,2})?$/.test(normalized)) setAmount(normalized.startsWith(".") ? `0${normalized}` : normalized);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || unavailable) return;
    setError("");
    setBusy(true);
    try {
      const saved = await api<Expense>("expenses", write(expense ? "PATCH" : "POST", {
        ...(expense ? { id: expense.id } : {}),
        amount: amount.endsWith(".") ? amount.slice(0, -1) : amount,
        category, sub_category: subcategory, payment_type: payment, account_type: account,
        note, date: new Date(date).toISOString(),
      }));
      onSaved(saved);
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }

  async function deleteCurrent() {
    if (!expense || busy) return;
    setBusy(true);
    setError("");
    try {
      await api(`expenses`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: expense.id }) });
      onDeleted(expense);
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }

  return <dialog ref={dialog} aria-labelledby="quick-title" onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <form onSubmit={submit} className="quick-form">
      <div className="section-head"><div><p className="eyebrow">{account}</p><h2 id="quick-title">{expense ? "Edit expense" : "Quick add expense"}</h2></div>
        <button type="button" className="icon-button" aria-label={expense ? "Close edit expense" : "Close quick add"} onClick={onClose} disabled={busy}><Icon name="close"/></button>
      </div>
      <label className="amount-field"><span>AMOUNT IN INR</span><div><span aria-hidden="true">₹</span><input autoFocus aria-label="Amount in INR" inputMode="decimal" placeholder="0.00" value={amount} onChange={(event) => changeAmount(event.target.value)}/></div></label>
      <div className="keypad" aria-label="Amount keypad">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"].map((key) => <button type="button" key={key}
          aria-label={key === "⌫" ? "Backspace" : key === "." ? "Decimal point" : key}
          onClick={() => changeAmount(key === "⌫" ? amount.slice(0, -1) : amount + key)}>{key}</button>)}
      </div>
      <div className="form-grid optional-fields">
        <label>Note<input maxLength={500} placeholder="Optional" value={note} onChange={(event) => setNote(event.target.value)}/></label>
        <label>Spend date and time<input required type="datetime-local" value={date} onChange={(event) => setDate(event.target.value)}/></label>
      </div>
      <div className="form-grid">
        <label>Category<select value={category} onChange={(event) => {
          const name = event.target.value;
          setCategory(name);
          setSubcategory(config.categories.find((item) => item.name === name)?.subcategories[0] ?? "");
        }}>{!selected && category !== expense?.category && <option value="">No categories</option>}
          {!selected && expense && <option value={expense.category}>{expense.category} (saved)</option>}
          {config.categories.map(({ name, emoji }) => <option key={name} value={name}>{emoji} {name}</option>)}
        </select></label>
        <label>Subcategory<select value={subcategory} onChange={(event) => setSubcategory(event.target.value)}>
          {!selected && <option value={subcategory}>{subcategory || "No subcategories"}{subcategory ? " (saved)" : ""}</option>}
          {selected?.subcategories.map((name) => <option key={name}>{name}</option>)}
          {selected && !selected.subcategories.includes(subcategory) && subcategory && <option value={subcategory}>{subcategory} (saved)</option>}
        </select></label>
      </div>
      <fieldset className="payments"><legend>Payment type</legend>{(showAllPayments ? config.payment_types : paymentNames).map((name) => <label key={name}>
        <input type="radio" name="payment" value={name} checked={payment === name} onChange={() => setPayment(name)}/><span>{name}</span>
      </label>)}
      {!config.payment_types.includes(payment) && payment && <label>
        <input type="radio" name="payment" value={payment} checked readOnly/><span>{payment} (saved)</span>
      </label>}
      {!expense && !showAllPayments && paymentNames.length < config.payment_types.length &&
        <button type="button" className="button secondary payment-more" onClick={() => setShowAllPayments(true)}>See all</button>}
      </fieldset>
      {unavailable && <p className="alert">Add a category and a payment type in Settings before logging expenses.</p>}
      {error && <p className="alert" role="alert">{error}</p>}
      {expense && confirmDelete && <div className="confirm delete-expense-confirm"><p>Delete this expense permanently?</p><div className="editor-actions">
        <button type="button" className="button secondary" disabled={busy} onClick={() => setConfirmDelete(false)}>Keep expense</button>
        <button type="button" className="button danger" disabled={busy} onClick={() => void deleteCurrent()}>{busy ? "Deleting…" : "Delete expense"}</button>
      </div></div>}
      <div className="expense-submit-actions">
      {expense && !confirmDelete && <button type="button" className="button danger" disabled={busy} onClick={() => setConfirmDelete(true)}>Delete expense</button>}
      <button className="button primary" disabled={busy || unavailable || Number(amount) <= 0 || !date}>
        {busy ? "Saving…" : `${expense ? "Update" : "Save"} expense${Number(amount) > 0 ? ` · ₹${amount}` : ""}`}
      </button>
      </div>
    </form>
  </dialog>;
}
