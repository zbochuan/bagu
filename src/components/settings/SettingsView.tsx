"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  PlugZap,
  RefreshCw,
  Save,
  Settings as SettingsIcon,
  XCircle,
} from "lucide-react";
import type {
  AppSettingsRecord,
  ProviderConfig,
} from "@/core/contracts";
import {
  resolveAssistantStatus,
  type ProviderAuthInfo,
  type SettingsApiResponse,
} from "@/core/assistant-status";
import { apiGet, apiPost } from "@/components/lib/api-client";
import { SubscriptionConnection } from "./SubscriptionConnection";
import { subscriptions, isSubscription } from "@/core/subscriptions";
import { BackupPanel } from "./BackupPanel";
import { DataMaintenancePanel } from "./DataMaintenancePanel";
import { AssistLevelMeta } from "@/components/ui/Badges";
import { useLocale } from "@/components/lib/i18n";
import { usePrivacyPolicy } from "@/components/layout/AppShell";
import {
  CustomProvidersPanel,
  type ConnectionTestResultView,
} from "./CustomProvidersPanel";

export function SettingsView() {
  const { setPrivacyPolicy, setAssistantStatus } = usePrivacyPolicy();
  const { t } = useLocale();
  const [settings, setSettings] = useState<AppSettingsRecord | null>(null);
  const [providerAuth, setProviderAuth] = useState<Record<string, ProviderAuthInfo>>({});
  const [apiKeyDrafts, setApiKeyDrafts] = useState<Record<string, string>>({});
  const [clearedKeys, setClearedKeys] = useState<Record<string, boolean>>({});
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, ConnectionTestResultView>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const applySettingsResponse = useCallback(
    (res: SettingsApiResponse) => {
      setSettings(res);
      setProviderAuth(res.providerAuth ?? {});
      setPrivacyPolicy(res.privacyPolicy);
      setAssistantStatus(res.assistantStatus ?? resolveAssistantStatus(res));
    },
    [setAssistantStatus, setPrivacyPolicy],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiGet<SettingsApiResponse>("/api/settings");
      applySettingsResponse(res);
      setApiKeyDrafts({});
      setClearedKeys({});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load settings");
    } finally {
      setLoading(false);
    }
  }, [applySettingsResponse]);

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
      const providerApiKeys: Record<string, string | null> = {};
      for (const [id, cleared] of Object.entries(clearedKeys)) {
        if (cleared) providerApiKeys[id] = null;
      }
      for (const [id, key] of Object.entries(apiKeyDrafts)) {
        if (key.trim()) providerApiKeys[id] = key.trim();
      }
      const updated = await apiPost<SettingsApiResponse>("/api/settings", {
        privacyPolicy: settings.privacyPolicy,
        defaultMode: settings.defaultMode,
        defaultStrictness: settings.defaultStrictness,
        defaultAssistLevel: settings.defaultAssistLevel,
        retentionDays: settings.retentionDays,
        activeProviderId: settings.activeProviderId,
        providers: settings.providers.map(p => ({
          ...p,
          optedIn: p.providerId === selected?.providerId,
          optedInAt: p.providerId === selected?.providerId ? new Date().toISOString() : null,
        })),
        ...(Object.keys(providerApiKeys).length > 0 ? { providerApiKeys } : {}),
        vimEnabled: settings.vimEnabled,
      });
      applySettingsResponse(updated);
      setApiKeyDrafts({});
      setClearedKeys({});
      setMessage("Settings saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async (provider: ProviderConfig) => {
    if (!settings) return;
    setTestingId(provider.providerId);
    setError(null);
    try {
      const draftKey = apiKeyDrafts[provider.providerId]?.trim();
      const result = await apiPost<ConnectionTestResultView>("/api/settings/test", {
        provider,
        privacyPolicy: settings.privacyPolicy,
        ...(draftKey ? { apiKey: draftKey } : {}),
      });
      setTestResults((prev) => ({ ...prev, [provider.providerId]: result }));
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [provider.providerId]: {
          ok: false,
          reachable: false,
          authStatus: "unknown",
          latencyMs: 0,
          model: provider.model,
          destination: provider.baseUrl,
          apiKeySource: "none",
          message: err instanceof Error ? err.message : "Connection test failed",
        },
      }));
    } finally {
      setTestingId(null);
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
      activeProviderId: settings.activeProviderId === id ? null : settings.activeProviderId,
    });
    setClearedKeys((prev) => ({ ...prev, [id]: true }));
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
      ...settings,
      activeProviderId: provider?.providerId ?? null,
      privacyPolicy: !provider || provider.kind === "local_ollama" ? "local_only" : "cloud_minimal",
      providers: provider && !settings.providers.includes(provider)
        ? [...settings.providers, provider] : settings.providers,
    });
  };

  const activeSubTest = active && isSubscription(active.kind) ? testResults[active.providerId] : null;

  return (
    <div className="mx-auto w-full max-w-4xl px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle pb-5">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-fg-primary">
            <SettingsIcon className="h-5 w-5 text-accent-hover" />
            {t("settings.title")}
          </h1>
          <p className="mt-1 text-sm text-fg-secondary">
            {t("settings.subtitle")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-1.5 text-xs font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          {t("settings.save")}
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
      <DataMaintenancePanel />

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
          <div className="space-y-2">
            <SubscriptionConnection key={active.kind} kind={active.kind} model={active.model}
              onModel={model => updateProvider(active.providerId, { model })} />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={testingId === active.providerId}
                onClick={() => void handleTestConnection(active)}
                className="inline-flex items-center gap-1 rounded border border-border-strong bg-elevated px-2.5 py-1 text-xs font-medium text-fg-primary hover:bg-hover disabled:opacity-50"
              >
                {testingId === active.providerId ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <PlugZap className="h-3 w-3 text-accent-cyan" />
                )}
                Test Connection
              </button>
              {activeSubTest ? (
                <span className={`inline-flex items-center gap-1.5 text-xs ${activeSubTest.ok ? "text-pass" : "text-fail"}`}>
                  {activeSubTest.ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                  {activeSubTest.message} ({activeSubTest.latencyMs}ms)
                </span>
              ) : null}
            </div>
          </div>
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
        <CustomProvidersPanel
          providers={settings.providers}
          activeProviderId={settings.activeProviderId}
          privacyPolicy={settings.privacyPolicy}
          providerAuth={providerAuth}
          apiKeyDrafts={apiKeyDrafts}
          clearedKeys={clearedKeys}
          testingId={testingId}
          testResults={testResults}
          onAdd={handleAddProvider}
          onSelect={selectProvider}
          onUpdate={updateProvider}
          onRemove={removeProvider}
          onApiKeyDraft={(id, value) => {
            setApiKeyDrafts((prev) => ({ ...prev, [id]: value }));
            if (value.trim()) setClearedKeys((prev) => ({ ...prev, [id]: false }));
          }}
          onClearStoredKey={(id) => {
            setClearedKeys((prev) => ({ ...prev, [id]: true }));
            setApiKeyDrafts((prev) => ({ ...prev, [id]: "" }));
          }}
          onTest={(provider) => void handleTestConnection(provider)}
        />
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
            {(["L1", "L2", "L3"] as const).map((lvl) => (
              <option key={lvl} value={lvl}>
                {AssistLevelMeta(lvl).label}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-fg-muted">
            {AssistLevelMeta(settings.defaultAssistLevel).description}
          </p>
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
          <RefreshCw size={14} className={syncing ? "animate-spin" : ""} /> {t("settings.syncContent")}
        </button>
        <button type="button" onClick={handleSave} disabled={saving}
          className="rounded-md bg-accent px-4 py-2 font-semibold text-white hover:bg-accent-hover disabled:opacity-50">
          {t("settings.saveChanges")}
        </button>
      </div>
    </div>
  );
}
