"use client";

import React from "react";
import { Shield, ShieldAlert, ShieldCheck, Wifi, WifiOff } from "lucide-react";
import type { AssistantStatus } from "@/core/assistant-status";
import type {
  AssessmentVerdict,
  AssistLevel,
  CardType,
  Difficulty,
  PrivacyPolicy,
  RunVerdict,
  WeaknessStatus,
} from "@/core/contracts";
import { useLocale } from "@/components/lib/i18n";
import { formatCardTypeLabel, formatPrivacyLabel } from "@/components/lib/ui-types";

export function PrivacyBadge({
  policy,
  compact = false,
}: {
  policy: PrivacyPolicy;
  compact?: boolean;
}) {
  const { t } = useLocale();
  const styles =
    policy === "local_only"
      ? "border-pass/30 bg-pass/10 text-pass"
      : policy === "cloud_minimal"
        ? "border-info/30 bg-info/10 text-info"
        : "border-warn/30 bg-warn/10 text-warn";
  const Icon =
    policy === "local_only"
      ? ShieldCheck
      : policy === "cloud_minimal"
        ? Shield
        : ShieldAlert;

  const localizedLabel =
    policy === "local_only"
      ? t("privacy.local_only")
      : policy === "cloud_minimal"
        ? t("privacy.cloud_minimal")
        : t("privacy.cloud_full");

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap ${styles}`}
      title={`${formatPrivacyLabel(policy)}`}
    >
      <Icon className="h-3 w-3 shrink-0" />
      {compact ? localizedLabel.split(" ")[0] : localizedLabel}
    </span>
  );
}

export function AssistantStatusBadge({
  status,
  compact = false,
}: {
  status: AssistantStatus;
  compact?: boolean;
}) {
  const online = status.mode === "online";
  const label = online
    ? compact
      ? status.model || "Online"
      : `AI: ${status.model || status.providerName || "Online"}`
    : compact
      ? "Offline"
      : "Offline · Manual";
  const title = online
    ? `Active model: ${status.providerName ?? status.kind ?? "Provider"} (${status.model ?? "default"})`
    : status.reason ?? "No usable model configured. Using offline hints and manual debrief.";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap max-w-[180px] ${
        online
          ? "border-accent-cyan/35 bg-accent-cyan/10 text-accent-cyan"
          : "border-border-strong bg-elevated text-fg-muted"
      }`}
      title={title}
    >
      {online ? (
        <Wifi className="h-3 w-3 shrink-0" />
      ) : (
        <WifiOff className="h-3 w-3 shrink-0" />
      )}
      <span className="truncate">{label}</span>
    </span>
  );
}

export function DifficultyBadge({ difficulty }: { difficulty: Difficulty }) {
  const styles =
    difficulty === "easy"
      ? "border-pass/30 bg-pass/10 text-pass"
      : difficulty === "medium"
        ? "border-warn/30 bg-warn/10 text-warn"
        : "border-fail/30 bg-fail/10 text-fail";
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider ${styles}`}
    >
      {difficulty}
    </span>
  );
}

export function CardTypeBadge({ type }: { type: CardType }) {
  const styles =
    type === "ai_coding"
      ? "border-accent/35 bg-accent/10 text-accent-hover"
      : type === "leetcode"
        ? "border-info/35 bg-info/10 text-info"
        : type === "syntax_drill"
          ? "border-accent-cyan/35 bg-accent-cyan/10 text-accent-cyan"
          : "border-warn/35 bg-warn/10 text-warn";
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-wide whitespace-nowrap ${styles}`}
    >
      {formatCardTypeLabel(type)}
    </span>
  );
}

export function RunVerdictBadge({ verdict }: { verdict: RunVerdict }) {
  const styles =
    verdict === "AC"
      ? "border-pass/40 bg-pass/15 text-pass"
      : verdict === "WA"
        ? "border-fail/40 bg-fail/15 text-fail"
        : verdict === "TLE"
          ? "border-warn/40 bg-warn/15 text-warn"
          : "border-fail/40 bg-fail/10 text-fail";
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-xs font-semibold ${styles}`}
    >
      {verdict}
    </span>
  );
}

export function AssessmentVerdictBadge({ verdict }: { verdict: AssessmentVerdict }) {
  const styles =
    verdict === "pass"
      ? "border-pass/35 bg-pass/10 text-pass"
      : verdict === "partial"
        ? "border-warn/35 bg-warn/10 text-warn"
        : verdict === "fail"
          ? "border-fail/35 bg-fail/10 text-fail"
          : "border-border-strong bg-elevated text-fg-muted";
  const label =
    verdict === "pass"
      ? "PASS"
      : verdict === "partial"
        ? "PARTIAL"
        : verdict === "fail"
          ? "FAIL"
          : "UNASSESSED";
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider ${styles}`}
    >
      {label}
    </span>
  );
}

export function WeaknessStatusBadge({ status }: { status: WeaknessStatus }) {
  const styles =
    status === "confirmed"
      ? "border-fail/35 bg-fail/10 text-fail"
      : status === "proposed"
        ? "border-warn/35 bg-warn/10 text-warn"
        : status === "improving"
          ? "border-info/35 bg-info/10 text-info"
          : status === "resolved"
            ? "border-pass/35 bg-pass/10 text-pass"
            : "border-border-subtle bg-elevated text-fg-muted";
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider ${styles}`}
    >
      {status}
    </span>
  );
}

export function AssistLevelMeta(level: AssistLevel): {
  label: string;
  shortLabel: string;
  description: string;
  cheatsheetVisible: boolean;
  autocompleteMode: "curated" | "local" | "none";
  lintEnabled: boolean;
} {
  switch (level) {
    case "L1":
      return {
        label: "L1 · Full Hints",
        shortLabel: "L1",
        description: "Curated Python/NumPy/PyTorch completions, syntax lint & cheatsheet",
        cheatsheetVisible: true,
        autocompleteMode: "curated",
        lintEnabled: true,
      };
    case "L2":
      return {
        label: "L2 · OA Mode",
        shortLabel: "L2",
        description: "Autocomplete for keywords & local names, no lint, cheatsheet available",
        cheatsheetVisible: true,
        autocompleteMode: "local",
        lintEnabled: false,
      };
    case "L3":
      return {
        label: "L3 · Whiteboard",
        shortLabel: "L3",
        description: "Syntax highlighting only — no autocomplete, no lint, cheatsheet closed",
        cheatsheetVisible: false,
        autocompleteMode: "none",
        lintEnabled: false,
      };
  }
}
