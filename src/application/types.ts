import type {
  AppSettingsRecord,
  AssessmentRecord,
  AssessmentVerdict,
  AssistLevel,
  CardRecord,
  CardSnapshotRecord,
  CardType,
  CompletionRequest,
  CompletionResult,
  DebriefSummary,
  EndReason,
  ExaminerMessageRecord,
  FsrsRating,
  FsrsReviewLogRecord,
  FsrsStateRecord,
  HintTier,
  ObservationEventType,
  ObservationRecord,
  PersonalTakeawayRecord,
  PrivacyPolicy,
  ProviderConfig,
  ReviewItem,
  RunnerResult,
  SessionMode,
  SessionRecord,
  SessionStage,
  Strictness,
  WeaknessItemRecord,
} from "@/core/contracts";
import type { TransferMetric } from "@/core/assessment";
import type { CramSheetData } from "@/core/cram";
import type { StudyEntry } from "@/core/ports";
import type { DailyPlanResult, DueQueueEntry } from "@/core/scheduling";

export interface StartSessionInput {
  reuseDraft?: boolean | "independent";
  excludedDraftId?: string;
  cardId: string;
  reviewItemId?: string | null;
  parentSessionId?: string | null;
  mode?: SessionMode;
  strictness?: Strictness;
  assistLevel?: AssistLevel;
}

export interface StartSessionResult {
  session: SessionRecord;
  card: CardRecord;
  snapshot: CardSnapshotRecord;
  reviewItem: ReviewItem | null;
}

export interface CheckpointDraftInput {
  sessionId: string;
  expectedVersion?: number;
  draftCode?: string;
  draftAnswer?: string;
  elapsedSeconds?: number;
  assistLevel?: AssistLevel;
}

export interface RecordObservationInput {
  sessionId: string;
  eventType: ObservationEventType;
  payload?: Record<string, unknown>;
}

export interface RunCodeInput {
  sessionId: string;
  code: string;
  expectedVersion?: number;
  operationId?: string;
  timeoutMs?: number;
}

export interface RunCodeResult {
  stale: boolean;
  discardedReason?: string;
  operationId: string;
  draftVersion: number;
  session: SessionRecord;
  runnerResult: RunnerResult;
  observation: ObservationRecord | null;
}

export interface AssistantOptions {
  signal?: AbortSignal;
  onText?: (delta: string) => void;
  onPhase?: (phase: "generating" | "validating") => void;
}

export interface RequestHintInput extends AssistantOptions {
  sessionId: string;
  tier: HintTier;
  expectedVersion?: number;
  operationId?: string;
}

export interface RequestHintResult {
  stale: boolean;
  discardedReason?: string;
  operationId: string;
  draftVersion: number;
  session: SessionRecord;
  message: ExaminerMessageRecord | null;
  observation: ObservationRecord | null;
  isFallback: boolean;
}

export interface SubmitAnswerInput extends AssistantOptions {
  sessionId: string;
  answer: string;
  intent?: "answer" | "question";
  locale?: "en" | "zh";
  expectedVersion?: number;
  operationId?: string;
  skipRemainingProbes?: boolean;
}

export interface SubmitAnswerResult {
  stale: boolean;
  discardedReason?: string;
  operationId: string;
  draftVersion: number;
  session: SessionRecord;
  userMessage: ExaminerMessageRecord | null;
  examinerMessage: ExaminerMessageRecord | null;
  observation: ObservationRecord | null;
  isFallback: boolean;
}

export interface GiveUpInput {
  sessionId: string;
  expectedVersion?: number;
  openGuidedReview?: boolean;
}

export interface GiveUpResult {
  session: SessionRecord;
  solutionCode: string | null;
  observation: ObservationRecord;
  examinerMessage: ExaminerMessageRecord | null;
}

export interface PauseSessionInput {
  sessionId: string;
  expectedVersion?: number;
  elapsedSeconds?: number;
}

export interface ResumeSessionInput {
  sessionId: string;
  expectedVersion?: number;
  deadlineAtMs?: number | null;
}

export interface DiscardDraftInput {
  sessionId: string;
  expectedVersion?: number;
}

export interface DiscardDraftResult {
  sessionId: string;
  cardId: string;
  discarded: boolean;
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

export interface EvaluateSessionInput extends AssistantOptions {
  sessionId: string;
  expectedVersion?: number;
  operationId?: string;
  preferManual?: boolean;
  manualAssessments?: Array<{
    criterionId: string;
    verdict: AssessmentVerdict;
    rationale?: string;
    evidenceIds?: string[];
  }>;
}

export interface EvaluateSessionResult {
  stale: boolean;
  discardedReason?: string;
  session: SessionRecord;
  debrief: DebriefSummary | null;
  usedFallback: boolean;
}

export interface CompleteSessionInput extends CompletionRequest {}

export interface ManageWeaknessInput {
  weaknessId: string;
  action: "confirm" | "dismiss" | "create_review_item";
  prompt?: string;
  successCondition?: string;
  targetCardId?: string;
}

export interface ManageWeaknessResult {
  weakness: WeaknessItemRecord;
  createdReviewItem: ReviewItem | null;
}

export interface EnrollSkillWeaknessInput {
  skillId: string;
  title: string;
  prompt?: string;
  successCondition?: string;
  targetCardId?: string;
  sessionId?: string;
  taskKey?: string | null;
}

export interface DeleteRawEvidenceInput {
  sessionId: string;
  deleteFsrsHistory?: boolean;
}

export interface DeleteRawEvidenceResult {
  sessionId: string;
  observationsDeleted: number;
  messagesDeleted: number;
  assessmentsInvalidated: number;
  fsrsHistoryPreserved: boolean;
  weaknessesRebuilt: number;
}

export interface SaveTakeawayInput {
  id?: string;
  cardId: string;
  skillId?: string | null;
  sessionId?: string | null;
  note: string;
}

export interface UpdateSettingsInput {
  privacyPolicy?: PrivacyPolicy;
  defaultMode?: SessionMode;
  defaultStrictness?: Strictness;
  defaultAssistLevel?: AssistLevel;
  retentionDays?: number;
  activeProviderId?: string | null;
  providers?: ProviderConfig[];
  vimEnabled?: boolean;
}

export interface CommandCenterOptions {
  budgetMinutes?: number;
  excludeIds?: string[];
  resumeIds?: string[];
  resumeSessionId?: string;
}

export interface CommandCenterData {
  activity: StudyEntry[];
  firstActivityAt: string | null;
  lastActivityAt: string | null;
  tracks: Array<{ tab: string; label: string; studied: number; passed: number; total: number }>;
  activeSession: {
    session: SessionRecord;
    card: CardRecord | null;
    clearedStaleOperationId: string | null;
  } | null;
  dueQueue: DueQueueEntry[];
  starterExercise: CardRecord | null;
  dailyPlan: DailyPlanResult;
  recentSessions: Array<{
    session: SessionRecord;
    cardTitle: string;
    cardType: CardType | null;
  }>;
  weaknesses: WeaknessItemRecord[];
  transferMetric: TransferMetric;
  privacyPolicy: PrivacyPolicy;
  totalActiveCards: number;
  totalCompletedSessions: number;
  hotPassed: number;
}

export interface DrillMatch {
  cardId: string;
  title: string;
  type: CardType;
}

export interface SessionDetailData {
  session: SessionRecord;
  card: CardRecord | null;
  snapshot: CardSnapshotRecord | null;
  reviewItem: ReviewItem | null;
  fsrsState: FsrsStateRecord | null;
  fsrsPreview: Record<FsrsRating, { previewedAt: string; due: string; scheduledDays: number }> | null;
  latestReviewLog: FsrsReviewLogRecord | null;
  queueProgress: QueueProgress | null;
  nextDue: NextDuePreview | null;
  observations: ObservationRecord[];
  messages: ExaminerMessageRecord[];
  assessments: AssessmentRecord[];
  debrief: DebriefSummary | null;
  weaknesses: WeaknessItemRecord[];
  takeaways: PersonalTakeawayRecord[];
  drillMatches: Record<string, DrillMatch>;
  knownSkillIds: string[];
  solutionCodeVisible: string | null;
  clearedStaleOperationId: string | null;
}

export interface CardDetailData {
  card: CardRecord;
  activeSnapshot: CardSnapshotRecord | null;
  reviewItems: ReviewItem[];
  recentSessions: SessionRecord[];
}

export interface HistoryData {
  sessions: Array<{
    session: SessionRecord;
    cardTitle: string;
    cardType: CardType | null;
    assessmentsCount: number;
    hasInvalidatedEvidence: boolean;
  }>;
  assessments: AssessmentRecord[];
  weaknesses: WeaknessItemRecord[];
  takeaways: PersonalTakeawayRecord[];
  reviewLogs: FsrsReviewLogRecord[];
  transferMetric: TransferMetric;
  cram: CramSheetData;
}

export type WorkspaceExportData = import("@/core/contracts/backup").WorkspaceBackup;

export interface BaguApplication {
  // Commands
  startSession(input: StartSessionInput): Promise<StartSessionResult>;
  checkpointDraft(input: CheckpointDraftInput): Promise<SessionRecord>;
  recordObservation(input: RecordObservationInput): Promise<ObservationRecord>;
  runCode(input: RunCodeInput): Promise<RunCodeResult>;
  requestHint(input: RequestHintInput): Promise<RequestHintResult>;
  submitAnswer(input: SubmitAnswerInput): Promise<SubmitAnswerResult>;
  giveUp(input: GiveUpInput): Promise<GiveUpResult>;
  pauseSession(input: PauseSessionInput): Promise<SessionRecord>;
  resumeSession(input: ResumeSessionInput): Promise<SessionRecord>;
  discardDraft(input: DiscardDraftInput): Promise<DiscardDraftResult>;
  evaluateSession(input: EvaluateSessionInput): Promise<EvaluateSessionResult>;
  completeSession(input: CompleteSessionInput): Promise<CompletionResult>;
  manageWeakness(input: ManageWeaknessInput): Promise<ManageWeaknessResult>;
  enrollSkillWeakness(
    input: EnrollSkillWeaknessInput,
  ): Promise<ManageWeaknessResult>;
  deleteRawEvidence(
    input: DeleteRawEvidenceInput,
  ): Promise<DeleteRawEvidenceResult>;
  listEvidenceSessionIds(cutoffIso: string): Promise<string[]>;
  restoreWorkspaceData(data: WorkspaceExportData): Promise<void>;
  exportWorkspaceData(): Promise<WorkspaceExportData>;
  saveTakeaway(input: SaveTakeawayInput): Promise<PersonalTakeawayRecord>;
  deleteTakeaway(id: string): Promise<{ deleted: boolean }>;
  listTakeaways(filter?: {
    cardId?: string;
    skillId?: string;
    sessionId?: string;
  }): Promise<PersonalTakeawayRecord[]>;
  updateSettings(input: UpdateSettingsInput): Promise<AppSettingsRecord>;

  // Queries
  passedCardIds(): Promise<string[]>;
  listActiveDrafts(): Promise<SessionRecord[]>;
  getCommandCenter(options?: CommandCenterOptions): Promise<CommandCenterData>;
  getSessionDetail(sessionId: string): Promise<SessionDetailData>;
  listCards(filter?: {
    type?: CardType;
    domain?: string;
    skillId?: string;
    includeArchived?: boolean;
    search?: string;
  }): Promise<CardRecord[]>;
  getCardDetail(cardId: string): Promise<CardDetailData>;
  getHistory(options?: { limit?: number }): Promise<HistoryData>;
  getStudyActivity(fromIso: string, toIso: string): Promise<StudyEntry[]>;
  getSettings(): Promise<AppSettingsRecord>;
}

export type EndReasonInput = EndReason;
export type SessionStageInput = SessionStage;
