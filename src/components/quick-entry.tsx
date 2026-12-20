import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Config, Expense } from "../lib/model";
import { api, message, write } from "./api";
import { Icon } from "./icon";

export function QuickEntry({ config, account, onClose, onSaved }: {
  config: Config; account: string; onClose: () => void; onSaved: (expense: Expense) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState(config.categories[0]?.name ?? "");
  const selected = config.categories.find(({ name }) => name === category);
  const [subcategory, setSubcategory] = useState(selected?.subcategories[0] ?? "");
  const [payment, setPayment] = useState(config.payment_types[0] ?? "");
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const unavailable = !selected || !payment;

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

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
      const expense = await api<Expense>("expenses", write("POST", {
        amount: amount.endsWith(".") ? amount.slice(0, -1) : amount,
        category, sub_category: subcategory, payment_type: payment, account_type: account,
        note, date: date ? new Date(date).toISOString() : undefined,
      }));
      onSaved(expense);
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }

  return <dialog ref={dialog} aria-labelledby="quick-title" onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <form onSubmit={submit} className="quick-form">
      <div className="section-head"><div><p className="eyebrow">{account}</p><h2 id="quick-title">Quick add expense</h2></div>
        <button type="button" className="icon-button" aria-label="Close quick add" onClick={onClose} disabled={busy}><Icon name="close"/></button>
      </div>
      <label className="amount-field"><span>AMOUNT IN INR</span><div><span aria-hidden="true">₹</span><input autoFocus aria-label="Amount in INR" inputMode="decimal" placeholder="0.00" value={amount} onChange={(event) => changeAmount(event.target.value)}/></div></label>
      <div className="keypad" aria-label="Amount keypad">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"].map((key) => <button type="button" key={key}
          aria-label={key === "⌫" ? "Backspace" : key === "." ? "Decimal point" : key}
          onClick={() => changeAmount(key === "⌫" ? amount.slice(0, -1) : amount + key)}>{key}</button>)}
      </div>
      <div className="form-grid">
        <label>Category<select value={category} onChange={(event) => {
          const name = event.target.value;
          setCategory(name);
          setSubcategory(config.categories.find((item) => item.name === name)?.subcategories[0] ?? "");
        }}>{!selected && <option value="">No categories</option>}{config.categories.map(({ name, emoji }) => <option key={name} value={name}>{emoji} {name}</option>)}</select></label>
        <label>Subcategory<select value={subcategory} onChange={(event) => setSubcategory(event.target.value)}>
          {!selected && <option value="">No subcategories</option>}{selected?.subcategories.map((name) => <option key={name}>{name}</option>)}
        </select></label>
      </div>
      <fieldset className="payments"><legend>Payment type</legend>{config.payment_types.map((name) => <label key={name}>
        <input type="radio" name="payment" value={name} checked={payment === name} onChange={() => setPayment(name)}/><span>{name}</span>
      </label>)}</fieldset>
      <details><summary>Add a note or change the date</summary><div className="form-grid optional-fields">
        <label>Note<input maxLength={500} placeholder="Optional" value={note} onChange={(event) => setNote(event.target.value)}/></label>
        <label>Spend date and time<input type="datetime-local" value={date} onChange={(event) => setDate(event.target.value)}/></label>
      </div></details>
      {unavailable && <p className="alert">Add a category and a payment type in Settings before logging expenses.</p>}
      {error && <p className="alert" role="alert">{error}</p>}
      <button className="button primary" disabled={busy || unavailable || Number(amount) <= 0}>{busy ? "Saving…" : `Save expense${Number(amount) > 0 ? ` · ₹${amount}` : ""}`}</button>
    </form>
  </dialog>;
}
