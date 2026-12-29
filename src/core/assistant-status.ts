// @see doc/subsystems/examiner-and-assistant.md
import type { AppSettingsRecord, PrivacyPolicy, ProviderConfig } from "./contracts";
import { isSubscription } from "./subscriptions";

export type AssistantMode = "online" | "offline";

export interface AssistantStatus {
  mode: AssistantMode;
  activeProviderId: string | null;
  providerName: string | null;
  kind: ProviderConfig["kind"] | null;
  model: string | null;
  privacyPolicy: PrivacyPolicy;
  reason: string | null;
}

export function isLoopbackUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    return host === "127.0.0.1" || host === "localhost" || host === "::1" || host === "[::1]";
  } catch {
    return false;
  }
}

export function resolveAssistantStatus(
  settings: Pick<AppSettingsRecord, "activeProviderId" | "providers" | "privacyPolicy">,
): AssistantStatus {
  const base = {
    activeProviderId: settings.activeProviderId,
    providerName: null,
    kind: null,
    model: null,
    privacyPolicy: settings.privacyPolicy,
  };

  if (!settings.activeProviderId) {
    return {
      ...base,
      mode: "offline",
      reason: "No model configured. Using offline hints and manual debrief.",
    };
  }

  const active = settings.providers.find((p) => p.providerId === settings.activeProviderId);
  if (!active) {
    return {
      ...base,
      mode: "offline",
      reason: "Active provider was removed. Using offline mode.",
    };
  }

  const withProvider = {
    ...base,
    providerName: active.displayName,
    kind: active.kind,
    model: active.model,
  };

  if (!active.optedIn) {
    return {
      ...withProvider,
      mode: "offline",
      reason: "Provider is not enabled yet. Save Settings to confirm consent.",
    };
  }

  if (isSubscription(active.kind)) {
    if (settings.privacyPolicy === "local_only") {
      return {
        ...withProvider,
        mode: "offline",
        reason: "Local-only privacy blocks subscription providers.",
      };
    }
    return { ...withProvider, mode: "online", reason: null };
  }

  const local = isLoopbackUrl(active.baseUrl);
  if (!local && active.kind === "local_ollama") {
    return {
      ...withProvider,
      mode: "offline",
      reason: "Ollama provider must use a loopback URL.",
    };
  }

  if (!local && !active.baseUrl.startsWith("https://")) {
    return {
      ...withProvider,
      mode: "offline",
      reason: "Remote endpoints require HTTPS.",
    };
  }

  if (!local && settings.privacyPolicy === "local_only") {
    return {
      ...withProvider,
      mode: "offline",
      reason: "Local-only privacy blocks remote cloud endpoints.",
    };
  }

  return { ...withProvider, mode: "online", reason: null };
}

export interface ProviderAuthInfo {
  hasApiKey: boolean;
  source: "stored" | "env" | "none";
}

export type SettingsApiResponse = AppSettingsRecord & {
  providerAuth?: Record<string, ProviderAuthInfo>;
  assistantStatus?: AssistantStatus;
};
