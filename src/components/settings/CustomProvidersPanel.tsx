"use client";

import React from "react";
import { CheckCircle2, KeyRound, Loader2, PlugZap, Plus, Trash2, XCircle } from "lucide-react";
import type { PrivacyPolicy, ProviderConfig } from "@/core/contracts";
import type { ProviderAuthInfo } from "@/core/assistant-status";
import { isSubscription } from "@/core/subscriptions";

export interface ConnectionTestResultView {
  ok: boolean;
  reachable: boolean;
  authStatus: string;
  latencyMs: number;
  model: string;
  destination: string;
  apiKeySource: string;
  httpStatus?: number;
  message: string;
}

function isLocalUrl(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return host === "127.0.0.1" || host === "localhost" || host === "::1" || host === "[::1]";
  } catch {
    return false;
  }
}

export function CustomProvidersPanel({
  providers,
  activeProviderId,
  privacyPolicy,
  providerAuth,
  apiKeyDrafts,
  clearedKeys,
  testingIds,
  testResults,
  onAdd,
  onSelect,
  onUpdate,
  onRemove,
  onApiKeyDraft,
  onClearStoredKey,
  onTest,
}: {
  providers: ProviderConfig[];
  activeProviderId: string | null;
  privacyPolicy: PrivacyPolicy;
  providerAuth: Record<string, ProviderAuthInfo>;
  apiKeyDrafts: Record<string, string>;
  clearedKeys: Record<string, boolean>;
  testingIds: ReadonlySet<string>;
  testResults: ReadonlyMap<string, ConnectionTestResultView>;
  onAdd: (kind: ProviderConfig["kind"]) => void;
  onSelect: (provider: ProviderConfig) => void;
  onUpdate: (id: string, patch: Partial<ProviderConfig>) => void;
  onRemove: (id: string) => void;
  onApiKeyDraft: (id: string, value: string) => void;
  onClearStoredKey: (id: string) => void;
  onTest: (provider: ProviderConfig) => void;
}) {
  const panelId = React.useId();
  const customProviders = providers.filter((p) => !isSubscription(p.kind));

  return (
    <details className="space-y-3" open={customProviders.some((p) => p.providerId === activeProviderId)}>
      <summary className="cursor-pointer text-xs text-fg-secondary">
        Advanced · Ollama and custom providers
      </summary>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-fg-primary">Custom providers</h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onAdd("local_ollama")}
            className="inline-flex items-center gap-1 rounded border border-border-strong bg-elevated px-2.5 py-1 text-xs text-fg-primary hover:bg-hover"
          >
            <Plus className="h-3 w-3" /> Local Ollama
          </button>
          <button
            type="button"
            onClick={() => onAdd("openai_compatible")}
            className="inline-flex items-center gap-1 rounded border border-border-strong bg-elevated px-2.5 py-1 text-xs text-fg-primary hover:bg-hover"
          >
            <Plus className="h-3 w-3" /> Cloud Endpoint
          </button>
        </div>
      </div>

      {customProviders.length === 0 ? (
        <p className="text-xs text-fg-muted rounded-lg border border-border-subtle bg-canvas p-4">
          Ollama runs locally. Cloud providers require HTTPS and explicit consent. API keys entered here are stored locally in{" "}
          <span className="font-mono">data/llm-secrets.json</span> (mode 0600) and are never exported or logged.
        </p>
      ) : (
        <div className="space-y-3">
          {customProviders.map((p, index) => {
            const fieldPrefix = `${panelId}-provider-${index}`;
            const auth = providerAuth[p.providerId];
            const isCleared = Boolean(clearedKeys[p.providerId]);
            const draftKey = apiKeyDrafts[p.providerId] ?? "";
            const hasSavedKey = Boolean(auth?.hasApiKey) && !isCleared;
            const local = isLocalUrl(p.baseUrl);
            const testResult = testResults.get(p.providerId);
            const testing = testingIds.has(p.providerId);

            return (
              <div
                key={p.providerId}
                role="group"
                aria-label={p.displayName}
                className="rounded-lg border border-border-subtle bg-canvas p-3.5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-fg-primary">
                    <input
                      type="radio"
                      name="activeProvider"
                      checked={activeProviderId === p.providerId}
                      onChange={() => onSelect(p)}
                    />
                    {p.displayName}
                    <span className="font-mono text-xs text-fg-muted">({p.kind})</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={testing || isCleared}
                      onClick={() => onTest(p)}
                      className="inline-flex items-center gap-1 rounded border border-border-strong bg-elevated px-2 py-1 text-xs font-medium text-fg-primary hover:bg-hover disabled:opacity-50"
                    >
                      {testing ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <PlugZap className="h-3 w-3 text-accent-cyan" />
                      )}
                      Test Connection
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(p.providerId)}
                      className="text-fg-muted hover:text-fail"
                      title="Remove provider"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor={`${fieldPrefix}-url`} className="block font-mono text-xs text-fg-muted mb-1">
                      Base URL
                    </label>
                    <input
                      id={`${fieldPrefix}-url`}
                      type="text"
                      value={p.baseUrl}
                      onChange={(e) => onUpdate(p.providerId, { baseUrl: e.target.value })}
                      className="w-full rounded border border-border-subtle bg-surface px-2.5 py-1.5 font-mono text-xs text-fg-primary focus:border-accent-focus focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor={`${fieldPrefix}-model`} className="block font-mono text-xs text-fg-muted mb-1">
                      Model ID
                    </label>
                    <input
                      id={`${fieldPrefix}-model`}
                      type="text"
                      value={p.model}
                      onChange={(e) => onUpdate(p.providerId, { model: e.target.value })}
                      className="w-full rounded border border-border-subtle bg-surface px-2.5 py-1.5 font-mono text-xs text-fg-primary focus:border-accent-focus focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor={`${fieldPrefix}-key`} className="inline-flex items-center gap-1 font-mono text-xs text-fg-muted">
                      <KeyRound className="h-3 w-3" />
                      API Key {local ? "(optional for local Ollama)" : "(stored locally, never exported)"}
                    </label>
                    {hasSavedKey ? (
                      <div className="flex items-center gap-2 font-mono text-xs">
                        <span className="text-pass">
                          Saved ({auth?.source === "env" ? "server env" : "local key"})
                        </span>
                        {auth?.source === "stored" ? (
                          <button
                            type="button"
                            onClick={() => onClearStoredKey(p.providerId)}
                            className="text-fg-muted hover:text-fail underline"
                          >
                            Clear
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  <input
                    id={`${fieldPrefix}-key`}
                    type="password"
                    autoComplete="off"
                    value={draftKey}
                    onChange={(e) => onApiKeyDraft(p.providerId, e.target.value)}
                    placeholder={
                      hasSavedKey
                        ? "Configured — enter a new key to replace"
                        : local
                          ? "Leave blank if Ollama needs no auth"
                          : "sk-..."
                    }
                    className="w-full rounded border border-border-subtle bg-surface px-2.5 py-1.5 font-mono text-xs text-fg-primary placeholder:text-fg-muted focus:border-accent-focus focus:outline-none"
                  />
                </div>

                {!local ? (
                  <label className="flex items-start gap-2 text-xs text-fg-secondary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={p.optedIn}
                      onChange={(e) =>
                        onUpdate(p.providerId, {
                          optedIn: e.target.checked,
                          optedInAt: e.target.checked ? new Date().toISOString() : null,
                        })
                      }
                      className="mt-0.5"
                    />
                    <span>
                      I consent to send redacted interview requests to this HTTPS endpoint
                      {privacyPolicy === "local_only" ? " (switch sharing above from On this device to enable)." : "."}
                    </span>
                  </label>
                ) : null}

                {isCleared && (
                  <p className="text-xs text-fg-secondary">
                    Save the key removal or enter a replacement before testing this connection.
                  </p>
                )}

                {testResult ? (
                  <div
                    role="status"
                    className={`flex items-start gap-2 rounded border px-2.5 py-2 text-xs ${
                      testResult.ok
                        ? "border-pass/35 bg-pass/10 text-pass"
                        : "border-fail/35 bg-fail/10 text-fail"
                    }`}
                  >
                    {testResult.ok ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-0.5 min-w-0">
                      <div>{testResult.message}</div>
                      <div className="font-mono text-xs opacity-80">
                        reachable: {String(testResult.reachable)} · auth: {testResult.authStatus} · latency: {testResult.latencyMs}ms
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </details>
  );
}
