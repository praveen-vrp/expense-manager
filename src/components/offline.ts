import type { Expense } from "../lib/model";
import { api, ApiError, write } from "./api";

type QueueMethod = "POST" | "PATCH" | "DELETE";
export type ExpenseMutation = {
  key: string;
  method: QueueMethod;
  order: number;
  body: Record<string, unknown>;
  optimistic: Expense;
  error?: string;
  version?: number;
  cancelled?: boolean;
};
type QueueEvent = { pending: number; syncing: boolean; message?: string; synced?: number };

const dbName = "expense-manager-offline";
const queueStore = "expense-queue";
const cacheStore = "app-cache";
const queueEvent = "expense-sync-status";
let dbPromise: Promise<IDBDatabase> | undefined;
let syncing: Promise<QueueEvent> | undefined;

function openDb() {
  dbPromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(queueStore)) db.createObjectStore(queueStore, { keyPath: "key" });
      if (!db.objectStoreNames.contains(cacheStore)) db.createObjectStore(cacheStore);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error("Persistent local storage could not be opened. Keep this tab open and try again."));
    request.onblocked = () => reject(new Error("Close another Expense Manager tab and try saving again."));
  });
  return dbPromise;
}

async function all<T>(store: string) {
  const db = await openDb();
  return new Promise<T[]>((resolve, reject) => {
    const request = db.transaction(store, "readonly").objectStore(store).getAll();
    request.onsuccess = () => resolve(request.result as T[]);
    request.onerror = () => reject(new Error("Could not read pending changes from this browser."));
  });
}

async function get<T>(store: string, key: string) {
  const db = await openDb();
  return new Promise<T | undefined>((resolve, reject) => {
    const request = db.transaction(store, "readonly").objectStore(store).get(key);
    request.onsuccess = () => resolve(request.result as T | undefined);
    request.onerror = () => reject(new Error("Could not read the saved offline copy."));
  });
}

async function put(store: string, value: unknown, key?: string) {
  const db = await openDb();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(store, "readwrite");
    transaction.objectStore(store).put(value, key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(new Error("Your change was not saved locally. It has not been queued."));
    transaction.onabort = () => reject(new Error("This browser could not persist the change. Free storage and try again."));
  });
}

async function remove(store: string, key: string) {
  const db = await openDb();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(store, "readwrite");
    transaction.objectStore(store).delete(key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(new Error("A synced change could not be removed from the local queue."));
  });
}

async function currentMutation(key: string) {
  return get<ExpenseMutation>(queueStore, key);
}

async function removeMutationVersion(key: string, version: number) {
  const db = await openDb();
  return new Promise<boolean>((resolve, reject) => {
    const transaction = db.transaction(queueStore, "readwrite");
    const store = transaction.objectStore(queueStore);
    const request = store.get(key);
    let removed = false;
    request.onsuccess = () => {
      const current = request.result as ExpenseMutation | undefined;
      if (current && (current.version ?? 0) === version) store.delete(key);
      removed = !current || (current.version ?? 0) === version;
    };
    transaction.oncomplete = () => resolve(removed);
    request.onerror = () => reject(new Error("Could not finish synchronizing a local change."));
    transaction.onerror = () => reject(new Error("Could not finish synchronizing a local change."));
  });
}

function announce(detail: QueueEvent) {
  window.dispatchEvent(new CustomEvent<QueueEvent>(queueEvent, { detail }));
}

export function subscribeSync(listener: (detail: QueueEvent) => void) {
  const handle = (event: Event) => listener((event as CustomEvent<QueueEvent>).detail);
  window.addEventListener(queueEvent, handle);
  return () => window.removeEventListener(queueEvent, handle);
}

export function queuedMutations() {
  return all<ExpenseMutation>(queueStore).then((items) => items.sort((a, b) => a.order - b.order));
}

export async function cacheValue<T>(key: string, value: T) {
  await put(cacheStore, { key, value }, key);
}

export async function cachedValue<T>(key: string) {
  return (await get<{ key: string; value: T }>(cacheStore, key))?.value;
}

export function localExpenseId() {
  return `local:${crypto.randomUUID()}`;
}

export async function enqueueExpense(method: QueueMethod, body: Record<string, unknown>, optimistic: Expense) {
  const queue = await queuedMutations();
  const expenseId = String(body.id ?? optimistic.id);
  const pendingAdd = queue.find((item) => item.method === "POST" && item.optimistic.id === expenseId);
  if (pendingAdd && method !== "DELETE") {
    const requestKey = String(pendingAdd.body.request_key);
    const next = { ...pendingAdd, body: { ...body, request_key: requestKey }, optimistic, version: (pendingAdd.version ?? 0) + 1 };
    await put(queueStore, next);
  } else if (method === "DELETE") {
    if (pendingAdd) {
      await put(queueStore, {
        ...pendingAdd,
        cancelled: true,
        optimistic,
        version: (pendingAdd.version ?? 0) + 1,
      });
    } else {
      const previous = [...queue].reverse().find((item) => item.method !== "POST" && String(item.body.id) === expenseId);
      if (previous) await remove(queueStore, previous.key);
      await put(queueStore, {
        key: crypto.randomUUID(), method, order: Date.now(), body: { id: expenseId }, optimistic,
      } satisfies ExpenseMutation);
    }
  } else {
    const previous = method === "PATCH"
      ? [...queue].reverse().find((item) => item.method === "PATCH" && String(item.body.id) === expenseId) : undefined;
    const record: ExpenseMutation = previous
      ? { ...previous, body, optimistic, error: undefined, version: (previous.version ?? 0) + 1 }
      : { key: crypto.randomUUID(), method, order: Date.now(), body, optimistic, version: 0 };
    await put(queueStore, record);
  }
  const pending = await queuedMutations();
  announce({ pending: pending.length, syncing: false });
  return pending;
}

export async function removeQueued(key: string) {
  await remove(queueStore, key);
  const pending = await queuedMutations();
  announce({ pending: pending.length, syncing: false });
  return pending;
}

export function syncQueue(force = false) {
  if (syncing) return syncing;
  syncing = (async () => {
    const initial = await queuedMutations();
    if (!initial.length || (!force && !navigator.onLine)) {
      const status = { pending: initial.length, syncing: false };
      announce(status);
      return status;
    }
    announce({ pending: initial.length, syncing: true });
    let synced = 0;
    let latestError: string | undefined;
    for (const mutation of initial) {
      try {
        if (mutation.cancelled) {
          await removeMutationVersion(mutation.key, mutation.version ?? 0);
          synced += 1;
          continue;
        }
        let saved: unknown = await api("expenses", mutation.method === "POST"
          ? write("POST", mutation.body)
          : { method: mutation.method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(mutation.body) });
        if (mutation.method === "POST") {
          let current = await currentMutation(mutation.key);
          const savedExpense = saved as Expense;
          if (current?.cancelled) {
            await api("expenses", {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id: savedExpense.id, request_key: mutation.body.request_key }),
            });
          }
          while (current && (current.version ?? 0) > (mutation.version ?? 0)) {
            if (!current.cancelled) {
              saved = await api<Expense>("expenses", write("PATCH", {
                ...current.body, id: savedExpense.id, request_key: current.body.request_key ?? mutation.body.request_key,
              }));
            }
            const version = current.version ?? 0;
            current = await currentMutation(mutation.key);
            if (!current || (current.version ?? 0) === version) break;
          }
        }
        if (!(await removeMutationVersion(mutation.key, (await currentMutation(mutation.key))?.version ?? mutation.version ?? 0))) continue;
        synced += 1;
      } catch (error) {
        if (error instanceof ApiError && error.status === 400 && mutation.method === "PATCH" &&
          String(mutation.body.id).startsWith("local:") && !mutation.body.request_key) {
          await remove(queueStore, mutation.key);
          latestError = "Skipped an outdated local update that could not be matched to a cloud expense.";
          synced += 1;
          continue;
        }
        if (error instanceof ApiError && error.status === 404 && mutation.method !== "POST") {
          await remove(queueStore, mutation.key);
          latestError = "Skipped an update because that expense was already deleted.";
          synced += 1;
          continue;
        }
        if (error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 408 &&
          error.status !== 425 && error.status !== 429) {
          await put(queueStore, { ...mutation, error: error.message });
          latestError = error.message;
          break;
        }
        latestError = error instanceof Error ? error.message : "Sync failed. Your changes remain saved on this device.";
        announce({ pending: (await queuedMutations()).length, syncing: false, message: latestError });
        break;
      }
    }
    const status = { pending: (await queuedMutations()).length, syncing: false, message: latestError, synced };
    announce(status);
    return status;
  })().finally(() => { syncing = undefined; });
  return syncing;
}

export function mergeQueued(base: Expense[], queued: ExpenseMutation[], account: string, from: string, to: string) {
  const expenses = new Map(base.map((expense) => [expense.id, expense]));
  for (const mutation of queued) {
    const id = String(mutation.body.id ?? mutation.optimistic.id);
    if (mutation.cancelled || mutation.method === "DELETE") {
      expenses.delete(id);
    } else if (mutation.method === "POST") {
      expenses.set(mutation.optimistic.id, mutation.optimistic);
    } else if (expenses.has(id)) {
      expenses.set(id, mutation.optimistic);
    } else {
      expenses.set(mutation.optimistic.id, mutation.optimistic);
    }
  }
  return [...expenses.values()]
    .filter((expense) => expense.account_type === account && expense.date >= from && expense.date < to)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}
