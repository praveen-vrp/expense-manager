export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api/${url}`, { cache: "no-store", ...options });
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new ApiError(response.status, "The server returned an unexpected response.");
  }
  const data = await response.json();
  if (!response.ok) throw new ApiError(response.status, data.error ?? "Request failed.");
  return data;
}

export function write(method: "POST" | "PATCH", body: object): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

export function message(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Try again.";
}
