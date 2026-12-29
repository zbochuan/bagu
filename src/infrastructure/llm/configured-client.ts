import { subscriptions, isSubscription } from "@/core/subscriptions";
import type { ProviderConfig } from "@/core/contracts";
import { isLoopbackHost } from "@/core/privacy";
import { resolveProviderApiKey } from "./api-key-store";
import { OutboundLlmClient } from "./outbound-client";

export function configuredClient(provider?: ProviderConfig, explicitApiKey?: string) {
  if (!provider || !provider.optedIn) return new OutboundLlmClient();
  if (isSubscription(provider.kind)) {
    return new OutboundLlmClient({ endpoint: { ...provider, baseUrl: subscriptions[provider.kind].baseUrl } });
  }
  const local = isLoopbackHost(provider.baseUrl);
  if (!local && (provider.kind === "local_ollama" || !provider.baseUrl.startsWith("https://"))) {
    return new OutboundLlmClient();
  }
  // Never forward a server env secret to a URL chosen in the browser.
  const { apiKey } = resolveProviderApiKey(provider, explicitApiKey);
  return new OutboundLlmClient({ endpoint: { ...provider, apiKey } });
}
