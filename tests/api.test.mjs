import assert from "node:assert/strict";
import { test } from "node:test";

const url = process.env.EXPENSE_TEST_URL;
const password = process.env.EXPENSE_TEST_PASSWORD;

test("authenticated API initializes settings and preserves retired labels and account isolation", {
  skip: !url || !password ? "Configure a throwaway app and database to run this test." : false,
}, async () => {
  let cookie;
  async function request(path, status, { method = "GET", body } = {}) {
    const headers = new Headers(cookie ? { cookie } : undefined);
    if (body) headers.set("Content-Type", "application/json");
    const response = await fetch(new URL(`/api/${path}`, url), { method, headers, body: body && JSON.stringify(body) });
    const result = await response.json();
    assert.equal(response.status, status, JSON.stringify(result));
    return { response, result };
  }
  await request("config", 401);
  await request("expenses", 401);
  await request("session", 401, { method: "POST", body: { password: "incorrect" } });
  const bearerConfig = await fetch(new URL("/api/config", url), {
    headers: { Authorization: `Bearer ${password}` },
  });
  assert.equal(bearerConfig.status, 200, "Chrome extension bearer authentication should work.");
  const { response } = await request("session", 200, { method: "POST", body: { password } });
  const sessionCookie = response.headers.get("set-cookie");
  assert.match(sessionCookie, /HttpOnly/i);
  assert.match(sessionCookie, /SameSite=Strict/i);
  cookie = sessionCookie.split(";")[0];

  const { result: config } = await request("config", 200);
  assert.ok(config.categories.some(({ name, subcategories }) => name === "Food" && subcategories.includes("Restaurant")));
  assert.ok(config.payment_types.includes("Cash"));
  assert.ok(config.account_types.includes("Expense"));
  const firstCategory = config.categories[0].name;

  const suffix = Date.now();
  const category = `Sample category ${suffix}`, payment = `Sample payment ${suffix}`, account = `Sample account ${suffix}`;
  const update = (key, action, previous, value) => request("config", 200, {
    method: "PATCH", body: action === "move" ? { key, action, previous, position: value } : { key, action, previous, value },
  });
  const { result: reordered } = await update("categories", "move", firstCategory, 1);
  assert.equal(reordered.categories[1].name, firstCategory);
  await update("categories", "save", null, { name: category, emoji: "🧾", subcategories: ["Original", "Other"] });
  await update("payment_types", "save", null, payment);
  await update("account_types", "save", null, account);
  const request_key = crypto.randomUUID();
  const entry = { amount: "10.25", category, sub_category: "Original", payment_type: payment, account_type: account, date: "2026-04-04T18:30:00.000Z", note: "Keep this", request_key };
  const { result: created } = await request("expenses", 201, { method: "POST", body: entry });
  assert.equal(created.amount, 10.25);
  assert.equal(created.date, entry.date);
  const { result: retried } = await request("expenses", 201, { method: "POST", body: entry });
  assert.equal(retried.id, created.id, "Retries with the same request key must not duplicate an expense.");
  const { result: localUpdate } = await request("expenses", 200, {
    method: "PATCH",
    body: { ...entry, id: `local:${crypto.randomUUID()}`, amount: "11.25", note: "Updated before first sync completed" },
  });
  assert.equal(localUpdate.id, created.id, "An optimistic update is resolved by request_key.");
  assert.equal(localUpdate.amount, 11.25);
  await update("categories", "save", category, { name: category, emoji: "🧾", subcategories: ["Other"] });
  await request("expenses", 409, { method: "POST", body: entry });
  await update("categories", "delete", category);
  await update("payment_types", "delete", payment);
  const renamed = `${account} renamed`;
  await update("account_types", "save", account, renamed);

  function list(name, from = entry.date, to = "2026-04-05T18:30:00.000Z") {
    return request(`expenses?${new URLSearchParams({ account: name, from, to })}`, 200);
  }
  const { result: stored } = await list(renamed);
  assert.deepEqual(stored, [{ ...localUpdate, account_type: renamed }]);
  const edited = { ...entry, id: created.id, amount: "12.75", note: "Updated note", account_type: renamed, date: "2026-04-04T19:30:00.000Z" };
  const { result: updated } = await request("expenses", 200, { method: "PATCH", body: edited });
  assert.equal(updated.amount, 12.75);
  assert.equal(updated.note, "Updated note");
  assert.equal(updated.date, edited.date);
  assert.equal(updated.category, entry.category);
  assert.equal(updated.sub_category, entry.sub_category);
  assert.deepEqual((await list(renamed)).result, [{ ...updated }]);
  assert.equal((await request("expenses", 404, { method: "PATCH", body: { ...edited, id: "999999999999999" } })).response.status, 404);
  assert.deepEqual((await list(account)).result, []);
  assert.deepEqual((await list("Expense")).result.filter(({ id }) => id === created.id), []);
  assert.deepEqual((await list(renamed, "2026-04-03T18:30:00.000Z", entry.date)).result, []);
  const { result: usage } = await request(`expenses?${new URLSearchParams({ account: renamed, payment_usage: "true" })}`, 200);
  assert.ok(Array.isArray(usage));
  await request("expenses", 200, { method: "DELETE", body: { id: updated.id } });
  assert.deepEqual((await list(renamed)).result, []);
  await request("expenses", 404, { method: "DELETE", body: { id: updated.id } });
});
