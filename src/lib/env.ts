import "server-only";

export class ConfigurationError extends Error {}

function required(name: "POSTGRES_URL" | "APP_PASSWORD") {
  const value = process.env[name];
  if (!value) throw new ConfigurationError(`Missing environment variable: ${name}`);
  return value;
}

export const env = {
  get postgresUrl() {
    return required("POSTGRES_URL");
  },
  get password() {
    const password = required("APP_PASSWORD");
    if (password.length < 24) throw new ConfigurationError("APP_PASSWORD must be at least 24 characters.");
    return password;
  },
};
