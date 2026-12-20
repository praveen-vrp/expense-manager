import { useState, type FormEvent } from "react";
import type { Category, Config, ConfigChange, ConfigKey } from "../lib/model";
import { message } from "./api";
import { Icon } from "./icon";

const sections = {
  categories: ["Categories", "Manage categories", "Organize spending into categories and subcategories.", "category"],
  payment_types: ["Payment types", "Manage payment types", "Choose how you pay for your expenses.", "payment type"],
  account_types: ["Accounts", "Manage account types", "Keep everyday spending, trips, and events separate.", "account"],
} as const;
const keys = ["categories", "payment_types", "account_types"] as const;
type Draft = { previous: string | null; name: string; emoji: string; subcategories: string[] };

export function Settings({ config, onChange, onSignOut }: {
  config: Config; onChange: (change: ConfigChange) => Promise<void>; onSignOut: () => Promise<void>;
}) {
  const [section, setSection] = useState<ConfigKey>("categories");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [remove, setRemove] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [, heading, description, noun] = sections[section];
  const items: (string | Category)[] = config[section];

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
    void run(() => onChange({ key: section, action: "move", previous: name, position }), `Moved ${name}.`);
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
          {draft.subcategories.map((name, index) => <div className="sub-row" key={index}>
            <button type="button" className="icon-button" aria-label={`Move ${name || `subcategory ${index + 1}`} up`}
              disabled={busy || index === 0} onClick={() => {
                const next = [...draft.subcategories];
                [next[index - 1], next[index]] = [next[index], next[index - 1]];
                setDraft({ ...draft, subcategories: next });
              }}>↑</button>
            <input aria-label={`Subcategory ${index + 1}`} placeholder="Subcategory name" required maxLength={80} value={name}
              onChange={(event) => setDraft({ ...draft, subcategories: draft.subcategories.map((sub, i) => i === index ? event.target.value : sub) })}/>
            <button type="button" className="icon-button" aria-label={`Remove subcategory ${index + 1}`} disabled={draft.subcategories.length === 1}
              onClick={() => setDraft({ ...draft, subcategories: draft.subcategories.filter((_, i) => i !== index) })}><Icon name="close" size={17}/></button>
            <button type="button" className="icon-button" aria-label={`Move ${name || `subcategory ${index + 1}`} down`}
              disabled={busy || index === draft.subcategories.length - 1} onClick={() => {
                const next = [...draft.subcategories];
                [next[index + 1], next[index]] = [next[index], next[index + 1]];
                setDraft({ ...draft, subcategories: next });
              }}>↓</button>
          </div>)}
          <button type="button" className="button secondary" onClick={() => setDraft({ ...draft, subcategories: [...draft.subcategories, ""] })}><Icon name="plus" size={16}/> Add subcategory</button>
        </fieldset>}
        <div className="editor-actions"><button type="button" className="button secondary" disabled={busy} onClick={() => { setDraft(null); setError(""); }}>Cancel</button>
          <button className="button primary" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button></div>
      </form>}
      {error && <p className="alert" role="alert">{error}</p>}
      {notice && <p className="notice" role="status">{notice}</p>}
      {!items.length && <div className="empty"><strong>No {sections[section][0].toLowerCase()} yet</strong><span>Use the Add button to create one.</span></div>}
      <ul className="settings-list">{items.map((item, index) => {
        const name = typeof item === "string" ? item : item.name;
        return <li key={name}><div className="setting-row">
          {typeof item === "object" && <span className="emoji" aria-hidden="true">{item.emoji || "🧾"}</span>}
          <div className="setting-copy"><strong>{name}</strong>{typeof item === "object" && <small>{item.subcategories.join(" · ")}</small>}</div>
          <div className="setting-actions"><button className="button secondary" disabled={busy} aria-label={`Edit ${name}`} onClick={() => edit(item)}>Edit</button>
            <button className="icon-button" disabled={busy || index === 0} aria-label={`Move ${name} up`} onClick={() => move(name, index - 1)}>↑</button>
            <button className="icon-button" disabled={busy || index === items.length - 1} aria-label={`Move ${name} down`} onClick={() => move(name, index + 1)}>↓</button>
            {section !== "account_types" && <button className="button danger" disabled={busy} aria-label={`Delete ${name}`} onClick={() => { setDraft(null); setRemove(name); setError(""); setNotice(""); }}>Delete</button>}
          </div>
        </div>{remove === name && <div className="confirm"><p>Delete <strong>{name}</strong>? Existing expenses and their analytics will be kept.</p>
          <div className="editor-actions"><button className="button secondary" disabled={busy} onClick={() => setRemove(null)}>Cancel</button>
            <button className="button danger" disabled={busy} onClick={() => deleteItem(name)}>{busy ? "Deleting…" : "Confirm deletion"}</button></div>
        </div>}</li>;
      })}</ul>
    </section>
    <section className="panel signout"><div><h2>Workspace access</h2><p>Sign out on shared devices.</p></div>
      <button className="button secondary" disabled={busy} onClick={() => void run(onSignOut, "")}>Sign out</button>
    </section>
  </>;
}
