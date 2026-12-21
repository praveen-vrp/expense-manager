# Expense Manager Quick Add for Chrome

This extension is a compact toolbar popup. It does not open a separate tab and uses the normal Expense Manager API.

## Install

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Choose **Load unpacked**.
4. Select this `chrome-extension` folder.
5. Pin **Expense Manager Quick Add**.

On the first click, enter the full HTTPS Vercel URL and workspace password. Chrome asks permission for only that site. The password is kept in Chrome's session storage and is removed when the browser session ends.

The popup supports account selection, the amount keypad, note, date, category, subcategory, and payment type. Saving resets the amount and note so the next expense can be entered immediately. Use the menu button to reconnect or switch workspaces.

## Packaging

Use **Pack extension** on `chrome://extensions` if a signed/private CRX is needed. Do not commit the workspace password.
