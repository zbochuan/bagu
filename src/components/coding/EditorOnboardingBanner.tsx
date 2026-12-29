"use client";

import React, { useState } from "react";
import { Keyboard, X } from "lucide-react";
import type { AssistLevel } from "@/core/contracts";
import { AssistLevelMeta } from "@/components/ui/Badges";

export interface EditorOnboardingBannerProps {
  initialAssistLevel: AssistLevel;
  onApply: (prefs: { vimEnabled: boolean; defaultAssistLevel: AssistLevel }) => void;
  onDismiss: (prefs: { vimEnabled: boolean; defaultAssistLevel: AssistLevel }) => void;
}

export function EditorOnboardingBanner({
  initialAssistLevel,
  onApply,
  onDismiss,
}: EditorOnboardingBannerProps) {
  const [selectedVim, setSelectedVim] = useState(false);
  const [selectedAssist, setSelectedAssist] = useState<AssistLevel>(initialAssistLevel);

  return (
    <div
      role="region"
      aria-label="Editor preference onboarding"
      className="shrink-0 border-b border-accent/35 bg-accent/10 px-3 py-2 text-xs text-fg-primary"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Keyboard className="h-3.5 w-3.5 text-accent-hover shrink-0" />
          <span className="font-medium text-fg-primary">
            First time in the editor?
          </span>
          <span className="text-fg-secondary hidden sm:inline">
            Standard keymap is active so typing works immediately.
          </span>
        </div>

        <button
          type="button"
          aria-label="Dismiss editor setup banner"
          onClick={() =>
            onDismiss({ vimEnabled: selectedVim, defaultAssistLevel: selectedAssist })
          }
          className="rounded p-0.5 text-fg-muted hover:bg-hover hover:text-fg-primary"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
            Keymap
          </span>
          <div className="inline-flex rounded-md border border-border-strong bg-surface p-0.5">
            <button
              type="button"
              aria-pressed={!selectedVim}
              onClick={() => setSelectedVim(false)}
              className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                !selectedVim
                  ? "bg-accent text-white"
                  : "text-fg-muted hover:text-fg-primary"
              }`}
            >
              Standard (VS Code)
            </button>
            <button
              type="button"
              aria-pressed={selectedVim}
              onClick={() => setSelectedVim(true)}
              className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                selectedVim
                  ? "bg-accent text-white"
                  : "text-fg-muted hover:text-fg-primary"
              }`}
            >
              Vim
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
            Default Assist
          </span>
          <div className="inline-flex rounded-md border border-border-strong bg-surface p-0.5">
            {(["L1", "L2", "L3"] as const).map((lvl) => {
              const meta = AssistLevelMeta(lvl);
              const active = selectedAssist === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedAssist(lvl)}
                  title={meta.description}
                  className={`rounded px-2 py-0.5 font-mono text-[11px] font-medium transition-colors ${
                    active
                      ? "bg-elevated text-fg-primary border border-border-strong"
                      : "text-fg-muted hover:text-fg-primary border border-transparent"
                  }`}
                >
                  {meta.label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            onApply({ vimEnabled: selectedVim, defaultAssistLevel: selectedAssist })
          }
          className="ml-auto rounded-md bg-accent px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-accent-hover transition-colors"
        >
          Save Preference
        </button>
      </div>
      <p className="text-xs text-fg-muted">
        {AssistLevelMeta(selectedAssist).description}
      </p>
    </div>
  );
}
