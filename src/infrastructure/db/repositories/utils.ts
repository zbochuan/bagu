import type { BaguDb } from "../client";

export type DbExecutor =
  | BaguDb
  | Parameters<Parameters<BaguDb["transaction"]>[0]>[0];

export function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function safeStringArray(raw: string | null | undefined): string[] {
  const parsed = parseJson<unknown>(raw, []);
  return Array.isArray(parsed)
    ? parsed.filter((x): x is string => typeof x === "string")
    : [];
}
