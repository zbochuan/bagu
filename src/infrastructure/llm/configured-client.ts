import { subscriptions, isSubscription } from "@/core/subscriptions";
import type { ProviderConfig } from "@/core/contracts";
import { isLoopbackHost } from "@/core/privacy";
import { OutboundLlmClient } from "./outbound-client";

export function configuredClient(provider?: ProviderConfig) {
  if (!provider || !provider.optedIn) return new OutboundLlmClient();
  if (isSubscription(provider.kind)) {
    return new OutboundLlmClient({ endpoint: { ...provider, baseUrl: subscriptions[provider.kind].baseUrl } });
  }
  const local = isLoopbackHost(provider.baseUrl);
  if (!local && (provider.kind === "local_ollama" || !provider.baseUrl.startsWith("https://"))) {
    return new OutboundLlmClient();
  }
  // Never forward a server secret to a URL chosen in the browser.
  const apiKey = provider.baseUrl === process.env.BAGU_LLM_BASE_URL
    ? process.env.BAGU_LLM_API_KEY : undefined;
  return new OutboundLlmClient({ endpoint: { ...provider, apiKey } });
}
