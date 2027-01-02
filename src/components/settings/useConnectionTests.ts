"use client";
// @see doc/subsystems/web-arenas.md

import { useLayoutEffect, useState } from "react";
import type { AppSettingsRecord, PrivacyPolicy, ProviderConfig } from "@/core/contracts";
import { apiPost } from "@/components/lib/api-client";
import type { ConnectionTestResultView } from "./CustomProvidersPanel";

interface Check {
  provider: ProviderConfig;
  policy: PrivacyPolicy;
  result?: ConnectionTestResultView;
}

export function useConnectionTests(settings: AppSettingsRecord | null) {
  const [checks, setChecks] = useState(() => new Map<string, Check>());
  const providers = settings?.providers;
  const policy = settings?.privacyPolicy;

  // Edits replace the provider object. Drop affected checks before the next paint,
  // including when a provider disappears or saved settings are restored.
  useLayoutEffect(() => {
    setChecks(current => {
      if (!current.size) return current;
      const next = new Map(current);
      for (const [id, check] of current) {
        if (check.policy !== policy || !providers?.includes(check.provider)) next.delete(id);
      }
      return next.size === current.size ? current : next;
    });
  }, [providers, policy]);

  function invalidate(id: string) {
    setChecks(current => {
      if (!current.has(id)) return current;
      const next = new Map(current);
      next.delete(id);
      return next;
    });
  }

  async function run(provider: ProviderConfig, draftKey?: string) {
    if (!policy) return;
    const id = provider.providerId;
    const check: Check = { provider, policy };
    setChecks(current => new Map(current).set(id, check));
    let result: ConnectionTestResultView;
    try {
      const apiKey = draftKey?.trim();
      result = await apiPost<ConnectionTestResultView>("/api/settings/test", {
        provider, privacyPolicy: policy, ...(apiKey ? { apiKey } : {}),
      });
    } catch (err) {
      result = {
        ok: false, reachable: false, authStatus: "unknown", latencyMs: 0,
        model: provider.model, destination: provider.baseUrl, apiKeySource: "none",
        message: err instanceof Error ? err.message : "Connection test failed",
      };
    }
    // A previous request may finish after an edit or a retry of the same configuration.
    setChecks(current => current.get(id) === check
      ? new Map(current).set(id, { ...check, result }) : current);
  }

  const testingIds = new Set<string>();
  const testResults = new Map<string, ConnectionTestResultView>();
  for (const [id, check] of checks) {
    if (check.result) testResults.set(id, check.result);
    else testingIds.add(id);
  }
  return { testingIds, testResults, run, invalidate };
}
