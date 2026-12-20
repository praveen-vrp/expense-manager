import { useEffect, useRef } from "react";
import type { Config, Expense } from "../lib/model";
import { money, paise } from "../lib/model";
import { Icon } from "./icon";
import { SpendList } from "./insights";

export function SpendDialog({ title, expenses, config, onClose, onEdit, onAdd }: {
  title: string; expenses: Expense[]; config: Config; onClose: () => void;
  onEdit: (expense: Expense) => void; onAdd?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return <dialog className="spend-dialog" ref={dialog} aria-labelledby="spend-dialog-title"
    onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <div className="spend-dialog-body">
      <header className="section-head">
        <div><p className="eyebrow">EXPENSES · {money(expenses.reduce((sum, expense) => sum + paise(expense.amount), 0))}</p><h2 id="spend-dialog-title">{title}</h2></div>
        <button className="icon-button" aria-label="Close spend list" onClick={onClose}><Icon name="close"/></button>
      </header>
      <SpendList config={config} expenses={expenses} onEdit={(expense) => { onClose(); onEdit(expense); }}/>
      <div className="dialog-actions">
        {onAdd && <button className="button primary" onClick={() => { onClose(); onAdd(); }}><Icon name="plus" size={17}/> Add expense</button>}
      </div>
    </div>
  </dialog>;
}
