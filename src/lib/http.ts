import "server-only";
import { createHmac, createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { ConfigurationError, env } from "./env";

const cookieName = "expense_session";
const sessionSeconds = 60 * 60 * 24 * 7;

export class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

function equal(a: string, b: string) {
  const hash = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(a), hash(b));
}

function sign(expiry: string) {
  return createHmac("sha256", env.password).update(`expense-session:v1:${expiry}`).digest("hex");
}

export async function signedIn() {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !/^\d{10,13}\.[a-f0-9]{64}$/.test(token)) return false;
  const [expiry, signature] = token.split(".");
  return Number(expiry) > Date.now() && equal(signature, sign(expiry));
}

export async function requireSession(request?: Request) {
  if (await signedIn()) return;
  const authorization = request?.headers.get("authorization");
  const prefix = "Bearer ";
  if (authorization?.startsWith(prefix) && equal(authorization.slice(prefix.length), env.password)) return;
  throw new HttpError(401, "Sign in to access your expenses.");
}

export async function login(password: unknown, request: Request) {
  if (typeof password !== "string" || !equal(password, env.password)) {
    throw new HttpError(401, "Incorrect workspace password.");
  }
  const expiry = String(Date.now() + sessionSeconds * 1000);
  (await cookies()).set(cookieName, `${expiry}.${sign(expiry)}`, {
    httpOnly: true, sameSite: "strict", secure: new URL(request.url).protocol === "https:",
    maxAge: sessionSeconds, path: "/",
  });
}

export async function logout() {
  (await cookies()).delete(cookieName);
}

export async function jsonBody(request: Request): Promise<Record<string, unknown>> {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    throw new HttpError(415, "Expected a JSON request.");
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    throw new HttpError(400, "Invalid JSON request.");
  }
  if (!isObject(body)) throw new HttpError(400, "Expected a JSON object.");
  return body;
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export const noStore = { "Cache-Control": "no-store" };

export async function respond(operation: () => Promise<unknown>, status = 200) {
  try {
    return Response.json(await operation(), { status, headers: noStore });
  } catch (error) {
    if (error instanceof HttpError) return Response.json({ error: error.message }, { status: error.status, headers: noStore });
    // PostgreSQL diagnostics can include query data; log only the safe error code.
    const code = isObject(error) && typeof error.code === "string" ? error.code : "unknown";
    console.error("Expense Manager request failed.", error instanceof ConfigurationError ? error.message : { code });
    return Response.json({ error: "The server could not complete this request. Check your Vercel or local server logs." }, { status: 500, headers: noStore });
  }
}
