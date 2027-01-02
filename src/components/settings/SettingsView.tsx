"use client";

import React, { useCallback, useContext, useEffect, useState } from "react";
import { CheckCircle2, Loader2, PlugZap, RefreshCw, Save, XCircle } from "lucide-react";
import type { AppSettingsRecord, ProviderConfig } from "@/core/contracts";
import { isLoopbackUrl, resolveAssistantStatus, type ProviderAuthInfo, type SettingsApiResponse } from "@/core/assistant-status";
import { useLaunchScope } from "@/components/lib/useLaunchScope";
import { apiGet, apiPost } from "@/components/lib/api-client";
import { SubscriptionConnection } from "./SubscriptionConnection";
import { subscriptions, isSubscription } from "@/core/subscriptions";
import { BackupPanel, RestoreNotice, type CopyStep, type RestoreResult } from "./BackupPanel";
import { DataMaintenancePanel } from "./DataMaintenancePanel";
import { AssistLevelMeta } from "@/components/ui/Badges";
import { useLocale } from "@/components/lib/i18n";
import { DEFAULT_OFFLINE_STATUS, RestoreContext, SettingsSaveContext, usePrivacyPolicy } from "@/components/layout/AppShell";
import { CustomProvidersPanel } from "./CustomProvidersPanel";
import { useConnectionTests } from "./useConnectionTests";

export function SettingsView() {
  const { setPrivacyPolicy, setAssistantStatus } = usePrivacyPolicy();
  const { t,locale } = useLocale();
  const zh=locale==="zh";
  const [saved,setSaved]=useState("");
  const [settings, setSettings] = useState<AppSettingsRecord | null>(null);
  const [providerAuth, setProviderAuth] = useState<Record<string, ProviderAuthInfo>>({});
  const [apiKeyDrafts, setApiKeyDrafts] = useState<Record<string, string>>({});
  const [clearedKeys, setClearedKeys] = useState<Record<string, boolean>>({});
  const { testingIds, testResults, run, invalidate } = useConnectionTests(settings);
  const [loading, setLoading] = useState(true);
  const [readAttempt, setReadAttempt] = useState(0);
  const [pendingRestore, setPendingRestore] = useContext(RestoreContext);
  const [pendingSave, setPendingSave] = useContext(SettingsSaveContext);
  const [pendingAtEntry] = useState(pendingRestore ?? pendingSave);
  const restoring = pendingRestore !== null;
  const [copy, setCopy] = useState<CopyStep>("idle");
  const securingCopy = copy !== "idle";
  const [clearing, setClearing] = useState(false);
  const [restored, setRestored] = useState<RestoreResult | null>(null);
  const saving = pendingSave !== null;
  const beginSave = useLaunchScope();
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const applySettingsResponse = useCallback(
    (res: SettingsApiResponse, updateForm = true) => {
      // Keep the shell current even if the returning form's read fails.
      setPrivacyPolicy(res.privacyPolicy);
      setAssistantStatus(res.assistantStatus ?? resolveAssistantStatus(res));
      if (!updateForm) return;
      setSettings(res);
      setSaved(JSON.stringify(res));
      setProviderAuth(res.providerAuth ?? {});
    },
    [setAssistantStatus, setPrivacyPolicy],
  );

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function read() {
      // Only a returning page joins the write. The initiating form keeps its edits on rejection.
      if (pendingAtEntry && readAttempt === 0) {
        try {
          const result = await pendingAtEntry;
          if (!signal.aborted && result) setRestored(result);
        } catch (err) {
          if (!signal.aborted) setError(err instanceof Error ? err.message : "Could not update settings.");
        }
      }
      if (signal.aborted) return;
      const res = await apiGet<SettingsApiResponse>("/api/settings", signal);
      if (!signal.aborted) applySettingsResponse(res);
    }
    void read().catch(err => {
      if (!signal.aborted) setError(err instanceof Error ? err.message : "Failed to load settings");
    }).finally(() => { if (!signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [applySettingsResponse, readAttempt, pendingAtEntry]);

  function reloadSettings() {
    setLoading(true);
    setError(null);
    setReadAttempt(n => n + 1);
  }

  function handleRestore(result: RestoreResult) {
    // The replacement already committed. Never let a failed read revive the old form.
    setRestored(result);
    setSettings(null);
    setSaved("");
    setMessage(null);
    setProviderAuth({});
    setApiKeyDrafts({});
    setClearedKeys({});
    setPrivacyPolicy("local_only");
    setAssistantStatus(DEFAULT_OFFLINE_STATUS);
    reloadSettings();
  }

  const handleSave = async () => {
    if (!settings || saving || loading || restoring || securingCopy) return;
    setError(null);
    setMessage(null);
    const isCurrent = beginSave();
    const operation = (async () => {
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
      // Keep the selected endpoint available for editing even when sharing is off.
      const local = selected && !isSubscription(selected.kind) && isLoopbackUrl(selected.baseUrl);
      const enabled = selected && (local || isSubscription(selected.kind) || selected.optedIn);
      const updated = await apiPost<SettingsApiResponse>("/api/settings", {
        privacyPolicy: enabled && !local ? settings.privacyPolicy : "local_only",
        defaultMode: settings.defaultMode,
        defaultStrictness: settings.defaultStrictness,
        defaultAssistLevel: settings.defaultAssistLevel,
        retentionDays: settings.retentionDays,
        activeProviderId: settings.activeProviderId,
        providers: settings.providers.map(p => {
          if (p !== selected || !enabled) return { ...p, optedIn: false, optedInAt: null };
          return { ...p, optedIn: true, optedInAt: p.optedInAt ?? new Date().toISOString() };
        }),
        ...(Object.keys(providerApiKeys).length > 0 ? { providerApiKeys } : {}),
        vimEnabled: settings.vimEnabled,
      });
      const active = isCurrent();
      applySettingsResponse(updated, active);
      if (!active) return;
      setRestored(null);
      setApiKeyDrafts({});
      setClearedKeys({});
      setMessage("saved");
    })();
    setPendingSave(operation);
    try {
      await operation;
    } catch (err) {
      if (isCurrent()) setError(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setPendingSave(null);
    }
  };

  const handleTestConnection = (provider: ProviderConfig) => {
    setError(null);
    void run(provider, apiKeyDrafts[provider.providerId]);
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
      privacyPolicy: patch.optedIn && id === settings.activeProviderId && settings.privacyPolicy === "local_only"
        ? "cloud_minimal" : settings.privacyPolicy,
      providers: settings.providers.map(p => {
        if (p.providerId !== id) return p;
        if (patch.baseUrl !== undefined && patch.baseUrl !== p.baseUrl) {
          return { ...p, ...patch, optedIn: false, optedInAt: null };
        }
        return { ...p, ...patch };
      }),
    });
  };

  function clearProviderKey(id: string) {
    invalidate(id);
    setClearedKeys((prev) => ({ ...prev, [id]: true }));
    setApiKeyDrafts((prev) => ({ ...prev, [id]: "" }));
  }

  const removeProvider = (id: string) => {
    if (!settings) return;
    const providers = settings.providers.filter((p) => p.providerId !== id);
    setSettings({
      ...settings,
      providers,
      privacyPolicy: settings.activeProviderId === id ? "local_only" : settings.privacyPolicy,
      activeProviderId: settings.activeProviderId === id ? null : settings.activeProviderId,
    });
    clearProviderKey(id);
  };

  if (!settings) {
    return (
      <div className="desk preferences space-y-4 text-sm text-fg-secondary">
        <h1>{t("settings.title")}</h1>
        {restored && <RestoreNotice result={restored} />}
        {restoring ? <p role="status">{zh ? "正在恢复…" : "Restoring…"}</p> :
          saving ? <p role="status">{zh ? "保存中…" : "Saving…"}</p> :
          loading ? (zh ? "正在读取设置…" : "Loading settings…") : (
          <>
            <p role="alert" className="text-fail">
              {restored ? (zh ? "无法读取恢复后的设置。请重试，无需再次导入。" :
                "Could not load the restored settings. Retry without importing again.") : error}
            </p>
            <button type="button" className="action" onClick={reloadSettings}>
              {zh ? "重试" : "Retry"}
            </button>
          </>
        )}
      </div>
    );
  }

  const active = settings.providers.find(p => p.providerId === settings.activeProviderId);
  const customCloud = active && !isSubscription(active.kind) && !isLoopbackUrl(active.baseUrl);
  // Preview the minimum scope while the saved workspace is still local-only.
  const sharingScope = customCloud && !active.optedIn && settings.privacyPolicy === "local_only"
    ? "cloud_minimal" : settings.privacyPolicy;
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

  const activeSubTest = active && isSubscription(active.kind) ? testResults.get(active.providerId) : null;

  const dirty = JSON.stringify(settings)!==saved || Object.values(apiKeyDrafts).some(key=>key.trim()) || Object.values(clearedKeys).some(Boolean);
  return (
    <div className="desk preferences">
      <header>
        <h1>{t("settings.title")}</h1>
        <span role="status" className={dirty?"text-warn":"text-fg-secondary"}>
          {restoring ? (zh ? "正在恢复…" : "Restoring…") :
            saving ? (zh?"保存中…":"Saving…") : dirty ? (zh?"更改尚未保存":"Unsaved changes") : message === "saved" ? (zh ? "设置已保存。" : "Settings saved.") : message}
        </span>
        <button type="button" onClick={()=>void handleSave()} disabled={saving||loading||restoring||securingCopy||syncing||testingIds.size > 0} className="action primary">
          {saving ? <Loader2 className="animate-spin" size={15}/> : <Save size={15}/>}
          {t("settings.save")}
        </button>
        {error && <p role="alert" className="text-fail w-full">{error}</p>}
      </header>
      <div inert={saving||loading||restoring} className="settings-body">
      <h2>{zh?"练习偏好":"Practice preferences"}</h2>
      <section className="rounded-xl border border-border-subtle bg-surface p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div>
          <label htmlFor="defaultMode" className="block font-mono text-xs text-fg-muted mb-1">
            {zh?"默认模式":"Default mode"}
          </label>
          <select
            id="defaultMode" value={settings.defaultMode}
            onChange={(e) =>
              setSettings({
                ...settings,
                defaultMode: e.target.value as AppSettingsRecord["defaultMode"],
              })
            }
            className="w-full rounded border border-border-subtle bg-canvas px-2.5 py-1.5 text-xs text-fg-primary"
          >
            <option value="practice">{zh ? "练习" : "Practice"}</option>
            <option value="learning">{zh ? "学习" : "Learning"}</option>
          </select>
        </div>

        <div>
          <label htmlFor="defaultAssistLevel" className="block font-mono text-xs text-fg-muted mb-1">
            {zh?"默认辅助等级":"Default assistance"}
          </label>
          <select
            id="defaultAssistLevel" value={settings.defaultAssistLevel}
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

        <div className="flex items-end pb-1">
          <label className="inline-flex items-center gap-2 text-xs text-fg-primary cursor-pointer">
            <input
              type="checkbox"
              checked={settings.vimEnabled}
              onChange={(e) =>
                setSettings({ ...settings, vimEnabled: e.target.checked })
              }
            />
            {zh?"默认启用 Vim":"Enable Vim by default"}
          </label>
        </div>
      </section>

      <section className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4">
        <h2>{zh?"面试助手与共享范围":"Interview assistant & sharing"}</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <button type="button" aria-pressed={!active} onClick={() => selectProvider(null)}
            className="rounded-lg border border-border-strong p-4 text-left aria-pressed:border-accent aria-pressed:bg-accent/10">
            <span className="block text-sm font-medium">{zh ? "离线" : "Offline"}</span>
            <span className="text-xs text-fg-secondary">{zh ? "使用内置提示和手动评分，答案保存在本机。" : "Built-in hints and manual grading. Answers stay on this device."}</span>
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
                <span className="block text-sm font-medium">{name} {zh ? "订阅" : "subscription"}</span>
                <span className="text-xs text-fg-secondary">{zh ? "通过 " + cli + " 使用现有订阅，无需 API 密钥。" : "Use your plan through " + cli + ". No API key needed."}</span>
              </button>
            );
          })}
        </div>
        {active && isSubscription(active.kind) && (
          <div className="space-y-2">
            <SubscriptionConnection key={active.kind} kind={active.kind} model={active.model}
              onAuthChange={() => invalidate(active.providerId)}
              onModel={model => updateProvider(active.providerId, { model })} />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={testingIds.has(active.providerId)}
                onClick={() => handleTestConnection(active)}
                className="inline-flex items-center gap-1 rounded border border-border-strong bg-elevated px-2.5 py-1 text-xs font-medium text-fg-primary hover:bg-hover disabled:opacity-50"
              >
                {testingIds.has(active.providerId) ? (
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
        {active && active.kind !== "local_ollama" && !isLoopbackUrl(active.baseUrl) && (
          <fieldset className="space-y-2 text-xs">
            <legend className="mb-2 font-medium">What can Bagu send to {active.displayName}?</legend>
            {(["cloud_minimal", "cloud_full"] as const).map(policy => (
              <label className="flex items-start gap-2 text-fg-secondary" key={policy}>
                <input type="radio" name="sharing" checked={sharingScope === policy}
                  onChange={() => setSettings({ ...settings, privacyPolicy: policy })} />
                {policy === "cloud_minimal"
                  ? "Current answer only — problem, rubric, code, answer, test verdict and evidence IDs."
                  : "Also include conversation and assistance history from this practice session."}
              </label>
            ))}
            <p className="text-fg-muted leading-relaxed">
              {customCloud && !active.optedIn
                ? zh ? "保存后助手将保持离线。要启用共享，请勾选下方此地址的同意框并保存。"
                  : "Saving keeps the assistant offline. To enable sharing, check the consent box for this endpoint below and save."
                : zh ? "保存后，请求 AI 帮助、回答追问或请求 AI 评分时会共享上述内容。请勿粘贴密钥。选择离线并保存可停止共享。"
                  : "After saving, AI help, replies and AI grading use this sharing scope. Avoid pasting secrets. Choose Offline and save to stop sharing."}
            </p>
          </fieldset>
        )}
        <CustomProvidersPanel
          providers={settings.providers}
          activeProviderId={settings.activeProviderId}
          privacyPolicy={sharingScope}
          providerAuth={providerAuth}
          apiKeyDrafts={apiKeyDrafts}
          clearedKeys={clearedKeys}
          testingIds={testingIds}
          testResults={testResults}
          onAdd={handleAddProvider}
          onSelect={selectProvider}
          onUpdate={updateProvider}
          onRemove={removeProvider}
          onApiKeyDraft={(id, value) => {
            invalidate(id);
            setApiKeyDrafts((prev) => ({ ...prev, [id]: value }));
            if (value.trim()) setClearedKeys((prev) => ({ ...prev, [id]: false }));
          }}
          onClearStoredKey={clearProviderKey}
          onTest={handleTestConnection}
        />
      </section>

      <h2>{zh?"隐私与数据":"Privacy & data"}</h2>
        <section className="retention">
          <label htmlFor="retentionDays" className="block font-mono text-xs text-fg-muted mb-1">
            {zh?"记录保留天数":"Retention days"}
          </label>
          <input
            type="number"
            min={1}
            max={3650}
            id="retentionDays" value={settings.retentionDays}
            onChange={(e) =>
              setSettings({
                ...settings,
                retentionDays: Math.max(1, Number.parseInt(e.target.value || "180", 10)),
              })
            }
            className="w-full rounded border border-border-subtle bg-canvas px-2.5 py-1.5 font-mono text-xs text-fg-primary"
          />
        </section>

      <BackupPanel copy={copy} setCopy={setCopy} disabled={saving || syncing || clearing || testingIds.size > 0}
        onPreview={() => setRestored(null)}
        onRestoringChange={setPendingRestore} onRestore={handleRestore} />
      {restored && <RestoreNotice result={restored} />}
      <DataMaintenancePanel disabled={securingCopy} busy={clearing} setBusy={setClearing} />

      <div className="flex items-center justify-between gap-4 border-t border-border-subtle pt-4 text-xs text-fg-secondary">
        <button
          type="button"
          disabled={syncing || securingCopy}
          onClick={handleSync}
          className="inline-flex items-center gap-2 rounded-md border border-border-strong bg-surface px-3 py-1.5 font-medium text-fg-primary hover:bg-hover disabled:opacity-50 transition-colors"
        >
          <RefreshCw size={14} className={syncing ? "animate-spin" : ""} /> {t("settings.syncContent")}
        </button>

      </div>
      </div>
    </div>
  );
}
