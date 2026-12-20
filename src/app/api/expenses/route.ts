import { addExpense, listExpenses } from "../../../lib/db";
import { HttpError, jsonBody, requireSession, respond } from "../../../lib/http";
import { newExpense, timestamp } from "../../../lib/input";

export function GET(request: Request) {
  return respond(async () => {
    await requireSession();
    const query = new URL(request.url).searchParams;
    const account = query.get("account");
    const from = timestamp(query.get("from"), "Start date");
    const to = timestamp(query.get("to"), "End date");
    if (!account || account.length > 80 || from >= to) throw new HttpError(400, "Select an account and a valid date range.");
    return listExpenses(account, from, to);
  });
}

export function POST(request: Request) {
  return respond(async () => {
    await requireSession();
    return addExpense(newExpense(await jsonBody(request)));
  }, 201);
}
