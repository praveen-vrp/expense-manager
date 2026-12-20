import { useEffect, useState, type FormEvent } from "react";
import type { Category, Config, ConfigChange, ConfigKey } from "../lib/model";
import { message } from "./api";
import { Icon } from "./icon";
import type { KeyboardEvent, PointerEvent } from "react";
import { money, paise } from "../lib/model";
import type { ExpenseMutation } from "./offline";

const sections = {
  categories: ["Categories", "Manage categories", "Organize spending into categories and subcategories.", "category"],
  payment_types: ["Payment types", "Manage payment types", "Choose how you pay for your expenses.", "payment type"],
  account_types: ["Accounts", "Manage account types", "Keep everyday spending, trips, and events separate.", "account"],
} as const;
const keys = ["categories", "payment_types", "account_types"] as const;
type Draft = { previous: string | null; name: string; emoji: string; subcategories: string[] };

export function Settings({ config, onChange, onSignOut, mutations, syncing, onRemoveMutation }: {
  config: Config; onChange: (change: ConfigChange) => Promise<void>; onSignOut: () => Promise<void>;
  mutations: ExpenseMutation[]; syncing: boolean; onRemoveMutation: (key: string) => Promise<void>;
}) {
  const [section, setSection] = useState<ConfigKey>("categories");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [remove, setRemove] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dragged, setDragged] = useState<{ kind: "item" | "subcategory"; index: number } | null>(null);
  const [removeMutation, setRemoveMutation] = useState<string | null>(null);
  const [orders, setOrders] = useState<Record<ConfigKey, (string | Category)[]>>(() => ({
    categories: config.categories, payment_types: config.payment_types, account_types: config.account_types,
  }));
  const [orderDirty, setOrderDirty] = useState<Record<ConfigKey, boolean>>({
    categories: false, payment_types: false, account_types: false,
  });
  const [, heading, description, noun] = sections[section];
  const items = orders[section];

  useEffect(() => {
    setOrders((current) => ({
      categories: orderDirty.categories ? current.categories : config.categories,
      payment_types: orderDirty.payment_types ? current.payment_types : config.payment_types,
      account_types: orderDirty.account_types ? current.account_types : config.account_types,
    }));
  }, [config, orderDirty]);

  function edit(item?: string | Category) {
    const name = typeof item === "string" ? item : item?.name ?? "";
    setError("");
    setNotice("");
    setRemove(null);
    setDraft({ previous: item === undefined ? null : name, name,
      emoji: typeof item === "object" ? item.emoji : "",
      subcategories: typeof item === "object" ? [...item.subcategories] : [""],
    });
  }

  async function run(operation: () => Promise<void>, confirmation: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await operation();
      setDraft(null);
      setRemove(null);
      setNotice(confirmation);
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!draft || busy) return;
    const { name, emoji, subcategories, previous } = draft;
    const value = section === "categories" ? { name, emoji, subcategories } : name;
    void run(() => onChange({ key: section, action: "save", previous, value }), `${previous === null ? "Added" : "Updated"} ${name.trim()}.`);
  }

  function deleteItem(name: string) {
    if (section === "account_types") return;
    const key = section;
    void run(() => onChange({ key, action: "delete", previous: name }), `Deleted ${name}. Past expenses were kept.`);
  }

  function move(name: string, position: number) {
    const from = items.findIndex((item) => (typeof item === "string" ? item : item.name) === name);
    if (from < 0 || from === position) return;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(position, 0, moved);
    setOrders({ ...orders, [section]: next });
    setOrderDirty({ ...orderDirty, [section]: true });
  }

  function saveOrder() {
    const order = items.map((item) => typeof item === "string" ? item : item.name);
    const key = section;
    void run(async () => {
      await onChange({ key, action: "reorder", order });
      setOrderDirty((dirty) => ({ ...dirty, [key]: false }));
    }, "Order saved.");
  }

  function reorderItems(from: number, to: number) {
    const name = typeof items[from] === "string" ? items[from] : items[from].name;
    if (from !== to) move(name, to);
    setDragged(null);
  }

  function reorderDraft(from: number, to: number) {
    if (!draft || from === to) return setDragged(null);
    const subcategories = [...draft.subcategories];
    const [moved] = subcategories.splice(from, 1);
    subcategories.splice(to, 0, moved);
    setDraft({ ...draft, subcategories });
    setDragged(null);
  }

  function dragEndPointer(event: PointerEvent<HTMLButtonElement>, kind: "item" | "subcategory") {
    if (!dragged || dragged.kind !== kind) return;
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>(`[data-${kind}-index]`);
    const raw = target?.dataset[`${kind}Index`];
    if (raw === undefined) return setDragged(null);
    const to = Number(raw);
    if (kind === "item") reorderItems(dragged.index, to);
    else reorderDraft(dragged.index, to);
  }

  function dragKey(event: KeyboardEvent<HTMLButtonElement>, kind: "item" | "subcategory", index: number) {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const length = kind === "item" ? items.length : draft?.subcategories.length ?? 0;
    const target = Math.max(0, Math.min(length - 1, index + (event.key === "ArrowUp" ? -1 : 1)));
    if (kind === "item") reorderItems(index, target);
    else reorderDraft(index, target);
  }

  return <>
    <section className="panel settings">
      <div className="segmented settings-nav" aria-label="Settings section">{keys.map((key) => <button type="button" key={key} aria-pressed={section === key}
        disabled={busy} onClick={() => { setSection(key); setDraft(null); setRemove(null); setError(""); setNotice(""); }}>{sections[key][0]}</button>)}</div>
      <div className="section-head"><div><h2>{heading}</h2><p>{description}</p></div>
        <button className="button secondary" disabled={busy} onClick={() => edit()}><Icon name="plus" size={17}/> Add {noun}</button>
      </div>
      {draft && <form className="editor" onSubmit={save}>
        <h3>{draft.previous === null ? "New" : "Edit"} {noun}</h3>
        <div className={section === "categories" ? "form-grid category-fields" : ""}>
          {section === "categories" && <label>Emoji<input maxLength={16} placeholder="🍽️" value={draft.emoji} onChange={(event) => setDraft({ ...draft, emoji: event.target.value })}/></label>}
          <label>Name<input required maxLength={80} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })}/></label>
        </div>
        {section === "categories" && <fieldset className="subcategories"><legend>Subcategories</legend>
          {draft.subcategories.map((name, index) => <div className={`sub-row${dragged?.kind === "subcategory" && dragged.index === index ? " dragging" : ""}`}
            key={index} data-subcategory-index={index}
          >
            <button type="button" className="drag-handle" disabled={busy}
              aria-label={`Drag ${name || `subcategory ${index + 1}`} to reorder. Use arrow keys to move.`}
              onPointerDown={(event) => {
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                setDragged({ kind: "subcategory", index });
              }}
              onPointerUp={(event) => dragEndPointer(event, "subcategory")}
              onPointerCancel={() => setDragged(null)}
              onKeyDown={(event) => dragKey(event, "subcategory", index)}>⋮⋮</button>
            <input aria-label={`Subcategory ${index + 1}`} placeholder="Subcategory name" required maxLength={80} value={name}
              onChange={(event) => setDraft({ ...draft, subcategories: draft.subcategories.map((sub, i) => i === index ? event.target.value : sub) })}/>
            <button type="button" className="icon-button" aria-label={`Remove subcategory ${index + 1}`} disabled={draft.subcategories.length === 1}
              onClick={() => setDraft({ ...draft, subcategories: draft.subcategories.filter((_, i) => i !== index) })}><Icon name="close" size={17}/></button>
          </div>)}
          <button type="button" className="button secondary" onClick={() => setDraft({ ...draft, subcategories: [...draft.subcategories, ""] })}><Icon name="plus" size={16}/> Add subcategory</button>
        </fieldset>}
        <div className="editor-actions"><button type="button" className="button secondary" disabled={busy} onClick={() => { setDraft(null); setError(""); }}>Cancel</button>
          <button className="button primary" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button></div>
      </form>}
      {error && <p className="alert" role="alert">{error}</p>}
      {notice && <p className="notice" role="status">{notice}</p>}
      {orderDirty[section] && <div className="order-save-bar">
        <p>Reordering stays on this device until you save.</p>
        <button type="button" className="button primary" disabled={busy} onClick={saveOrder}>{busy ? "Saving…" : "Save order"}</button>
        <button type="button" className="button secondary" disabled={busy} onClick={() => {
          setOrders({ ...orders, [section]: config[section] });
          setOrderDirty({ ...orderDirty, [section]: false });
        }}>Discard</button>
      </div>}
      {!items.length && <div className="empty"><strong>No {sections[section][0].toLowerCase()} yet</strong><span>Use the Add button to create one.</span></div>}
      <ul className="settings-list">{items.map((item, index) => {
        const name = typeof item === "string" ? item : item.name;
        return <li key={name} data-item-index={index} className={dragged?.kind === "item" && dragged.index === index ? "dragging" : ""}
        >
          <div className="setting-row">
          <button className="drag-handle" type="button" disabled={busy}
            aria-label={`Drag ${name} to reorder. Use arrow keys to move.`}
            onPointerDown={(event) => {
              event.preventDefault();
              event.currentTarget.setPointerCapture(event.pointerId);
              setDragged({ kind: "item", index });
            }}
            onPointerUp={(event) => dragEndPointer(event, "item")}
            onPointerCancel={() => setDragged(null)}
            onKeyDown={(event) => dragKey(event, "item", index)}>⋮⋮</button>
          {typeof item === "object" && <span className="emoji" aria-hidden="true">{item.emoji || "🧾"}</span>}
          <div className="setting-copy"><strong>{name}</strong>{typeof item === "object" && <small>{item.subcategories.join(" · ")}</small>}</div>
          <div className="setting-actions"><button className="button secondary" disabled={busy} aria-label={`Edit ${name}`} onClick={() => edit(item)}>Edit</button>
            {section !== "account_types" && <button className="button danger" disabled={busy} aria-label={`Delete ${name}`} onClick={() => { setDraft(null); setRemove(name); setError(""); setNotice(""); }}>Delete</button>}
          </div>
        </div>{remove === name && <div className="confirm"><p>Delete <strong>{name}</strong>? Existing expenses and their analytics will be kept.</p>
          <div className="editor-actions"><button className="button secondary" disabled={busy} onClick={() => setRemove(null)}>Cancel</button>
            <button className="button danger" disabled={busy} onClick={() => deleteItem(name)}>{busy ? "Deleting…" : "Confirm deletion"}</button></div>
        </div>}</li>;
      })}</ul>
    </section>
    <section className="panel sync-queue">
      <div className="section-head">
        <div><h2>Pending sync changes</h2><p>Review or discard changes saved on this device but not yet uploaded.</p></div>
        <span className="queue-count">{mutations.length}</span>
      </div>
      {!mutations.length ? <div className="empty queue-empty"><strong>No pending changes</strong><span>Your local queue is clear.</span></div> :
        <ul className="queue-list">{mutations.map((mutation) => {
          const expense = mutation.optimistic;
          const action = mutation.cancelled ? "Cancelled addition" : mutation.method === "POST" ? "Add expense"
            : mutation.method === "PATCH" ? "Update expense" : "Delete expense";
          return <li key={mutation.key}>
            <div className="queue-copy">
              <div className="queue-title"><strong>{action}</strong><small>{new Date(expense.date).toLocaleString("en-IN")}</small></div>
              <p>{expense.sub_category} · {expense.category} · {expense.payment_type}</p>
              <p>{money(paise(expense.amount))}{expense.note ? ` · ${expense.note}` : ""}</p>
              {mutation.error && <p className="queue-error">{mutation.error}</p>}
              <details><summary>View queued data</summary><pre>{JSON.stringify({
                method: mutation.method,
                ...mutation.body,
              }, null, 2)}</pre></details>
            </div>
            {removeMutation === mutation.key ? <div className="queue-confirm">
              <p>Discard this local change? It will not be uploaded.</p>
              <button className="button secondary" disabled={busy || syncing} onClick={() => setRemoveMutation(null)}>Keep</button>
              <button className="button danger" disabled={busy || syncing} onClick={() => {
                setBusy(true);
                void onRemoveMutation(mutation.key)
                  .then(() => { setRemoveMutation(null); setNotice("Pending local change discarded."); })
                  .catch((error) => setError(message(error)))
                  .finally(() => setBusy(false));
              }}>Discard change</button>
            </div> : <button className="button danger" disabled={busy || syncing} onClick={() => setRemoveMutation(mutation.key)}>
              {syncing ? "Syncing…" : "Remove"}
            </button>}
          </li>;
        })}</ul>}
    </section>
    <section className="panel signout"><div><h2>Workspace access</h2><p>Sign out on shared devices.</p></div>
      <button className="button secondary" disabled={busy} onClick={() => void run(onSignOut, "")}>Sign out</button>
    </section>
  </>;
}
