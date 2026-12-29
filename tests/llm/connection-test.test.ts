import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveAssistantStatus } from "@/core/assistant-status";
import {
  deleteStoredApiKey,
  getProviderAuthMap,
  getStoredApiKey,
  pruneProviderSecrets,
  resolveProviderApiKey,
  setStoredApiKey,
  testProviderConnection,
} from "@/infrastructure/llm";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("api-key-store", () => {
  it("stores keys with 0600 permissions, binds to normalized baseUrl, and prunes stale entries", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "bagu-secrets-"));
    const secretsFile = path.join(dir, "llm-secrets.json");
    try {
      setStoredApiKey("cloud-1", "https://api.example.com/v1/", "sk-secret-abc", secretsFile);
      const info = await stat(secretsFile);
      expect(info.mode & 0o777).toBe(0o600);

      expect(getStoredApiKey("cloud-1", "https://api.example.com/v1", secretsFile)).toBe("sk-secret-abc");
      // Different URL must never receive the stored key
      expect(getStoredApiKey("cloud-1", "https://attacker.example/v1", secretsFile)).toBeUndefined();

      vi.stubEnv("BAGU_LLM_BASE_URL", "https://env.example.com/v1/");
      vi.stubEnv("BAGU_LLM_API_KEY", "sk-env-xyz");

      expect(
        resolveProviderApiKey(
          { providerId: "cloud-1", baseUrl: "https://api.example.com/v1" },
          "sk-explicit-1",
          secretsFile,
        ),
      ).toEqual({ apiKey: "sk-explicit-1", source: "explicit" });

      expect(
        resolveProviderApiKey(
          { providerId: "cloud-1", baseUrl: "https://api.example.com/v1" },
          undefined,
          secretsFile,
        ),
      ).toEqual({ apiKey: "sk-secret-abc", source: "stored" });

      expect(
        resolveProviderApiKey(
          { providerId: "env-1", baseUrl: "https://env.example.com/v1" },
          undefined,
          secretsFile,
        ),
      ).toEqual({ apiKey: "sk-env-xyz", source: "env" });

      expect(
        resolveProviderApiKey(
          { providerId: "other", baseUrl: "https://attacker.example/v1" },
          undefined,
          secretsFile,
        ),
      ).toEqual({ source: "none" });

      const authMap = getProviderAuthMap(
        [
          {
            providerId: "cloud-1",
            displayName: "Cloud 1",
            kind: "openai_compatible",
            baseUrl: "https://api.example.com/v1",
            model: "gpt-4o-mini",
            optedIn: true,
            optedInAt: null,
            tokenBudget: 6000,
          },
          {
            providerId: "env-1",
            displayName: "Env 1",
            kind: "openai_compatible",
            baseUrl: "https://env.example.com/v1",
            model: "gpt-4o-mini",
            optedIn: true,
            optedInAt: null,
            tokenBudget: 6000,
          },
        ],
        secretsFile,
      );
      expect(authMap["cloud-1"]).toEqual({ hasApiKey: true, source: "stored" });
      expect(authMap["env-1"]).toEqual({ hasApiKey: true, source: "env" });
      expect(JSON.stringify(authMap)).not.toContain("sk-secret-abc");
      expect(JSON.stringify(authMap)).not.toContain("sk-env-xyz");

      // Changing baseUrl prunes the stored key
      pruneProviderSecrets(
        [
          {
            providerId: "cloud-1",
            displayName: "Cloud 1",
            kind: "openai_compatible",
            baseUrl: "https://different.example.com/v1",
            model: "gpt-4o-mini",
            optedIn: true,
            optedInAt: null,
            tokenBudget: 6000,
          },
        ],
        secretsFile,
      );
      expect(getStoredApiKey("cloud-1", "https://api.example.com/v1", secretsFile)).toBeUndefined();

      setStoredApiKey("cloud-2", "https://api.example.com/v1", "sk-temp", secretsFile);
      deleteStoredApiKey("cloud-2", secretsFile);
      expect(getStoredApiKey("cloud-2", "https://api.example.com/v1", secretsFile)).toBeUndefined();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("testProviderConnection", () => {
  const cloudProvider = {
    providerId: "cloud-1",
    displayName: "Cloud",
    kind: "openai_compatible" as const,
    baseUrl: "https://api.example.com/v1",
    model: "gpt-4o-mini",
    optedIn: true,
    optedInAt: "2026-12-29T00:00:00.000Z",
    tokenBudget: 6000,
  };

  it("tests loopback Ollama without an API key", async () => {
    const mockFetch: typeof fetch = vi.fn(async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: "OK" } }] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const result = await testProviderConnection(
      {
        provider: {
          providerId: "ollama",
          displayName: "Local Ollama",
          kind: "local_ollama",
          baseUrl: "http://127.0.0.1:11434/v1",
          model: "qwen2.5-coder:7b",
          optedIn: true,
          optedInAt: null,
          tokenBudget: 6000,
        },
        privacyPolicy: "local_only",
      },
      { fetchImpl: mockFetch, secretsFilePath: "/nonexistent/secrets.json" },
    );
    expect(result).toMatchObject({
      ok: true,
      reachable: true,
      authStatus: "not_required",
      model: "qwen2.5-coder:7b",
      apiKeySource: "none",
    });
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it("blocks remote endpoints under local_only, without consent, or over HTTP", async () => {
    const mockFetch = vi.fn();

    const blockedPolicy = await testProviderConnection(
      { provider: cloudProvider, privacyPolicy: "local_only" },
      { fetchImpl: mockFetch },
    );
    expect(blockedPolicy).toMatchObject({
      ok: false,
      reachable: false,
      authStatus: "blocked",
      code: "BLOCKED_BY_POLICY",
    });

    const blockedConsent = await testProviderConnection(
      { provider: { ...cloudProvider, optedIn: false }, privacyPolicy: "cloud_minimal" },
      { fetchImpl: mockFetch },
    );
    expect(blockedConsent).toMatchObject({
      ok: false,
      reachable: false,
      authStatus: "blocked",
      code: "BLOCKED_NOT_OPTED_IN",
    });

    const blockedHttp = await testProviderConnection(
      { provider: { ...cloudProvider, baseUrl: "http://api.example.com/v1" }, privacyPolicy: "cloud_minimal" },
      { fetchImpl: mockFetch },
    );
    expect(blockedHttp).toMatchObject({ ok: false, reachable: false, authStatus: "blocked" });
    expect(mockFetch).toHaveBeenCalledTimes(0);
  });

  it("reports HTTP 401 auth failure and 200 success without leaking API keys", async () => {
    const secret = "sk-never-leak-this-key-123456";
    const unauthorizedFetch: typeof fetch = vi.fn(async () =>
      new Response("Unauthorized", { status: 401 }),
    );
    const failed = await testProviderConnection(
      { provider: cloudProvider, privacyPolicy: "cloud_minimal", apiKey: secret },
      { fetchImpl: unauthorizedFetch, secretsFilePath: "/nonexistent/secrets.json" },
    );
    expect(failed).toMatchObject({
      ok: false,
      reachable: true,
      authStatus: "unauthorized",
      httpStatus: 401,
      apiKeySource: "explicit",
    });
    expect(JSON.stringify(failed)).not.toContain(secret);

    const okFetch: typeof fetch = vi.fn(async (_url, init) => {
      const headers = init?.headers as Record<string, string>;
      expect(headers.authorization).toBe(`Bearer ${secret}`);
      return new Response(JSON.stringify({ choices: [{ message: { content: "OK" } }] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    const ok = await testProviderConnection(
      { provider: cloudProvider, privacyPolicy: "cloud_minimal", apiKey: secret },
      { fetchImpl: okFetch, secretsFilePath: "/nonexistent/secrets.json" },
    );
    expect(ok).toMatchObject({
      ok: true,
      reachable: true,
      authStatus: "ok",
      apiKeySource: "explicit",
    });
    expect(JSON.stringify(ok)).not.toContain(secret);
  });

  it("checks subscription connection status and respects local_only", async () => {
    const subProvider = {
      providerId: "chatgpt",
      displayName: "ChatGPT subscription",
      kind: "chatgpt" as const,
      baseUrl: "https://chatgpt.com",
      model: "default",
      optedIn: true,
      optedInAt: null,
      tokenBudget: 6000,
    };

    const blocked = await testProviderConnection(
      { provider: subProvider, privacyPolicy: "local_only" },
      { checkSubscription: async () => ({ status: "connected" }) },
    );
    expect(blocked).toMatchObject({ ok: false, reachable: true, authStatus: "blocked" });

    const connected = await testProviderConnection(
      { provider: subProvider, privacyPolicy: "cloud_minimal" },
      { checkSubscription: async () => ({ status: "connected" }) },
    );
    expect(connected).toMatchObject({ ok: true, reachable: true, authStatus: "ok" });

    const missing = await testProviderConnection(
      { provider: subProvider, privacyPolicy: "cloud_minimal" },
      { checkSubscription: async () => ({ status: "missing" }) },
    );
    expect(missing).toMatchObject({ ok: false, reachable: false, authStatus: "missing_cli" });
  });
});

describe("resolveAssistantStatus", () => {
  it("distinguishes online usable providers from offline/unconsented/blocked ones", () => {
    expect(
      resolveAssistantStatus({ activeProviderId: null, providers: [], privacyPolicy: "local_only" }).mode,
    ).toBe("offline");

    const ollama = {
      providerId: "ollama",
      displayName: "Ollama",
      kind: "local_ollama" as const,
      baseUrl: "http://127.0.0.1:11434/v1",
      model: "qwen2.5-coder:7b",
      optedIn: true,
      optedInAt: null,
      tokenBudget: 6000,
    };
    expect(
      resolveAssistantStatus({ activeProviderId: "ollama", providers: [ollama], privacyPolicy: "local_only" }),
    ).toMatchObject({ mode: "online", model: "qwen2.5-coder:7b" });

    const cloud = {
      providerId: "cloud",
      displayName: "Cloud",
      kind: "openai_compatible" as const,
      baseUrl: "https://api.openai.com/v1",
      model: "gpt-4o-mini",
      optedIn: false,
      optedInAt: null,
      tokenBudget: 6000,
    };
    expect(
      resolveAssistantStatus({ activeProviderId: "cloud", providers: [cloud], privacyPolicy: "cloud_minimal" }).mode,
    ).toBe("offline");
    expect(
      resolveAssistantStatus({
        activeProviderId: "cloud",
        providers: [{ ...cloud, optedIn: true }],
        privacyPolicy: "local_only",
      }).mode,
    ).toBe("offline");
    expect(
      resolveAssistantStatus({
        activeProviderId: "cloud",
        providers: [{ ...cloud, optedIn: true }],
        privacyPolicy: "cloud_minimal",
      }),
    ).toMatchObject({ mode: "online", model: "gpt-4o-mini" });
  });
});
