# Expense Manager

A private, responsive expense tracker with a keypad for quick entry, interactive INR spending charts, a daily spend list, and editable settings. Desktop uses a sidebar; phones use bottom navigation. Account types are separate ledgers within one workspace, not separate users or permissions.

## Run locally

1. Use Node.js 24 or Node.js 22.18+ and run `npm ci`.
2. Copy [`.env.example`](.env.example) to `.env.local`. Set `POSTGRES_URL` to a Supabase PostgreSQL connection string and `APP_PASSWORD` to a unique password of your choice (at least 8 characters). Keep both server-only.
3. Run `npm run dev`, open <http://localhost:3000>, and sign in with the workspace password.

## Deploy on Vercel

1. Import the repository as a Next.js project. Use Node.js 22 or 24.
2. Under **Settings → Environment Variables**, configure the two variables from [`.env.example`](.env.example). Use the **Supabase transaction pooler** connection string for `POSTGRES_URL` (usually port `6543`), with `sslmode=require`. The database role must be able to create and alter the two app tables. Use a different database for Preview if it should not share production data.
3. Deploy, open the site, and sign in. The first authenticated load initializes the database. No Supabase public, service-role, or JWT key is needed.

When deploying to another Vercel project, set those same two variables for that project; no source changes are required. Do not commit `.env.local`. Rotate any database password or privileged Supabase key that was previously pasted into a chat or otherwise exposed. Changing `APP_PASSWORD` and redeploying invalidates existing sessions. For a publicly reachable deployment, consider Vercel Deployment Protection or rate limiting the sign-in endpoint in addition to using a strong password.

## Data and behavior

- `public.config`: identity `id`, unique text `key`, and JSONB `value`. `categories` is an array of `{ "name": "Food", "emoji": "🍽️", "subcategories": ["Restaurant", "Bakery"] }` objects; `payment_types` and `account_types` are arrays of strings. Additional config keys are left alone.
- `public.expenses`: identity `id`, `date`, `amount`, `category`, `sub_category`, `note`, `account_type`, `payment_type`, `created_at`, and `updated_at`. The initialization also adds a nullable unique `request_key` UUID used to make queued additions idempotent. Timestamps are timezone-aware, amounts are fixed to two decimal places, and expense labels are stored as text.
- Initialization creates missing tables and seeds only missing config keys. It does not replace existing values. Existing tables should match the above types and format, use generated IDs and timestamp defaults, and have unique config keys. Row-Level Security is enabled without adding browser-access policies. For reused tables, review and remove any existing policies granting direct public access.
- Category, subcategory, and payment labels are captured when an expense is saved. Renaming or deleting a setting does not rewrite history: old labels remain in the spend list and charts. A category without a current emoji uses a receipt icon. Renaming an account moves its existing expenses with it so they stay in the same ledger; accounts are not deletable.
- Dates use the device's local time. Weeks start on Monday, and a custom range includes the entire last day. Tap a chart segment or legend row to see its expenses.

UI and storage communicate through JSON endpoints under `/api/`. The current session uses an HTTP-only, same-site cookie. For a future native client, the same data endpoints can be reused with a native-appropriate authentication flow.

Expense additions, updates, and deletions are persisted in the browser's IndexedDB outbox before the entry window closes. The UI updates immediately, retries queued mutations when connectivity returns, and uses the server-side request key to prevent a retried addition from creating a duplicate. Previously viewed configuration and expense ranges are cached locally; a service worker caches the app shell for offline reload after the first successful visit. The **Sync** button uploads pending work and refreshes settings and the current expense range. A permanent validation error stays in the outbox with its message so it is not silently discarded.

## Checks

```sh
npm test
npm run build
```

For the API integration test, run the app against a **throwaway database** and set `EXPENSE_TEST_URL` and `EXPENSE_TEST_PASSWORD` to that app's URL and password before running `npm test`. The test writes config and expense records.
