"use client";

import React, { useState } from "react";
import { ChevronDown, Keyboard, X } from "lucide-react";
import type { AssistLevel } from "@/core/contracts";
import { useLocale } from "@/components/lib/i18n";
import { AssistLevelMeta } from "@/components/ui/Badges";

export interface EditorOnboardingBannerProps {
  initialAssistLevel: AssistLevel;
  initialVimEnabled: boolean;
  onApply: (prefs: { vimEnabled: boolean; defaultAssistLevel: AssistLevel }) => Promise<void>;
  onDismiss: () => void;
}

export function EditorOnboardingBanner({
  initialAssistLevel,
  initialVimEnabled,
  onApply,
  onDismiss,
}: EditorOnboardingBannerProps) {
  const zh = useLocale().locale === "zh";
  const [open, setOpen] = useState(false);
  const [selectedVim, setSelectedVim] = useState(initialVimEnabled);
  const [selectedAssist, setSelectedAssist] = useState(initialAssistLevel);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  async function save() {
    setSaving(true);
    setFailed(false);
    try {
      await onApply({ vimEnabled: selectedVim, defaultAssistLevel: selectedAssist });
    } catch {
      setFailed(true);
      setSaving(false);
    }
  }
  return (
    <div
      role="region"
      aria-label={zh ? "首次编辑器设置" : "Editor preference onboarding"}
      className="border-b border-border-subtle bg-accent/5 px-3 py-1 text-xs text-fg-secondary"
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => {
            if (!open) {
              setSelectedAssist(initialAssistLevel);
              setSelectedVim(initialVimEnabled);
              setFailed(false);
            }
            setOpen(!open);
          }}
          disabled={saving}
          className="flex items-center gap-2 py-1 hover:text-fg-primary"
        >
          <Keyboard size={14} />
          {zh ? "设置默认键位和辅助级别" : "Set keymap and assist defaults"}
          <ChevronDown size={14} className={open ? "rotate-180" : ""} />
        </button>
        <button
          type="button"
          aria-label={zh ? "关闭编辑器设置提示" : "Dismiss editor setup banner"}
          onClick={onDismiss}
          disabled={saving}
          className="shrink-0 rounded p-1.5 hover:bg-hover hover:text-fg-primary"
        >
          <X size={14} />
        </button>
      </div>
      {open && (
        <fieldset disabled={saving} className="space-y-2 pb-2 pt-1">
          <div className="flex flex-wrap gap-2">
            <label className="flex min-w-0 flex-1 flex-col gap-1">
              {zh ? "键位" : "Keymap"}
              <select
                value={selectedVim ? "vim" : "standard"}
                onChange={(event) => setSelectedVim(event.target.value === "vim")}
                className="rounded border border-border-strong bg-surface p-1.5"
              >
                <option value="standard">Standard (VS Code)</option>
                <option value="vim">Vim</option>
              </select>
            </label>
            <label className="flex min-w-0 flex-1 flex-col gap-1">
              {zh ? "辅助级别" : "Assist level"}
              <select
                value={selectedAssist}
                onChange={(event) => setSelectedAssist(event.target.value as AssistLevel)}
                className="rounded border border-border-strong bg-surface p-1.5"
              >
                {(["L1", "L2", "L3"] as const).map((level) => (
                  <option key={level} value={level}>{AssistLevelMeta(level).label}</option>
                ))}
              </select>
            </label>
          </div>
          <p>{AssistLevelMeta(selectedAssist).description}</p>
          {failed && <p role="alert" className="text-fail">{zh ? "未保存设置，请重试。" : "Preferences were not saved. Try again."}</p>}
          <button
            type="button"
            onClick={() => void save()}
            className="rounded-md bg-elevated px-2.5 py-1.5 font-semibold text-accent-hover hover:bg-hover"
          >
            {saving ? "…" : zh ? "应用并保存为默认值" : "Apply and save defaults"}
          </button>
        </fieldset>
      )}
    </div>
  );
}
