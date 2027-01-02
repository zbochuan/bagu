import type {
  AppSettingsRecord,
  AssessmentRecord,
  CardRecord,
  CardSnapshotRecord,
  CardType,
  Cheatsheet,
  DebriefSummary,
  ExaminerMessageRecord,
  FsrsRating,
  FsrsReviewLogRecord,
  FsrsStateRecord,
  HintTier,
  ObservationRecord,
  PersonalTakeawayRecord,
  PrivacyPolicy,
  ReviewItem,
  RunnerResult,
  SessionMode,
  SessionRecord,
  Strictness,
  WeaknessItemRecord,
} from "@/core/contracts";
import type { StudyEntry } from "@/core/ports";
import type { CramSheetData } from "@/core/cram";
import type { DailyPlanResult } from "@/core/scheduling";
import type { Locale } from "./i18n";

export interface DueQueueEntry {
  reviewItem: ReviewItem;
  fsrsState: FsrsStateRecord;
  card: CardRecord;
  isDue: boolean;
  isOverdue: boolean;
}

export interface TransferMetric {
  assessedCount: number;
  passedCount: number;
  checkedCount: number;
  confirmedCount: number;
  passRate: number | null;
  confirmedRate: number | null;
  label: string;
}

export interface CommandCenterData {
  activity: StudyEntry[];
  firstActivityAt: string | null;
  lastActivityAt: string | null;
  tracks: Array<{ tab: string; label: string; studied: number; passed: number; total: number }>;
  activeSession: {
    session: SessionRecord;
    card: CardRecord;
  } | null;
  dueQueue: DueQueueEntry[];
  starterCard: CardRecord | null;
  dailyPlan: DailyPlanResult;
  recentSessions: Array<{
    session: SessionRecord;
    card: CardRecord | null;
  }>;
  weaknesses: WeaknessItemRecord[];
  transferMetric: TransferMetric;
  privacyPolicy: PrivacyPolicy;
  stats: {
    totalCards: number;
    dueCount: number;
    activeWeaknesses: number;
    totalCompletedSessions: number;
    hotPassed: number;
  };
}

export interface ActiveDraftSummary {
  sessionId: string;
  stage: string;
  mode: SessionMode;
  version: number;
  updatedAt: string;
  elapsedSeconds: number;
  count: number;
}

export interface QueueProgress {
  completedToday: number;
  dueRemaining: number;
  totalToday: number;
}

export interface NextDuePreview {
  reviewItemId: string;
  cardId: string;
  cardTitle: string;
  cardType: CardType;
  prompt: string;
  targetType: "card" | "skill_task";
  isOverdue: boolean;
}

export interface CompletionSummary {
  priorScheduledDays: number | null;
  priorIntervalSeconds: number | null;
  priorReps: number | null;
  nextIntervalSeconds: number | null;
  nextScheduledDays: number | null;
  rating: FsrsRating | null;
  queueProgress: QueueProgress | null;
  nextDue: NextDuePreview | null;
}

export interface SessionDetailData {
  session: SessionRecord;
  card: CardRecord;
  snapshot: CardSnapshotRecord;
  reviewItem: ReviewItem | null;
  fsrsState: FsrsStateRecord | null;
  fsrsPreview: Record<FsrsRating, { scheduledDays: number; elapsedDays: number; intervalSeconds: number | null }> | null;
  completionSummary: CompletionSummary | null;
  observations: ObservationRecord[];
  messages: ExaminerMessageRecord[];
  assessments: AssessmentRecord[];
  debrief: DebriefSummary | null;
  latestRun: RunnerResult | null;
  latestRunObservationId: string | null;
  weaknesses: WeaknessItemRecord[];
  takeaways: PersonalTakeawayRecord[];
  drillMatches: Record<string, { cardId: string; title: string; type: CardType }>;
  knownSkillIds: string[];
  privacyPolicy: PrivacyPolicy;
  vimEnabled: boolean;
  cheatsheets: Cheatsheet[];
}

export interface HistoryData {
  sessions: Array<{
    session: SessionRecord;
    card: CardRecord | null;
    assessments: AssessmentRecord[];
    reviewLog: FsrsReviewLogRecord | null;
    reviewIntervalSeconds: number | null;
  }>;
  weaknesses: WeaknessItemRecord[];
  takeaways: PersonalTakeawayRecord[];
  fsrsLogs: FsrsReviewLogRecord[];
  transferMetric: TransferMetric;
  cram: CramSheetData;
}

export interface ApiErrorShape {
  error: string;
  code?: string;
  details?: unknown;
}

export function cardTypeRoute(type: CardType, sessionId?: string): string {
  const base =
    type === "syntax_drill"
      ? "/drills"
      : type === "bagu"
        ? "/bagu"
        : "/coding";
  return sessionId ? `${base}/${encodeURIComponent(sessionId)}` : base;
}

export function libraryCardRoute({ cardType, cardId, cardDomain }: {
  cardType: CardType;
  cardId?: string;
  cardDomain?: string;
}): string {
  const course = cardDomain ? cardDomain === "python_basics" : cardId?.startsWith("pycourse.");
  const tab = cardType === "leetcode" ? "algorithms"
    : cardType === "bagu" ? "theory"
    : cardType === "syntax_drill" ? (course ? "python-course" : "drills")
    : "ai-coding";
  return `/library?tab=${tab}` + (cardId ? `&card=${encodeURIComponent(cardId)}` : "");
}

export function formatStageLabel(stage: string): string {
  return stage
    .split("_")
    .map((p) => p.charAt(0) + p.slice(1).toLowerCase())
    .join(" ");
}

export function formatCardTypeLabel(type: CardType): string {
  switch (type) {
    case "ai_coding":
      return "AI Coding";
    case "leetcode":
      return "Algorithm";
    case "syntax_drill":
      return "Syntax Drill";
    case "bagu":
      return "Bagu Theory";
  }
}

export function formatRelativeDue(iso: string): string {
  const target = new Date(iso).getTime();
  if (Number.isNaN(target)) return iso;
  const diffMs = target - Date.now();
  const absMin = Math.round(Math.abs(diffMs) / 60_000);
  if (absMin < 1) return diffMs <= 0 ? "Due now" : "In <1m";
  if (absMin < 60) return diffMs <= 0 ? `${absMin}m overdue` : `In ${absMin}m`;
  const absHr = Math.round(absMin / 60);
  if (absHr < 24) return diffMs <= 0 ? `${absHr}h overdue` : `In ${absHr}h`;
  const absDay = Math.round(absHr / 24);
  return diffMs <= 0 ? `${absDay}d overdue` : `In ${absDay}d`;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export function dateLocale(locale: Locale) {
  return locale === "zh" ? "zh-CN" : "en-US";
}

export function formatShortDate(iso: string | null, locale: Locale): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(dateLocale(locale), {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatReviewInterval(
  days: number,
  intervalSeconds: number | null,
  scale: "compact" | "days" = "compact",
): string {
  if (!Number.isFinite(days) || days < 0) return "—";
  if (days < 1) {
    const seconds = intervalSeconds ?? Math.round(days * 86400);
    if (!Number.isInteger(seconds) || seconds <= 0 || seconds >= 86400) return "<1d";
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds / 60) % 60;
    const remainder = seconds % 60;
    return (hours ? `${hours}h` : "") + (minutes ? `${minutes}m` : "") + (remainder ? `${remainder}s` : "");
  }
  if (scale === "days" || days < 30) return `${Math.round(days)}d`;
  const months = days / 30;
  if (months < 12) return `${months.toFixed(1)}mo`;
  return `${(days / 365).toFixed(1)}y`;
}

const DOMAIN_LABELS: Record<string, string> = {
  ai_coding: "AI Coding",
  algorithms: "Algorithms",
  python_basics: "Python 2h Course",
  transformers: "Transformers",
  distributed_training: "Distributed Training",
  cuda: "CUDA",
  rag: "RAG",
  serving: "Serving",
  fine_tuning: "Fine-Tuning",
  inference: "Inference",
  systems: "Systems",
};

export function formatDomainLabel(domain: string): string {
  const key = domain.trim().toLowerCase();
  if (!key) return "";
  if (Object.hasOwn(DOMAIN_LABELS, key)) return DOMAIN_LABELS[key]!;
  return key
    .split(/[_-]+/)
    .filter(Boolean)
    .map((word) => word[0]!.toUpperCase() + word.slice(1))
    .join(" ");
}

export interface StartSessionPayload {
  cardId: string;
  mode?: SessionMode;
  strictness?: Strictness;
  assistLevel?: "L1" | "L2" | "L3";
  reviewItemId?: string | null;
  parentSessionId?: string | null;
}

export type HintRequestPayload = {
  tier: HintTier;
  draftCode?: string;
  draftAnswer?: string;
  expectedVersion?: number;
};

export type SettingsUpdatePayload = Partial<
  Omit<AppSettingsRecord, "updatedAt">
>;
