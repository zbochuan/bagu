// @see doc/subsystems/examiner-and-assistant.md
import type { PrivacyPolicy, ProviderConfig } from "@/core/contracts";
import { isLoopbackHost, isValidHttpUrl, sanitizeForLog } from "@/core/privacy";
import { isSubscription, subscriptions } from "@/core/subscriptions";
import { resolveProviderApiKey } from "./api-key-store";
import { OutboundLlmClient } from "./outbound-client";
import { connection as checkSubscriptionConnection } from "./subscription-login";

export type ConnectionAuthStatus =
  | "ok"
  | "not_required"
  | "unauthorized"
  | "missing_cli"
  | "api_key_conflict"
  | "signed_out"
  | "pending"
  | "blocked"
  | "unknown";

export interface ConnectionTestResult {
  ok: boolean;
  reachable: boolean;
  authStatus: ConnectionAuthStatus;
  latencyMs: number;
  model: string;
  destination: string;
  apiKeySource: "explicit" | "stored" | "env" | "none" | "subscription";
  httpStatus?: number;
  code?: string;
  message: string;
}

function safeDestination(raw: string): string {
  try {
    const parsed = new URL(raw);
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
  } catch {
    return "invalid-url";
  }
}

export async function testProviderConnection(
  input: {
    provider: ProviderConfig;
    privacyPolicy?: PrivacyPolicy;
    apiKey?: string;
    timeoutMs?: number;
  },
  deps: {
    fetchImpl?: typeof fetch;
    checkSubscription?: typeof checkSubscriptionConnection;
    secretsFilePath?: string;
  } = {},
): Promise<ConnectionTestResult> {
  const { provider } = input;
  const startedAt = Date.now();
  const effectivePolicy: PrivacyPolicy =
    input.privacyPolicy ?? (provider.kind === "local_ollama" ? "local_only" : "cloud_minimal");

  if (isSubscription(provider.kind)) {
    const checker = deps.checkSubscription ?? checkSubscriptionConnection;
    const statusResult = await checker(provider.kind);
    const latencyMs = Date.now() - startedAt;
    const info = subscriptions[provider.kind];
    const dest = info.baseUrl;

    if (statusResult.status === "connected") {
      if (effectivePolicy === "local_only") {
        return {
          ok: false,
          reachable: true,
          authStatus: "blocked",
          latencyMs,
          model: provider.model,
          destination: dest,
          apiKeySource: "subscription",
          code: "BLOCKED_BY_POLICY",
          message: `${info.cli} is signed in, but privacy policy is set to On this device. Choose Current answer or With conversation to enable sharing.`,
        };
      }
      return {
        ok: true,
        reachable: true,
        authStatus: "ok",
        latencyMs,
        model: provider.model,
        destination: dest,
        apiKeySource: "subscription",
        message: `Connected to ${info.name} via ${info.cli} (${latencyMs}ms).`,
      };
    }

    const authMap: Record<typeof statusResult.status, { authStatus: ConnectionAuthStatus; message: string }> = {
      missing: { authStatus: "missing_cli", message: `${info.cli} is not installed. Set ${info.bin} or install ${info.cli}.` },
      api_key: { authStatus: "api_key_conflict", message: `${info.cli} is using an API key instead of a ${info.name} subscription.` },
      signed_out: { authStatus: "signed_out", message: `${info.cli} is signed out. Click Sign in with ${info.name} above.` },
      pending: { authStatus: "pending", message: `Waiting for ${info.cli} browser sign-in to complete.` },
      failed: { authStatus: "unknown", message: `${info.cli} sign-in check failed.` },
    };
    const mapped = authMap[statusResult.status];
    return {
      ok: false,
      reachable: statusResult.status !== "missing",
      authStatus: mapped.authStatus,
      latencyMs,
      model: provider.model,
      destination: dest,
      apiKeySource: "subscription",
      message: mapped.message,
    };
  }

  if (!isValidHttpUrl(provider.baseUrl)) {
    return {
      ok: false,
      reachable: false,
      authStatus: "blocked",
      latencyMs: 0,
      model: provider.model,
      destination: safeDestination(provider.baseUrl),
      apiKeySource: "none",
      code: "BLOCKED_BY_POLICY",
      message: "Invalid endpoint URL. Use http:// for loopback Ollama or https:// for remote providers.",
    };
  }

  const local = isLoopbackHost(provider.baseUrl);
  if (!local && provider.kind === "local_ollama") {
    return {
      ok: false,
      reachable: false,
      authStatus: "blocked",
      latencyMs: 0,
      model: provider.model,
      destination: safeDestination(provider.baseUrl),
      apiKeySource: "none",
      code: "BLOCKED_BY_POLICY",
      message: "Local Ollama provider must point to a loopback address (127.0.0.1, localhost, or ::1).",
    };
  }

  if (!local && !provider.baseUrl.startsWith("https://")) {
    return {
      ok: false,
      reachable: false,
      authStatus: "blocked",
      latencyMs: 0,
      model: provider.model,
      destination: safeDestination(provider.baseUrl),
      apiKeySource: "none",
      code: "BLOCKED_BY_POLICY",
      message: "Remote cloud endpoints must use HTTPS.",
    };
  }

  if (!local && effectivePolicy === "local_only") {
    return {
      ok: false,
      reachable: false,
      authStatus: "blocked",
      latencyMs: 0,
      model: provider.model,
      destination: safeDestination(provider.baseUrl),
      apiKeySource: "none",
      code: "BLOCKED_BY_POLICY",
      message: "Blocked by local_only privacy policy. Switch sharing to Current answer or With conversation to test a remote endpoint.",
    };
  }

  if (!local && !provider.optedIn) {
    return {
      ok: false,
      reachable: false,
      authStatus: "blocked",
      latencyMs: 0,
      model: provider.model,
      destination: safeDestination(provider.baseUrl),
      apiKeySource: "none",
      code: "BLOCKED_NOT_OPTED_IN",
      message: "Confirm outbound consent before testing a remote endpoint.",
    };
  }

  const { apiKey, source: apiKeySource } = resolveProviderApiKey(
    provider,
    input.apiKey,
    deps.secretsFilePath,
  );

  const client = new OutboundLlmClient({
    endpoint: {
      kind: provider.kind,
      baseUrl: provider.baseUrl,
      model: provider.model,
      apiKey,
      optedIn: provider.optedIn,
      tokenBudget: provider.tokenBudget,
      timeoutMs: input.timeoutMs ?? 10_000,
    },
    fetchImpl: deps.fetchImpl,
  });

  const result = await client.send({
    role: "examiner",
    effectivePolicy: local ? "local_only" : effectivePolicy,
    messages: [{ role: "user", content: "Reply with OK." }],
    maxTokens: 8,
    temperature: 0,
  });
  const latencyMs = Date.now() - startedAt;
  const destination = safeDestination(client.getDestination());

  if (result.ok) {
    return {
      ok: true,
      reachable: true,
      authStatus: local && apiKeySource === "none" ? "not_required" : "ok",
      latencyMs: result.latencyMs ?? latencyMs,
      model: result.model,
      destination,
      apiKeySource,
      message: `Connected to ${provider.model} (${result.latencyMs ?? latencyMs}ms).`,
    };
  }

  if (result.code === "HTTP_ERROR") {
    const isAuthFailure = result.httpStatus === 401 || result.httpStatus === 403;
    return {
      ok: false,
      reachable: true,
      authStatus: isAuthFailure ? "unauthorized" : "unknown",
      latencyMs,
      model: provider.model,
      destination,
      apiKeySource,
      httpStatus: result.httpStatus,
      code: result.code,
      message: isAuthFailure
        ? `Authentication failed (HTTP ${result.httpStatus}). Check your API key.`
        : sanitizeForLog(result.reason),
    };
  }

  return {
    ok: false,
    reachable: false,
    authStatus: result.code.startsWith("BLOCKED_") ? "blocked" : "unknown",
    latencyMs,
    model: provider.model,
    destination,
    apiKeySource,
    code: result.code,
    message: sanitizeForLog(result.reason),
  };
}
