// @see doc/subsystems/examiner-and-assistant.md
import fs from "node:fs";
import path from "node:path";
import type { ProviderConfig } from "@/core/contracts";
import type { ProviderAuthInfo } from "@/core/assistant-status";

interface StoredKeyEntry {
  baseUrl: string;
  apiKey: string;
}

type SecretStoreMap = Record<string, StoredKeyEntry>;

export function normalizeBaseUrl(rawUrl: string): string {
  return rawUrl.trim().replace(/\/+$/, "");
}

function defaultSecretsPath(): string {
  const dbPath =
    process.env.BAGU_DB_PATH && process.env.BAGU_DB_PATH !== ":memory:"
      ? process.env.BAGU_DB_PATH
      : path.join(process.cwd(), "data", "bagu.db");
  const baseDir = dbPath.startsWith("file:")
    ? path.dirname(path.resolve(dbPath.slice("file:".length)))
    : path.dirname(path.resolve(dbPath));
  return path.join(baseDir, "llm-secrets.json");
}

function readStore(filePath: string): SecretStoreMap {
  try {
    if (!fs.existsSync(filePath)) return {};
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: SecretStoreMap = {};
    for (const [id, value] of Object.entries(parsed)) {
      if (
        value &&
        typeof value === "object" &&
        typeof (value as StoredKeyEntry).baseUrl === "string" &&
        typeof (value as StoredKeyEntry).apiKey === "string" &&
        (value as StoredKeyEntry).apiKey.trim().length > 0
      ) {
        out[id] = {
          baseUrl: normalizeBaseUrl((value as StoredKeyEntry).baseUrl),
          apiKey: (value as StoredKeyEntry).apiKey.trim(),
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeStore(filePath: string, data: SecretStoreMap): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmpPath = `${filePath}.tmp-${process.pid}`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: "utf8", mode: 0o600 });
  fs.chmodSync(tmpPath, 0o600);
  fs.renameSync(tmpPath, filePath);
}

export function getStoredApiKey(
  providerId: string,
  baseUrl: string,
  filePath = defaultSecretsPath(),
): string | undefined {
  const entry = readStore(filePath)[providerId];
  if (!entry) return undefined;
  if (entry.baseUrl !== normalizeBaseUrl(baseUrl)) return undefined;
  return entry.apiKey;
}

export function setStoredApiKey(
  providerId: string,
  baseUrl: string,
  apiKey: string,
  filePath = defaultSecretsPath(),
): void {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    deleteStoredApiKey(providerId, filePath);
    return;
  }
  const store = readStore(filePath);
  store[providerId] = {
    baseUrl: normalizeBaseUrl(baseUrl),
    apiKey: trimmed,
  };
  writeStore(filePath, store);
}

export function deleteStoredApiKey(
  providerId: string,
  filePath = defaultSecretsPath(),
): void {
  const store = readStore(filePath);
  if (!(providerId in store)) return;
  delete store[providerId];
  if (Object.keys(store).length === 0) {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    return;
  }
  writeStore(filePath, store);
}

export function pruneProviderSecrets(
  providers: ProviderConfig[],
  filePath = defaultSecretsPath(),
): void {
  const store = readStore(filePath);
  const byId = new Map(providers.map((p) => [p.providerId, normalizeBaseUrl(p.baseUrl)]));
  let changed = false;
  for (const [id, entry] of Object.entries(store)) {
    const currentUrl = byId.get(id);
    if (!currentUrl || currentUrl !== entry.baseUrl) {
      delete store[id];
      changed = true;
    }
  }
  if (!changed) return;
  if (Object.keys(store).length === 0) {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    return;
  }
  writeStore(filePath, store);
}

export function resolveProviderApiKey(
  provider: Pick<ProviderConfig, "providerId" | "baseUrl">,
  explicitKey?: string,
  filePath = defaultSecretsPath(),
): { apiKey?: string; source: "explicit" | "stored" | "env" | "none" } {
  const trimmedExplicit = explicitKey?.trim();
  if (trimmedExplicit) {
    return { apiKey: trimmedExplicit, source: "explicit" };
  }
  const stored = getStoredApiKey(provider.providerId, provider.baseUrl, filePath);
  if (stored) {
    return { apiKey: stored, source: "stored" };
  }
  const envUrl = process.env.BAGU_LLM_BASE_URL;
  const envKey = process.env.BAGU_LLM_API_KEY?.trim();
  if (envUrl && envKey && normalizeBaseUrl(provider.baseUrl) === normalizeBaseUrl(envUrl)) {
    return { apiKey: envKey, source: "env" };
  }
  return { source: "none" };
}

export function getProviderAuthMap(
  providers: ProviderConfig[],
  filePath = defaultSecretsPath(),
): Record<string, ProviderAuthInfo> {
  const out: Record<string, ProviderAuthInfo> = {};
  for (const provider of providers) {
    const resolved = resolveProviderApiKey(provider, undefined, filePath);
    out[provider.providerId] = {
      hasApiKey: resolved.source !== "none",
      source: resolved.source === "stored" || resolved.source === "env" ? resolved.source : "none",
    };
  }
  return out;
}
