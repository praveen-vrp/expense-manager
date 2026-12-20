import "server-only";
import { HttpError, isObject } from "./http";
import type { Category, ConfigChange } from "./model";

function label(value: unknown, field: string) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 80) {
    throw new HttpError(400, `${field} must be between 1 and 80 characters.`);
  }
  return value.trim();
}

export function configChange(body: Record<string, unknown>): ConfigChange {
  const { key, action, previous, value } = body;
  if (key !== "categories" && key !== "payment_types" && key !== "account_types") {
    throw new HttpError(400, "Unknown settings group.");
  }
  if (action === "delete" && key !== "account_types") return { key, action, previous: label(previous, "Name") };
  if (action === "move") {
    if (typeof body.position !== "number" || !Number.isInteger(body.position) || body.position < 0) {
      throw new HttpError(400, "Choose a valid position.");
    }
    return { key, action, previous: label(previous, "Name"), position: body.position };
  }
  if (action === "reorder") {
    if (!Array.isArray(body.order) || body.order.length === 0 || body.order.some((item) => typeof item !== "string")) {
      throw new HttpError(400, "Provide the complete setting order.");
    }
    const order = body.order.map((item) => label(item, "Name"));
    if (new Set(order).size !== order.length) throw new HttpError(400, "Setting names must be unique.");
    return { key, action, order };
  }
  if (action !== "save") throw new HttpError(400, "Unsupported settings action.");
  const oldName = previous === null ? null : label(previous, "Previous name");
  if (key !== "categories") return { key, action, previous: oldName, value: label(value, "Name") };
  if (!isObject(value) || !Array.isArray(value.subcategories) || value.subcategories.length === 0) {
    throw new HttpError(400, "Add at least one subcategory.");
  }
  const subcategories = value.subcategories.map((item) => label(item, "Subcategory"));
  if (new Set(subcategories.map((item) => item.toLowerCase())).size !== subcategories.length) {
    throw new HttpError(400, "Subcategory names must be unique within a category.");
  }
  if (typeof value.emoji !== "string" || value.emoji.trim().length > 16) {
    throw new HttpError(400, "Use a short emoji for the category.");
  }
  const category: Category = { name: label(value.name, "Category"), emoji: value.emoji.trim(), subcategories };
  return { key, action, previous: oldName, value: category };
}

export function timestamp(value: unknown, field: string) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) {
    throw new HttpError(400, `${field} must be a UTC timestamp.`);
  }
  const date = new Date(value);
  if (!Number.isFinite(+date) || date.toISOString() !== value) throw new HttpError(400, `${field} is invalid.`);
  return date;
}

export function newExpense(body: Record<string, unknown>) {
  const { amount, category, sub_category, note = "", account_type, payment_type, date } = body;
  if (typeof amount !== "string" || !/^\d{1,10}(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
    throw new HttpError(400, "Enter an amount above ₹0 with up to two decimal places.");
  }
  if (typeof note !== "string" || note.length > 500) throw new HttpError(400, "Notes must be at most 500 characters.");
  return {
    amount, category: label(category, "Category"), sub_category: label(sub_category, "Subcategory"),
    account_type: label(account_type, "Account"), payment_type: label(payment_type, "Payment type"),
    date: date === undefined ? null : timestamp(date, "Spend date"), note: note.trim(),
  };
}

export function expenseId(value: unknown) {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) {
    throw new HttpError(400, "Choose a valid expense to update.");
  }

  try {
    return BigInt(value);
  } catch {
    throw new HttpError(400, "Choose a valid expense to update.");
  }
}

export function requestKey(value: unknown) {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new HttpError(400, "Choose a valid request key.");
  }

  return value.toLowerCase();
}

export function expenseIdentity(id: unknown, key: unknown) {
  if (typeof id === "string" && /^[1-9]\d*$/.test(id)) return BigInt(id);
  const resolvedKey = requestKey(key);
  if (resolvedKey) return resolvedKey;
  throw new HttpError(400, "Choose a valid expense to update.");
}
