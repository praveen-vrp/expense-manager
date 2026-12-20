import "server-only";
import { postgresConnectionString } from "./postgres.ts";
import { ConfigurationError } from "./config-error.ts";

export { ConfigurationError } from "./config-error.ts";

function required(name: "POSTGRES_URL" | "APP_PASSWORD") {
  const value = process.env[name];
  if (!value) throw new ConfigurationError(`Missing environment variable: ${name}`);
  return value;
}

export const env = {
  get postgresUrl() {
    return postgresConnectionString(required("POSTGRES_URL"));
  },
  get password() {
    const password = required("APP_PASSWORD");
    if (password.length < 8) throw new ConfigurationError("APP_PASSWORD must be at least 8 characters.");
    return password;
  },
};
