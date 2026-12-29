"use client";
// @see doc/subsystems/web-arenas.md

import { streamLines } from "@/core/stream-lines";

let cachedCsrfToken: string | null = null;
let inflightCsrfPromise: Promise<string> | null = null;

export class ApiClientError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(
    message: string,
    status: number,
    code?: string,
    details?: unknown,
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function ensureCsrfToken(forceRefresh = false): Promise<string> {
  if (cachedCsrfToken && !forceRefresh) {
    return cachedCsrfToken;
  }
  if (inflightCsrfPromise && !forceRefresh) {
    return inflightCsrfPromise;
  }
  inflightCsrfPromise = (async () => {
    const res = await fetch("/api/csrf", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!res.ok) {
      throw new ApiClientError("Failed to obtain CSRF token", res.status);
    }
    const data = (await res.json()) as { csrfToken?: string };
    if (!data.csrfToken) {
      throw new ApiClientError("CSRF endpoint did not return a token", 500);
    }
    cachedCsrfToken = data.csrfToken;
    return data.csrfToken;
  })().finally(() => {
    inflightCsrfPromise = null;
  });
  return inflightCsrfPromise;
}

async function parseErrorResponse(res: Response): Promise<ApiClientError> {
  let message = `Request failed (${res.status})`;
  let code: string | undefined;
  let details: unknown;
  try {
    const body = (await res.json()) as {
      error?: string;
      message?: string;
      code?: string;
      details?: unknown;
    };
    message = body.error || body.message || message;
    code = body.code;
    details = body.details;
  } catch {
    const text = await res.text().catch(() => "");
    if (text) message = text;
  }
  return new ApiClientError(message, res.status, code, details);
}

export async function apiGet<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
    signal,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  return (await res.json()) as T;
}

export async function apiPost<T>(
  url: string,
  body?: unknown,
  options?: {
    signal?: AbortSignal; retryOnCsrf?: boolean;
    onEvent?: (event: { text?: string; phase?: string }) => void;
  },
): Promise<T> {
  const token = await ensureCsrfToken();
  const res = await fetch(url, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...(options?.onEvent ? { Accept: "application/x-ndjson" } : {}),
      "x-bagu-csrf": token,
    },
    body: body === undefined ? "{}" : JSON.stringify(body),
    signal: options?.signal,
  });

  if (res.status === 403 && options?.retryOnCsrf !== false) {
    const err = await parseErrorResponse(res);
    if (
      err.code === "MISSING_CSRF_TOKEN" ||
      err.code === "INVALID_CSRF_TOKEN" ||
      err.code === "EXPIRED_CSRF_TOKEN" ||
      err.code === "MISSING_SESSION"
    ) {
      await ensureCsrfToken(true);
      return apiPost<T>(url, body, { ...options, retryOnCsrf: false });
    }
    throw err;
  }

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  if (options?.onEvent && res.body && res.headers.get("content-type")?.includes("application/x-ndjson")) {
    for await (const line of streamLines(res.body)) {
      const event = JSON.parse(line);
      if (event.error) throw new Error(event.error);
      if (event.result) return event.result as T;
      options.onEvent(event);
    }
    throw new Error("The assistant connection ended early.");
  }
  return (await res.json()) as T;
}

export async function apiDelete<T>(
  url: string,
  options?: { retryOnCsrf?: boolean },
): Promise<T> {
  const token = await ensureCsrfToken();
  const res = await fetch(url, {
    method: "DELETE",
    credentials: "same-origin",
    headers: { "x-bagu-csrf": token },
  });
  if (res.status === 403 && options?.retryOnCsrf !== false) {
    const err = await parseErrorResponse(res);
    if (
      err.code === "MISSING_CSRF_TOKEN" ||
      err.code === "INVALID_CSRF_TOKEN" ||
      err.code === "EXPIRED_CSRF_TOKEN" ||
      err.code === "MISSING_SESSION"
    ) {
      await ensureCsrfToken(true);
      return apiDelete<T>(url, { retryOnCsrf: false });
    }
    throw err;
  }
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  return (await res.json()) as T;
}
