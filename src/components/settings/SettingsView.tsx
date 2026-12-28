"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Settings as SettingsIcon,
  Trash2,
} from "lucide-react";
import type {
  AppSettingsRecord,
  ProviderConfig,
} from "@/core/contracts";
import { apiGet, apiPost } from "@/components/lib/api-client";
import { SubscriptionConnection } from "./SubscriptionConnection";
import { subscriptions, isSubscription } from "@/core/subscriptions";
import { BackupPanel } from "./BackupPanel";
import { usePrivacyPolicy } from "@/components/layout/AppShell";

export function SettingsView() {
  const { setPrivacyPolicy } = usePrivacyPolicy();
  const [settings, setSettings] = useState<AppSettingsRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiGet<AppSettingsRecord>("/api/settings");
      setSettings(res);
      setPrivacyPolicy(res.privacyPolicy);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load settings");
    } finally {
      setLoading(false);
    }
  }, [setPrivacyPolicy]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const selected = settings.providers.find(p => p.providerId === settings.activeProviderId);
      if (selected && isSubscription(selected.kind) && (await apiGet<{ status: string }>("/api/" + selected.kind)).status !== "connected") {
        throw new Error(`Sign in with ${subscriptions[selected.kind].name} before saving, or choose Offline.`);
      }
      const updated = await apiPost<AppSettingsRecord>("/api/settings", {
        privacyPolicy: settings.privacyPolicy,
        defaultMode: settings.defaultMode,
        defaultStrictness: settings.defaultStrictness,
        defaultAssistLevel: settings.defaultAssistLevel,
        retentionDays: settings.retentionDays,
        activeProviderId: settings.activeProviderId,
        providers: settings.providers.map(p => ({
          ...p, optedIn: p.providerId === selected?.providerId,
          optedInAt: p.providerId === selected?.providerId ? new Date().toISOString() : null,
        })),
        vimEnabled: settings.vimEnabled,
      });
      setSettings(updated);
      setPrivacyPolicy(updated.privacyPolicy);
      setMessage("Settings saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    setError(null);
    setMessage(null);
    try {
      const report = await apiPost<{
        added: number;
        updated: number;
        unchanged: number;
        archived: number;
      }>("/api/sync", {});
      setMessage(
        `Content synced: +${report.added} added, ${report.updated} updated, ${report.unchanged} unchanged, ${report.archived} archived.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Content sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const handleAddProvider = (kind: ProviderConfig["kind"]) => {
    if (!settings) return;
    const id = `${kind}-${Date.now()}`;
    const next: ProviderConfig =
      kind === "local_ollama"
        ? {
            providerId: id,
            displayName: "Local Ollama",
            kind: "local_ollama",
            baseUrl: "http://127.0.0.1:11434/v1",
            model: "qwen2.5-coder:7b",
            optedIn: true,
            optedInAt: new Date().toISOString(),
            tokenBudget: 6000,
          }
        : {
            providerId: id,
            displayName: "OpenAI-Compatible Cloud",
            kind: "openai_compatible",
            baseUrl: "https://api.openai.com/v1",
            model: "gpt-4o-mini",
            optedIn: false,
            optedInAt: null,
            tokenBudget: 6000,
          };
    setSettings({
      ...settings,
      providers: [...settings.providers, next],
      activeProviderId: id,
      privacyPolicy: kind === "local_ollama" ? "local_only" : "cloud_minimal",
    });
  };

  const updateProvider = (id: string, patch: Partial<ProviderConfig>) => {
    if (!settings) return;
    setSettings({
      ...settings,
      providers: settings.providers.map((p) =>
        p.providerId === id ? { ...p, ...patch } : p,
      ),
    });
  };

  const removeProvider = (id: string) => {
    if (!settings) return;
    const providers = settings.providers.filter((p) => p.providerId !== id);
    setSettings({
      ...settings,
      providers,
      privacyPolicy: settings.activeProviderId === id ? "local_only" : settings.privacyPolicy,
      activeProviderId:
        settings.activeProviderId === id
          ? null
          : settings.activeProviderId,
    });
  };

  if (!settings) {
    return (
      <div className="flex flex-1 items-center justify-center py-24 text-sm text-fg-muted">
        <Loader2 className="h-4 w-4 animate-spin mr-2" />
        {loading ? "Loading settings..." : error}
      </div>
    );
  }

  const active = settings.providers.find(p => p.providerId === settings.activeProviderId);
  const selectProvider = (provider: ProviderConfig | null) => {
    setMessage(null);
    setError(null);
    setSettings({
      ...settings, activeProviderId: provider?.providerId ?? null,
      privacyPolicy: !provider || provider.kind === "local_ollama" ? "local_only" : "cloud_minimal",
      providers: provider && !settings.providers.includes(provider)
        ? [...settings.providers, provider] : settings.providers,
    });
  };
  return (
    <div className="mx-auto w-full max-w-4xl px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle pb-5">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-fg-primary">
            <SettingsIcon className="h-5 w-5 text-accent-hover" />
            Settings &amp; Privacy
          </h1>
          <p className="mt-1 text-sm text-fg-secondary">
            Choose how to practice and back up your records.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-1.5 text-xs font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          Save Settings
        </button>
      </div>

      {message ? (
        <div className="rounded-lg border border-pass/35 bg-pass/10 px-4 py-2 text-xs text-pass">
          {message}
        </div>
      ) : null}

      {error ? (
        <div className="rounded-lg border border-fail/35 bg-fail/10 px-4 py-2 text-xs text-fail">
          {error}
        </div>
      ) : null}

      <BackupPanel onRestore={async () => { setMessage(null); await load(); }} />

      <section className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
        <h2 className="text-sm font-semibold">Interview assistant</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <button type="button" aria-pressed={!active} onClick={() => selectProvider(null)}
            className="rounded-lg border border-border-strong p-4 text-left aria-pressed:border-accent aria-pressed:bg-accent/10">
            <span className="block text-sm font-medium">Offline</span>
            <span className="text-xs text-fg-secondary">Built-in hints and manual grading. Answers stay on this device.</span>
          </button>
          {(["chatgpt", "claude"] as const).map(kind => {
            const { name, cli, baseUrl } = subscriptions[kind];
            const saved = settings.providers.find(p => p.kind === kind);
            return (
              <button key={kind} type="button" aria-pressed={active?.kind === kind}
                onClick={() => selectProvider(saved ?? {
                  kind, providerId: kind, displayName: name + " subscription",
                  baseUrl, model: "default", tokenBudget: 6000, optedIn: false, optedInAt: null,
                })}
                className="rounded-lg border border-border-strong p-4 text-left aria-pressed:border-accent aria-pressed:bg-accent/10">
                <span className="block text-sm font-medium">{name} subscription</span>
                <span className="text-xs text-fg-secondary">Use your plan through {cli}. No API key needed.</span>
              </button>
            );
          })}
        </div>
        {active && isSubscription(active.kind) && (
          <SubscriptionConnection key={active.kind} kind={active.kind} model={active.model}
            onModel={model => updateProvider(active.providerId, { model })} />
        )}
        {active && active.kind !== "local_ollama" && (
          <fieldset className="space-y-2 text-xs">
            <legend className="mb-2 font-medium">What can Bagu send to {active.displayName}?</legend>
            {(["cloud_minimal", "cloud_full"] as const).map(policy => (
              <label className="flex items-start gap-2 text-fg-secondary" key={policy}>
                <input type="radio" name="sharing" checked={settings.privacyPolicy === policy}
                  onChange={() => setSettings({ ...settings, privacyPolicy: policy })} />
                {policy === "cloud_minimal"
                  ? "Current answer only — problem, rubric, code, answer, test verdict and evidence IDs."
                  : "Also include conversation and assistance history from this practice session."}
              </label>
            ))}
            <p className="text-fg-muted leading-relaxed">
              Saving enables sharing when you request AI help, reply to the interviewer or ask for AI grading.
              Avoid pasting secrets. Choose Offline to stop sharing.
            </p>
          </fieldset>
        )}
        <details className="space-y-3" open={!!active && !isSubscription(active.kind)}>
          <summary className="cursor-pointer text-xs text-fg-secondary">Advanced · Ollama and custom providers</summary>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-fg-primary">
              Custom providers
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleAddProvider("local_ollama")}
                className="inline-flex items-center gap-1 rounded border border-border-strong bg-elevated px-2.5 py-1 text-xs text-fg-primary hover:bg-hover"
              >
                <Plus className="h-3 w-3" /> Local Ollama
              </button>
              <button
                type="button"
                onClick={() => handleAddProvider("openai_compatible")}
                className="inline-flex items-center gap-1 rounded border border-border-strong bg-elevated px-2.5 py-1 text-xs text-fg-primary hover:bg-hover"
              >
                <Plus className="h-3 w-3" /> Cloud Endpoint
              </button>
            </div>
          </div>

          {!settings.providers.some(p => !isSubscription(p.kind)) ? (
            <p className="text-xs text-fg-muted rounded-lg border border-border-subtle bg-canvas p-4">
              Ollama runs locally. Cloud providers use HTTPS and may bill separately. Set BAGU_LLM_BASE_URL and BAGU_LLM_API_KEY on the server for authenticated requests.
            </p>
          ) : (
            <div className="space-y-3">
              {settings.providers.filter(p => !isSubscription(p.kind)).map((p) => (
                <div
                  key={p.providerId}
                  className="rounded-lg border border-border-subtle bg-canvas p-3.5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-fg-primary">
                      <input
                        type="radio"
                        name="activeProvider"
                        checked={settings.activeProviderId === p.providerId}
                        onChange={() =>
                          selectProvider(p)
                        }
                      />
                      {p.displayName}
                      <span className="font-mono text-[10px] text-fg-muted">({p.kind})</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => removeProvider(p.providerId)}
                      className="text-fg-muted hover:text-fail"
                      title="Remove provider"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-mono text-[10px] text-fg-muted mb-1">
                        Base URL
                      </label>
                      <input
                        type="text"
                        value={p.baseUrl}
                        onChange={(e) =>
                          updateProvider(p.providerId, { baseUrl: e.target.value })
                        }
                        className="w-full rounded border border-border-subtle bg-surface px-2.5 py-1.5 font-mono text-xs text-fg-primary focus:border-accent focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-[10px] text-fg-muted mb-1">
                        Model ID
                      </label>
                      <input
                        type="text"
                        value={p.model}
                        onChange={(e) =>
                          updateProvider(p.providerId, { model: e.target.value })
                        }
                        className="w-full rounded border border-border-subtle bg-surface px-2.5 py-1.5 font-mono text-xs text-fg-primary focus:border-accent focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </details>
      </section>

      {/* Workspace Defaults & Retention */}
      <section className="rounded-xl border border-border-subtle bg-surface p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <label className="block font-mono text-[10px] text-fg-muted mb-1">
            Default Mode
          </label>
          <select
            value={settings.defaultMode}
            onChange={(e) =>
              setSettings({
                ...settings,
                defaultMode: e.target.value as AppSettingsRecord["defaultMode"],
              })
            }
            className="w-full rounded border border-border-subtle bg-canvas px-2.5 py-1.5 text-xs text-fg-primary"
          >
            <option value="practice">Practice</option>
            <option value="learning">Learning</option>
          </select>
        </div>

        <div>
          <label className="block font-mono text-[10px] text-fg-muted mb-1">
            Default Assist Level
          </label>
          <select
            value={settings.defaultAssistLevel}
            onChange={(e) =>
              setSettings({
                ...settings,
                defaultAssistLevel: e.target
                  .value as AppSettingsRecord["defaultAssistLevel"],
              })
            }
            className="w-full rounded border border-border-subtle bg-canvas px-2.5 py-1.5 text-xs text-fg-primary"
          >
            <option value="L1">L1 Rehab</option>
            <option value="L2">L2 OA</option>
            <option value="L3">L3 Bare</option>
          </select>
        </div>

        <div>
          <label className="block font-mono text-[10px] text-fg-muted mb-1">
            Retention Days
          </label>
          <input
            type="number"
            min={1}
            max={3650}
            value={settings.retentionDays}
            onChange={(e) =>
              setSettings({
                ...settings,
                retentionDays: Math.max(1, Number.parseInt(e.target.value || "180", 10)),
              })
            }
            className="w-full rounded border border-border-subtle bg-canvas px-2.5 py-1.5 font-mono text-xs text-fg-primary"
          />
        </div>

        <div className="flex items-end pb-1">
          <label className="inline-flex items-center gap-2 text-xs text-fg-primary cursor-pointer">
            <input
              type="checkbox"
              checked={settings.vimEnabled}
              onChange={(e) =>
                setSettings({ ...settings, vimEnabled: e.target.checked })
              }
            />
            Enable Vim by default
          </label>
        </div>
      </section>

      <div className="flex items-center justify-between gap-4 text-xs text-fg-secondary">
        <button type="button" disabled={syncing} onClick={handleSync} className="inline-flex items-center gap-2 hover:text-fg-primary">
          <RefreshCw size={14} className={syncing ? "animate-spin" : ""} /> Sync Content
        </button>
        <button type="button" onClick={handleSave} disabled={saving}
          className="rounded-md bg-accent px-4 py-2 font-semibold text-white hover:bg-accent-hover disabled:opacity-50">
          Save changes
        </button>
      </div>
    </div>
  );
}
