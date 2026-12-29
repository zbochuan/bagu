import type {
  ExaminerMessageRecord,
  ObservationRecord,
  RunnerResult,
} from "@/core/contracts";
import type { Locale } from "@/components/lib/i18n";

export type EvidenceTarget =
  | {
      kind: "message";
      id: string;
      label: string;
      detail?: string;
      role: "user" | "examiner" | "system";
      turnIndex?: number;
    }
  | {
      kind: "run";
      id: string;
      label: string;
      detail?: string;
      runNumber: number;
      verdict?: string;
      runnerResult?: RunnerResult;
    }
  | {
      kind: "observation";
      id: string;
      label: string;
      detail?: string;
      eventType: string;
    }
  | {
      kind: "unknown";
      id: string;
      label: string;
      detail?: string;
    };

function truncate(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function safeParseJson<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

const HINT_LABELS: Record<Locale, Record<string, string>> = {
  en: {
    intuition: "Intuition",
    key_api: "Key API",
    pseudocode: "Pseudocode",
  },
  zh: {
    intuition: "思路",
    key_api: "关键 API",
    pseudocode: "伪代码",
  },
};

export function buildEvidenceMap(
  observations: ObservationRecord[],
  messages: ExaminerMessageRecord[],
  locale: Locale = "en",
): Map<string, EvidenceTarget> {
  const map = new Map<string, EvidenceTarget>();

  const activeMessages = messages
    .filter((m) => m.deletedAt === null)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  let userTurn = 0;
  let examinerProbe = 0;
  for (const msg of activeMessages) {
    if (msg.role === "user") {
      userTurn++;
      map.set(msg.id, {
        kind: "message",
        id: msg.id,
        role: "user",
        turnIndex: userTurn,
        label: locale === "zh" ? `第 ${userTurn} 轮回答` : `Turn ${userTurn} Answer`,
        detail: truncate(msg.content, 120),
      });
    } else if (msg.role === "examiner" && msg.hintTier) {
      const tierText = HINT_LABELS[locale][msg.hintTier] ?? msg.hintTier;
      map.set(msg.id, {
        kind: "message",
        id: msg.id,
        role: "examiner",
        label: locale === "zh" ? `提示 · ${tierText}` : `Hint · ${tierText}`,
        detail: truncate(msg.content, 120),
      });
    } else if (msg.role === "examiner") {
      examinerProbe++;
      map.set(msg.id, {
        kind: "message",
        id: msg.id,
        role: "examiner",
        turnIndex: examinerProbe,
        label: locale === "zh" ? `考官追问 ${examinerProbe}` : `Examiner Probe ${examinerProbe}`,
        detail: truncate(msg.content, 120),
      });
    } else {
      map.set(msg.id, {
        kind: "message",
        id: msg.id,
        role: "system",
        label: locale === "zh" ? "系统记录" : "Session Note",
        detail: truncate(msg.content, 120),
      });
    }
  }

  const activeObs = observations
    .filter((o) => o.deletedAt === null)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  let runNumber = 0;
  for (const obs of activeObs) {
    const payload = safeParseJson<{
      verdict?: string;
      passedCount?: number;
      totalCount?: number;
      title?: string;
      tier?: string;
      runnerResult?: RunnerResult;
    }>(obs.payloadJson);

    if (obs.eventType === "code_run") {
      runNumber++;
      const rr = payload?.runnerResult;
      const verdict = payload?.verdict ?? rr?.verdict;
      const passed = payload?.passedCount ?? rr?.cases.filter((c) => c.passed).length;
      const total = payload?.totalCount ?? rr?.cases.length;
      const firstFailed = rr?.cases.find((c) => !c.passed);

      let summary: string;
      if (verdict === "AC") {
        const countPart = total !== undefined && passed !== undefined ? ` (${passed}/${total})` : "";
        summary = locale === "zh" ? `全部通过${countPart}` : `All Passed${countPart}`;
      } else if (firstFailed) {
        const shortName = truncate(firstFailed.name, 24);
        summary = locale === "zh" ? `${shortName} 未通过` : `${shortName} Failed`;
      } else if (verdict) {
        summary = locale === "zh" ? `未通过 (${verdict})` : `${verdict}`;
      } else {
        summary = locale === "zh" ? "代码运行" : "Code Run";
      }

      map.set(obs.id, {
        kind: "run",
        id: obs.id,
        runNumber,
        verdict,
        runnerResult: rr,
        label: locale === "zh" ? `第 ${runNumber} 次运行 · ${summary}` : `Run #${runNumber} · ${summary}`,
        detail: firstFailed
          ? `${firstFailed.name}${firstFailed.message ? ` — ${truncate(firstFailed.message, 80)}` : ""}`
          : rr
            ? `${passed ?? 0}/${total ?? 0} passed · ${Math.round(rr.execution_ms)}ms`
            : undefined,
      });
      continue;
    }

    let label: string;
    let detail: string | undefined;
    switch (obs.eventType) {
      case "syntax_lookup":
        label = payload?.title
          ? locale === "zh"
            ? `速查 · ${truncate(payload.title, 24)}`
            : `Cheatsheet · ${truncate(payload.title, 24)}`
          : locale === "zh"
            ? "查阅速查表"
            : "Cheatsheet Lookup";
        detail = payload?.title;
        break;
      case "hint_request": {
        const tier = payload?.tier ? HINT_LABELS[locale][payload.tier] ?? payload.tier : null;
        label = tier
          ? locale === "zh"
            ? `请求提示 · ${tier}`
            : `Hint Requested · ${tier}`
          : locale === "zh"
            ? "请求提示"
            : "Hint Requested";
        break;
      }
      case "solution_reveal":
        label = locale === "zh" ? "查看参考解" : "Solution Viewed";
        break;
      case "assist_change":
        label = locale === "zh" ? "切换辅助档位" : "Assist Level Switched";
        break;
      case "answer_submit":
        label = locale === "zh" ? "提交口头回答" : "Answer Submitted";
        break;
      case "code_snapshot":
        label = locale === "zh" ? "代码快照" : "Code Snapshot";
        break;
      default:
        label = locale === "zh" ? "练习记录" : "Session Event";
        break;
    }

    map.set(obs.id, {
      kind: "observation",
      id: obs.id,
      eventType: obs.eventType,
      label,
      detail,
    });
  }

  return map;
}

export function resolveEvidenceTarget(
  evidenceId: string,
  evidenceMap: Map<string, EvidenceTarget>,
  locale: Locale = "en",
): EvidenceTarget {
  const hit = evidenceMap.get(evidenceId);
  if (hit) return hit;
  return {
    kind: "unknown",
    id: evidenceId,
    label: locale === "zh" ? "已归档记录" : "Archived Record",
    detail: locale === "zh" ? "原始记录已不在当前会话中" : "Original record is no longer available in this session",
  };
}

export function formatSkillLabel(skillId: string): string {
  const segments = skillId.split(".");
  const last = segments[segments.length - 1] ?? skillId;
  return last
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
