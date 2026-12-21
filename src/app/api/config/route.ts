import { getConfig, updateConfig } from "../../../lib/db";
import { jsonBody, requireSession, respond } from "../../../lib/http";
import { configChange } from "../../../lib/input";

export function GET(request: Request) {
  return respond(async () => {
    await requireSession(request);
    return getConfig();
  });
}

export function PATCH(request: Request) {
  return respond(async () => {
    await requireSession(request);
    return updateConfig(configChange(await jsonBody(request)));
  });
}
