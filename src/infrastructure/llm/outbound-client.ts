import { readAssistantStream } from "./http-stream";
import { subscriptions, isSubscription } from "@/core/subscriptions";
import { askClaude } from "./claude";
import { askCodex } from "./codex";
import type { PrivacyPolicy } from "@/core/contracts/common";
import {
  isLoopbackHost,
  isValidHttpUrl,
  redactText,
  resolveEffectivePrivacyPolicy,
  sanitizeForLog,
  type RedactionOptions,
} from "@/core/privacy";
import type {
  ChatMessage,
  LlmEndpointConfig,
  LlmProviderKind,
  OutboundCallRequest,
  OutboundCallResult,
} from "./types";

export interface OutboundLlmClientOptions {
  endpoint?: LlmEndpointConfig | null;
  fetchImpl?: typeof fetch;
  logger?: (message: string) => void;
  defaultTimeoutMs?: number;
  redactionOptions?: RedactionOptions;
}

export function loadLlmEndpointFromEnv(
  env: Record<string, string | undefined> = process.env,
): LlmEndpointConfig | null {
  const baseUrl = env.BAGU_LLM_BASE_URL?.trim();
  const model = env.BAGU_LLM_MODEL?.trim();
  if (!baseUrl || !model) {
    return null;
  }

  const rawKind = env.BAGU_LLM_KIND?.trim().toLowerCase();
  const kind: LlmProviderKind =
    rawKind === "local_ollama" || rawKind === "ollama"
      ? "local_ollama"
      : isLoopbackHost(baseUrl) && !env.BAGU_LLM_API_KEY
        ? "local_ollama"
        : "openai_compatible";

  const tokenBudgetRaw = env.BAGU_LLM_TOKEN_BUDGET
    ? Number(env.BAGU_LLM_TOKEN_BUDGET)
    : undefined;
  const timeoutMsRaw = env.BAGU_LLM_TIMEOUT_MS
    ? Number(env.BAGU_LLM_TIMEOUT_MS)
    : undefined;

  return {
    kind,
    baseUrl,
    model,
    apiKey: env.BAGU_LLM_API_KEY?.trim() || undefined,
    optedIn: env.BAGU_LLM_OPTED_IN === "true",
    tokenBudget:
      tokenBudgetRaw && Number.isFinite(tokenBudgetRaw) && tokenBudgetRaw > 0
        ? Math.floor(tokenBudgetRaw)
        : 6000,
    timeoutMs:
      timeoutMsRaw && Number.isFinite(timeoutMsRaw) && timeoutMsRaw > 0
        ? Math.floor(timeoutMsRaw)
        : 30_000,
  };
}

function buildTargetUrl(endpoint: LlmEndpointConfig): string {
  if (isSubscription(endpoint.kind)) return subscriptions[endpoint.kind].baseUrl;
  const trimmed = endpoint.baseUrl.replace(/\/+$/, "");
  if (endpoint.kind === "local_ollama") {
    if (trimmed.endsWith("/api/chat")) return trimmed;
    if (trimmed.endsWith("/v1")) return `${trimmed}/chat/completions`;
    return `${trimmed}/api/chat`;
  }
  if (trimmed.endsWith("/chat/completions")) return trimmed;
  if (trimmed.endsWith("/v1")) return `${trimmed}/chat/completions`;
  return `${trimmed}/v1/chat/completions`;
}

function combineSignals(
  externalSignal: AbortSignal | undefined,
  timeoutMs: number,
): { signal: AbortSignal; cleanup: () => void; didTimeout: () => boolean } {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error("LLM request timed out"));
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason ?? new Error("Request aborted"));
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      onExternalAbort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener("abort", onExternalAbort);
    },
  };
}

function extractResponseContent(
  kind: LlmProviderKind,
  targetUrl: string,
  payload: unknown,
): string | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const obj = payload as Record<string, unknown>;

  if (kind === "local_ollama" && targetUrl.endsWith("/api/chat")) {
    const message = obj.message;
    if (message && typeof message === "object") {
      const content = (message as Record<string, unknown>).content;
      if (typeof content === "string" && content.trim().length > 0) {
        return content;
      }
    }
    if (typeof obj.response === "string" && obj.response.trim().length > 0) {
      return obj.response;
    }
    return null;
  }

  const choices = obj.choices;
  if (Array.isArray(choices) && choices.length > 0) {
    const first = choices[0];
    if (first && typeof first === "object") {
      const message = (first as Record<string, unknown>).message;
      if (message && typeof message === "object") {
        const content = (message as Record<string, unknown>).content;
        if (typeof content === "string" && content.trim().length > 0) {
          return content;
        }
      }
    }
  }
  return null;
}

/**
 * Single outbound HTTP adapter for all Bagu LLM roles (Examiner, Evaluator, Planner).
 *
 * Security invariants (ADR-0006):
 * - Enforces min(workspace, session, source) privacy policy lattice.
 * - In `local_only`, strictly blocks ANY non-loopback host (`127.0.0.1`,
 *   `localhost`, `::1` only) — zero external HTTP requests ever.
 * - Never falls back automatically from local to cloud.
 * - Requires explicit opt-in (`endpoint.optedIn === true`) for remote endpoints.
 * - Fails closed if redaction throws or unredacted secrets/markers remain.
 * - Never logs raw API keys or unredacted user code.
 */
export class OutboundLlmClient {
  private readonly endpoint: LlmEndpointConfig | null;
  private readonly fetchImpl: typeof fetch;
  private readonly logger: (message: string) => void;
  private readonly defaultTimeoutMs: number;
  private readonly redactionOptions?: RedactionOptions;

  constructor(options: OutboundLlmClientOptions = {}) {
    this.endpoint = options.endpoint === undefined ? null : options.endpoint;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.logger = options.logger ?? (() => {});
    this.defaultTimeoutMs = options.defaultTimeoutMs ?? 30_000;
    this.redactionOptions = options.redactionOptions;
  }

  getEndpoint(): LlmEndpointConfig | null {
    return this.endpoint;
  }

  getDestination(): string {
    if (!this.endpoint) {
      return "manual://offline";
    }
    return buildTargetUrl(this.endpoint);
  }

  isLocalEndpoint(): boolean {
    if (!this.endpoint) {
      return true;
    }
    return !isSubscription(this.endpoint.kind) && isLoopbackHost(this.endpoint.baseUrl);
  }

  getTokenBudget(): number {
    return this.endpoint?.tokenBudget ?? 6000;
  }

  resolvePolicy(
    effectivePolicy: PrivacyPolicy,
    workspacePolicy?: PrivacyPolicy,
    sessionPolicy?: PrivacyPolicy | null,
    sourcePolicy?: PrivacyPolicy | null,
  ): PrivacyPolicy {
    const base = resolveEffectivePrivacyPolicy(
      effectivePolicy,
      workspacePolicy,
      sessionPolicy,
    );
    return resolveEffectivePrivacyPolicy(base, sourcePolicy);
  }

  private safeLog(message: string): void {
    this.logger(sanitizeForLog(message));
  }

  async send(request: OutboundCallRequest): Promise<OutboundCallResult> {
    const policy = this.resolvePolicy(
      request.effectivePolicy,
      request.workspacePolicy,
      request.sessionPolicy,
      request.sourcePolicy,
    );
    const destination = this.getDestination();

    if (request.sourceRestricted) {
      return {
        ok: false,
        code: "BLOCKED_BY_POLICY",
        reason: "Source is marked restricted; outbound dispatch blocked.",
        manualFallback: true,
        destination,
      };
    }

    if (request.preview?.blocked) {
      return {
        ok: false,
        code: "BLOCKED_REDACTION_FAILED",
        reason:
          request.preview.blockReason ??
          "Payload blocked by privacy/redaction guard.",
        manualFallback: true,
        destination,
      };
    }

    if (!this.endpoint) {
      return {
        ok: false,
        code: "OFFLINE_NO_ENDPOINT",
        reason:
          "No LLM endpoint is configured; continuing in deterministic offline/manual mode.",
        manualFallback: true,
        destination,
      };
    }

    if (!isValidHttpUrl(this.endpoint.baseUrl)) {
      return {
        ok: false,
        code: "BLOCKED_BY_POLICY",
        reason: "Configured LLM endpoint URL is invalid or uses a disallowed scheme.",
        manualFallback: true,
        destination,
      };
    }

    const endpointIsLocal = this.isLocalEndpoint();

    // Hard boundary: local_only strictly blocks ANY non-loopback host.
    if (policy === "local_only" && !endpointIsLocal) {
      this.safeLog(
        `[llm] blocked non-loopback request for role=${request.role} under policy=local_only`,
      );
      return {
        ok: false,
        code: "BLOCKED_BY_POLICY",
        reason:
          "Privacy policy local_only forbids outbound requests to non-loopback hosts.",
        manualFallback: true,
        destination,
      };
    }

    // Remote providers require explicit opt-in per ADR-0006.
    if (!endpointIsLocal && this.endpoint.optedIn !== true) {
      this.safeLog(
        `[llm] blocked unapproved remote provider for role=${request.role}`,
      );
      return {
        ok: false,
        code: "BLOCKED_NOT_OPTED_IN",
        reason:
          "Remote LLM provider requires explicit user opt-in before outbound dispatch.",
        manualFallback: true,
        destination,
      };
    }

    // Final defense-in-depth fail-closed redaction pass on every outgoing message
    const sanitizedMessages: ChatMessage[] = [];
    for (const message of request.messages) {
      const redacted = redactText(message.content, this.redactionOptions);
      if (!redacted.ok) {
        this.safeLog(
          `[llm] redaction blocked dispatch for role=${request.role}: ${redacted.error}`,
        );
        return {
          ok: false,
          code: "BLOCKED_REDACTION_FAILED",
          reason: redacted.error,
          manualFallback: true,
          destination,
        };
      }
      sanitizedMessages.push({
        role: message.role,
        content: redacted.text,
      });
    }

    if (isSubscription(this.endpoint.kind)) {
      const kind = this.endpoint.kind;
      const ask = kind === "claude" ? askClaude : askCodex;
      const { name, cli } = subscriptions[kind];
      const started = Date.now();
      try {
        const content = await ask(sanitizedMessages, this.endpoint.model, request.signal, request.outputSchema, request.onText);
        return {
          ok: true, content, destination, latencyMs: Date.now() - started,
          model: (kind === "claude" ? "claude-code/" : "codex/") + this.endpoint.model,
        };
      } catch {
        return {
          ok: false, destination, code: "NETWORK_ERROR", manualFallback: true,
          reason: `${name} unavailable. Check ${cli} login, model access and usage limits in Settings.`,
        };
      }
    }

    const targetUrl = buildTargetUrl(this.endpoint);
    const isOllamaNative =
      this.endpoint.kind === "local_ollama" && targetUrl.endsWith("/api/chat");

    const headers: Record<string, string> = {
      "content-type": "application/json",
    };
    if (this.endpoint.apiKey && !isOllamaNative) {
      headers.authorization = `Bearer ${this.endpoint.apiKey}`;
    }

    const body = isOllamaNative
      ? {
          model: this.endpoint.model,
          messages: sanitizedMessages,
          stream: !!request.onText,
          ...(request.jsonMode ? { format: "json" } : {}),
          options: {
            ...(request.temperature !== undefined
              ? { temperature: request.temperature }
              : {}),
          },
        }
      : {
          model: this.endpoint.model,
          messages: sanitizedMessages,
          ...(request.temperature !== undefined
            ? { temperature: request.temperature }
            : {}),
          ...(request.onText ? { stream: true } : {}),
          ...(request.maxTokens !== undefined
            ? { max_tokens: request.maxTokens }
            : {}),
          ...(request.jsonMode
            ? { response_format: { type: "json_object" } }
            : {}),
        };

    const timeoutMs = this.endpoint.timeoutMs ?? this.defaultTimeoutMs;
    const { signal, cleanup, didTimeout } = combineSignals(
      request.signal,
      timeoutMs,
    );
    const startedAt = Date.now();

    try {
      const response = await this.fetchImpl(targetUrl, {
        method: "POST",
        redirect: "error",
        headers,
        body: JSON.stringify(body),
        signal,
      });


      if (!response.ok) {
        this.safeLog(
          `[llm] HTTP ${response.status} from ${targetUrl} for role=${request.role}`,
        );
        return {
          ok: false,
          code: "HTTP_ERROR",
          reason: `LLM endpoint returned HTTP ${response.status}.`,
          manualFallback: true,
          destination,
          httpStatus: response.status,
        };
      }

      const mime = response.headers.get("content-type") ?? "";
      const content = request.onText && response.body && /event-stream|ndjson/.test(mime)
        ? await readAssistantStream(response.body, isOllamaNative, request.onText)
        : extractResponseContent(this.endpoint.kind, targetUrl, await response.json());
      if (!content) {
        this.safeLog(
          `[llm] invalid response shape from ${targetUrl} for role=${request.role}`,
        );
        return {
          ok: false,
          code: "INVALID_RESPONSE",
          reason: "LLM endpoint returned an empty or unrecognized response payload.",
          manualFallback: true,
          destination,
        };
      }

      return {
        ok: true,
        content,
        model: this.endpoint.model,
        destination,
        latencyMs: Date.now() - startedAt,
      };
    } catch (err) {
      if (didTimeout()) {
        this.safeLog(`[llm] timeout after ${timeoutMs}ms for role=${request.role}`);
        return {
          ok: false,
          code: "TIMEOUT",
          reason: `LLM request timed out after ${timeoutMs}ms.`,
          manualFallback: true,
          destination,
        };
      }
      const message =
        err instanceof Error ? err.message : "Unknown network error";
      this.safeLog(`[llm] network failure for role=${request.role}: ${message}`);
      return {
        ok: false,
        code: "NETWORK_ERROR",
        reason: `LLM endpoint unreachable (${sanitizeForLog(message)}).`,
        manualFallback: true,
        destination,
      };
    } finally {
      cleanup();
    }
  }
}
