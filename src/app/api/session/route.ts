import { jsonBody, login, logout, respond, signedIn } from "../../../lib/http";

export function GET() {
  return respond(async () => ({ authenticated: await signedIn() }));
}

export function POST(request: Request) {
  return respond(async () => {
    await login((await jsonBody(request)).password, request);
    return { authenticated: true };
  });
}

export function DELETE() {
  return respond(async () => {
    await logout();
    return { authenticated: false };
  });
}
