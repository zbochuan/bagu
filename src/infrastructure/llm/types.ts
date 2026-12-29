import type { LlmRole, PrivacyPolicy } from "@/core/contracts/common";
import type { PayloadPreview } from "@/core/contracts/llm";

export type LlmProviderKind = "local_ollama" | "openai_compatible" | "chatgpt" | "claude";

export interface LlmEndpointConfig {
  kind: LlmProviderKind;
  baseUrl: string;
  model: string;
  apiKey?: string;
  /** Explicit user opt-in required for non-loopback cloud endpoints. */
  optedIn?: boolean;
  tokenBudget?: number;
  timeoutMs?: number;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface OutboundCallRequest {
  role: LlmRole;
  effectivePolicy: PrivacyPolicy;
  workspacePolicy?: PrivacyPolicy;
  sessionPolicy?: PrivacyPolicy | null;
  sourcePolicy?: PrivacyPolicy | null;
  sourceRestricted?: boolean;
  messages: ChatMessage[];
  preview?: PayloadPreview;
  jsonMode?: boolean;
  outputSchema?: object;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  onText?: (delta: string) => void;
}

export type OutboundFailureCode =
  | "OFFLINE_NO_ENDPOINT"
  | "BLOCKED_BY_POLICY"
  | "BLOCKED_NOT_OPTED_IN"
  | "BLOCKED_REDACTION_FAILED"
  | "NETWORK_ERROR"
  | "HTTP_ERROR"
  | "TIMEOUT"
  | "INVALID_RESPONSE";

export type OutboundCallResult =
  | {
      ok: true;
      content: string;
      model: string;
      destination: string;
      latencyMs: number;
    }
  | {
      ok: false;
      code: OutboundFailureCode;
      reason: string;
      manualFallback: true;
      destination: string;
      httpStatus?: number;
    };
