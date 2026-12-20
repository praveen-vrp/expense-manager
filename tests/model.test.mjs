import assert from "node:assert/strict";
import { test } from "node:test";
import { chartMonthRange, dateRange, filters, summarize } from "../src/lib/model.ts";
import { postgresConnectionString } from "../src/lib/postgres.ts";

test("date presets use local boundaries across a month and year rollover", () => {
  process.env.TZ = "Asia/Kolkata";
  const now = new Date(2026, 0, 4, 12); // Sunday
  const expected = {
    today: ["2026-01-04", "2026-01-05"],
    yesterday: ["2026-01-03", "2026-01-04"],
    thisWeek: ["2025-12-29", "2026-01-05"],
    lastWeek: ["2025-12-22", "2025-12-29"],
    thisMonth: ["2026-01-01", "2026-02-01"],
    lastMonth: ["2025-12-01", "2026-01-01"],
    thisYear: ["2026-01-01", "2027-01-01"],
    lastYear: ["2025-01-01", "2026-01-01"],
    last30Days: ["2025-12-06", "2026-01-05"],
    last60Days: ["2025-11-06", "2026-01-05"],
    last90Days: ["2025-10-07", "2026-01-05"],
    last3Months: ["2025-11-01", "2026-01-05"],
    last6Months: ["2025-08-01", "2026-01-05"],
    thisQuarter: ["2026-01-01", "2026-04-01"],
    lastQuarter: ["2025-10-01", "2026-01-01"],
    custom: ["2025-12-31", "2026-01-02"],
  };
  for (const filter of Object.keys(filters)) {
    const [from, to] = expected[filter].map((day) => new Date(`${day}T00:00:00+05:30`).toISOString());
    assert.deepEqual(dateRange(filter, "2025-12-31", "2026-01-01", now), { from, to });
  }
});

test("custom dates include a whole local day even when daylight saving starts", () => {
  process.env.TZ = "America/New_York";
  assert.deepEqual(dateRange("custom", "2026-03-08", "2026-03-08"), {
    from: "2026-03-08T05:00:00.000Z", to: "2026-03-09T04:00:00.000Z",
  });

  test("monthly chart ranges include the selected number of calendar months", () => {
    process.env.TZ = "Asia/Kolkata";
    assert.deepEqual(chartMonthRange(3, new Date(2026, 0, 20, 12)), {
      from: "2025-10-31T18:30:00.000Z",
      to: "2026-01-31T18:30:00.000Z",
    });
  });
  assert.equal(dateRange("custom", "2026-02-30", "2026-03-08"), null);
  assert.equal(dateRange("custom", "2026-03-09", "2026-03-08"), null);
});

test("analytics group stored labels and sum fractional INR in paise", () => {
  const expenses = [
    { category: "Retired category", payment_type: "Retired payment", amount: 0.10 },
    { category: "Retired category", payment_type: "Cash", amount: 0.20 },
    { category: "Food", payment_type: "Cash", amount: 12.33 },
  ];
  assert.deepEqual(summarize(expenses, "category"), [{ name: "Food", total: 1233 }, { name: "Retired category", total: 30 }]);
  assert.deepEqual(summarize(expenses, "payment_type"), [{ name: "Cash", total: 1253 }, { name: "Retired payment", total: 10 }]);
});

test("PostgreSQL require mode remains TLS-encrypted with libpq compatibility", () => {
  const connection = postgresConnectionString("postgresql://postgres:secret@pooler.supabase.com:6543/postgres?sslmode=require&supa=base-pooler.x");
  const url = new URL(connection);
  assert.equal(url.searchParams.get("sslmode"), "require");
  assert.equal(url.searchParams.get("uselibpqcompat"), "true");
  assert.equal(url.searchParams.get("supa"), "base-pooler.x");
});

test("PostgreSQL verify-full and explicit compatibility choices are preserved", () => {
  const strict = postgresConnectionString("postgres://postgres@db.example.com/postgres?sslmode=verify-full");
  assert.equal(new URL(strict).searchParams.has("uselibpqcompat"), false);
  const chosen = postgresConnectionString("postgres://postgres@db.example.com/postgres?sslmode=require&uselibpqcompat=false");
  assert.equal(new URL(chosen).searchParams.get("uselibpqcompat"), "false");
});
