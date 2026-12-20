import { getConfig, updateConfig } from "../../../lib/db";
import { jsonBody, requireSession, respond } from "../../../lib/http";
import { configChange } from "../../../lib/input";

export function GET() {
  return respond(async () => {
    await requireSession();
    return getConfig();
  });
}

export function PATCH(request: Request) {
  return respond(async () => {
    await requireSession();
    return updateConfig(configChange(await jsonBody(request)));
  });
}
