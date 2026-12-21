import { addExpense, deleteExpense, listExpenses, paymentUsage, updateExpense } from "../../../lib/db";
import { HttpError, jsonBody, requireSession, respond } from "../../../lib/http";
import { expenseIdentity, newExpense, requestKey, timestamp } from "../../../lib/input";

export function GET(request: Request) {
  return respond(async () => {
    await requireSession(request);
    const query = new URL(request.url).searchParams;
    const account = query.get("account");
    if (query.get("payment_usage") === "true") {
      if (!account || account.length > 80) throw new HttpError(400, "Select a valid account.");
      return paymentUsage(account);
    }
    const from = timestamp(query.get("from"), "Start date");
    const to = timestamp(query.get("to"), "End date");
    if (!account || account.length > 80 || from >= to) throw new HttpError(400, "Select an account and a valid date range.");
    return listExpenses(account, from, to);
  });
}

export function POST(request: Request) {
  return respond(async () => {
    await requireSession(request);
    const body = await jsonBody(request);
    return addExpense(newExpense(body), requestKey(body.request_key));
  }, 201);
}

export function PATCH(request: Request) {
  return respond(async () => {
    await requireSession(request);
    const body = await jsonBody(request);
    return updateExpense(expenseIdentity(body.id, body.request_key), newExpense(body));
  });
}

export function DELETE(request: Request) {
  return respond(async () => {
    await requireSession(request);
    const body = await jsonBody(request);
    return deleteExpense(expenseIdentity(body.id, body.request_key));
  });
}
