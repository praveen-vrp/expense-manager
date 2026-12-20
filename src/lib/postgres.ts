import { ConfigurationError } from "./config-error.ts";

export function postgresConnectionString(connectionString: string) {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw new ConfigurationError("POSTGRES_URL must be a valid PostgreSQL connection URL.");
  }
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    throw new ConfigurationError("POSTGRES_URL must use the postgres or postgresql protocol.");
  }
  if (url.searchParams.get("sslmode") === "require" && !url.searchParams.has("uselibpqcompat")) {
    // pg 8.23 changed require to certificate verification. libpq's require mode
    // encrypts the connection without requiring the Supabase CA in Node.
    url.searchParams.set("uselibpqcompat", "true");
  }
  return url.toString();
}
