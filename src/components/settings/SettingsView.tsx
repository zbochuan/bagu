"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Download,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Settings as SettingsIcon,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type {
  AppSettingsRecord,
  PrivacyPolicy,
  ProviderConfig,
} from "@/core/contracts";
import { apiGet, apiPost } from "@/components/lib/api-client";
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
      const updated = await apiPost<AppSettingsRecord>("/api/settings", {
        privacyPolicy: settings.privacyPolicy,
        defaultMode: settings.defaultMode,
        defaultStrictness: settings.defaultStrictness,
        defaultAssistLevel: settings.defaultAssistLevel,
        retentionDays: settings.retentionDays,
        activeProviderId: settings.activeProviderId,
        providers: settings.providers,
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
      activeProviderId: settings.activeProviderId ?? id,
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
      activeProviderId:
        settings.activeProviderId === id
          ? (providers[0]?.providerId ?? null)
          : settings.activeProviderId,
    });
  };

  if (loading || !settings) {
    return (
      <div className="flex flex-1 items-center justify-center py-24 text-sm text-fg-muted">
        <Loader2 className="h-4 w-4 animate-spin mr-2" />
        Loading settings...
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle pb-5">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-fg-primary">
            <SettingsIcon className="h-5 w-5 text-accent-hover" />
            Settings &amp; Privacy
          </h1>
          <p className="mt-1 text-sm text-fg-secondary">
            Control outbound privacy policy, LLM endpoints, retention, and local backups.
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

      {/* Privacy Policy */}
      <section className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-pass" />
          <h2 className="text-sm font-semibold text-fg-primary">
            Data Privacy Policy
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {(
            [
              {
                value: "local_only" as PrivacyPolicy,
                title: "Local Only (Default)",
                desc: "Zero outbound network calls. Only loopback (127.0.0.1 / localhost) endpoints or offline static debrief.",
              },
              {
                value: "cloud_minimal" as PrivacyPolicy,
                title: "Cloud Minimal",
                desc: "Redacts secrets & local paths. Sends current prompt, rubric, and selected code only (no prior history).",
              },
              {
                value: "cloud_full" as PrivacyPolicy,
                title: "Cloud Full",
                desc: "Redacts secrets & local paths. Includes approved history and diagnostics within token budget.",
              },
            ] as const
          ).map((opt) => {
            const active = settings.privacyPolicy === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setSettings({ ...settings, privacyPolicy: opt.value })}
                className={`rounded-lg border p-3.5 text-left transition-colors ${
                  active
                    ? "border-accent bg-accent/10"
                    : "border-border-subtle bg-canvas hover:border-border-strong"
                }`}
              >
                <div className="text-xs font-semibold text-fg-primary mb-1">
                  {opt.title}
                </div>
                <p className="text-[11px] text-fg-secondary leading-relaxed">
                  {opt.desc}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Model Endpoints */}
      <section className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-fg-primary">
            Model Endpoints (Optional)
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

        {settings.providers.length === 0 ? (
          <p className="text-xs text-fg-muted rounded-lg border border-border-subtle bg-canvas p-4">
            No LLM endpoints configured. Bagu operates cleanly in offline/manual static-rubric mode.
          </p>
        ) : (
          <div className="space-y-3">
            {settings.providers.map((p) => (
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
                        setSettings({ ...settings, activeProviderId: p.providerId })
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

      {/* Data Tools */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface p-5">
        <div>
          <h2 className="text-sm font-semibold text-fg-primary">
            Content Sync &amp; Local Export
          </h2>
          <p className="text-xs text-fg-secondary">
            Rescan local Markdown cards or download your full workspace state as JSON.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleSync()}
            className="inline-flex items-center gap-1.5 rounded-md border border-border-strong bg-elevated px-3 py-1.5 text-xs font-medium text-fg-primary hover:bg-hover disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            Sync Content
          </button>
          <a
            href="/api/export"
            download="bagu-workspace-export.json"
            className="inline-flex items-center gap-1.5 rounded-md border border-accent/40 bg-accent/15 px-3 py-1.5 text-xs font-medium text-accent-hover hover:bg-accent/25"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </a>
        </div>
      </section>
    </div>
  );
}
