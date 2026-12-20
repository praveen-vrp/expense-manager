import { useEffect, useRef, useState } from "react";
import type { Expense } from "../lib/model";
import { api, message } from "./api";
import { Icon } from "./icon";

export function DeleteDialog({ expense, onClose, onDeleted }: {
  expense: Expense; onClose: () => void; onDeleted: (expense: Expense) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api("expenses", {
        method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: expense.id }),
      });
      onDeleted(expense);
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className="delete-dialog" aria-labelledby="delete-title"
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className="delete-dialog-body">
      <header className="section-head"><h2 id="delete-title">Delete expense?</h2><button className="icon-button" aria-label="Close delete expense" disabled={busy} onClick={onClose}><Icon name="close"/></button></header>
      <p>Delete the <strong>₹{expense.amount.toFixed(2)}</strong> {expense.sub_category} expense permanently?</p>
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="dialog-actions"><button className="button secondary" disabled={busy} onClick={onClose}>Keep expense</button>
        <button className="button danger" disabled={busy} onClick={() => void remove()}>{busy ? "Deleting…" : "Delete expense"}</button></div>
    </div>
  </dialog>;
}
