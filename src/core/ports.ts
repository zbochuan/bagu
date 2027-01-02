// @see doc/subsystems/session-and-scheduling.md
import type { WorkspaceBackup } from "./contracts/backup";
import type {
  AppSettingsRecord,
  AssessmentRecord,
  CardRecord,
  CardSnapshotRecord,
  CardType,
  EvaluatorRequest,
  EvaluatorResponse,
  ExaminerMessageRecord,
  ExaminerTurnRequest,
  ExaminerTurnResponse,
  FsrsRating,
  FsrsReviewLogRecord,
  FsrsStateRecord,
  ObservationEventType,
  ObservationRecord,
  PersonalTakeawayRecord,
  PrivacyPolicy,
  ProviderConfig,
  ReviewItem,
  ReviewItemStatus,
  RunnerRequest,
  RunnerResult,
  SessionMode,
  SessionRecord,
  SkillRecord,
  SyncMetaRecord,
  WeaknessItemRecord,
} from "./contracts";

export interface ClockPort {
  now(): Date;
  nowIso(): string;
}

export interface IdGeneratorPort {
  nextId(prefix?: string): string;
}

export interface RunnerPort {
  execute(request: RunnerRequest, signal?: AbortSignal): Promise<RunnerResult>;
}

export interface FsrsScheduleResult {
  nextState: FsrsStateRecord;
  scheduledDays: number;
  elapsedDays: number;
}

export interface FsrsPort {
  readonly schedulerVersion: string;
  readonly schedulerConfigJson: string;
  createInitialState(reviewItemId: string, now: Date): FsrsStateRecord;
  schedule(
    current: FsrsStateRecord,
    rating: FsrsRating,
    now: Date,
  ): FsrsScheduleResult;
  previewRatings(
    current: FsrsStateRecord,
    now: Date,
  ): Record<FsrsRating, FsrsScheduleResult>;
}

export interface LlmAdapterOptions {
  provider?: ProviderConfig;
  effectivePolicy: PrivacyPolicy;
  sessionId?: string;
  signal?: AbortSignal;
  onText?: (delta: string) => void;
}

export interface LlmExaminerPort {
  respond(
    request: ExaminerTurnRequest,
    options: LlmAdapterOptions,
  ): Promise<ExaminerTurnResponse>;
}

export interface LlmEvaluatorPort {
  evaluate(
    request: EvaluatorRequest,
    options: LlmAdapterOptions,
  ): Promise<EvaluatorResponse>;
}

export interface CardFilter {
  type?: CardType;
  domain?: string;
  skillId?: string;
  includeArchived?: boolean;
  search?: string;
}

export interface CardRepository {
  findById(cardId: string): Promise<CardRecord | null>;
  findBySlug(slug: string): Promise<CardRecord | null>;
  list(filter?: CardFilter): Promise<CardRecord[]>;
  upsert(card: CardRecord): Promise<void>;
  setArchived(cardId: string, archivedAt: string | null): Promise<void>;
  setCompatibilityFlag(cardId: string, flagged: boolean): Promise<void>;
}

export interface CardSnapshotRepository {
  findByDigest(digest: string): Promise<CardSnapshotRecord | null>;
  insertIfAbsent(snapshot: CardSnapshotRecord): Promise<void>;
  listByCardId(cardId: string): Promise<CardSnapshotRecord[]>;
}

export interface SkillRepository {
  findById(skillId: string): Promise<SkillRecord | null>;
  list(): Promise<SkillRecord[]>;
  upsert(skill: SkillRecord): Promise<void>;
  replaceCardSkills(cardId: string, skillIds: string[]): Promise<void>;
  getSkillIdsForCard(cardId: string): Promise<string[]>;
}

export interface ReviewItemRepository {
  findById(id: string): Promise<ReviewItem | null>;
  findActiveByTaskKey(taskKey: string): Promise<ReviewItem | null>;
  listByCardId(cardId: string): Promise<ReviewItem[]>;
  listDue(nowIso: string, limit?: number): Promise<Array<ReviewItem & { fsrsState: FsrsStateRecord }>>;
  reviewedCardIds(): Promise<string[]>;
  listByStatus(status: ReviewItemStatus): Promise<ReviewItem[]>;
  listAll(): Promise<ReviewItem[]>;
  upsert(item: ReviewItem): Promise<void>;
  updateStatus(id: string, status: ReviewItemStatus, updatedAt: string): Promise<void>;
  updateStatusForCard(cardId: string, status: ReviewItemStatus, updatedAt: string): Promise<void>;
}

export interface FsrsRepository {
  deleteLogsForSession(sessionId: string): Promise<void>;
  getState(reviewItemId: string): Promise<FsrsStateRecord | null>;
  upsertState(state: FsrsStateRecord): Promise<void>;
  findLogBySessionAndItem(
    sessionId: string,
    reviewItemId: string,
  ): Promise<FsrsReviewLogRecord | null>;
  appendLog(log: FsrsReviewLogRecord): Promise<void>;
  listLogs(options?: { reviewItemId?: string; limit?: number }): Promise<FsrsReviewLogRecord[]>;
  listLogsByRatings(ratings: FsrsRating[]): Promise<FsrsReviewLogRecord[]>;
}

export type TransferEvidence = Pick<AssessmentRecord,
  "cardId" | "skillId" | "sessionId" | "required" | "verdict" | "evidenceInvalidated"
> & { startedAt: string; taskKey: string };

export type StudyEntry = {
  sessionId: string;
  cardId: string;
  cardTitle: string;
  cardType: CardType;
  endedAt: string;
  elapsedSeconds: number;
  mode: SessionMode;
  independentPass: boolean;
  solutionExposed: boolean;
};

export interface SessionRepository {
  listUnassistedTransferEvidence(skillIds: string[]): Promise<TransferEvidence[]>;
  firstSolutionReveals(): Promise<Array<{ taskKey: string; revealedAt: string }>>;
  studyActivity(fromIso: string, toIso: string): Promise<StudyEntry[]>;
  completionStats(): Promise<{
    totalCompletedSessions: number;
    firstActivityAt: string | null;
    lastActivityAt: string | null;
  }>;
  countCompletedSince(sinceIso: string): Promise<number>;
  passedCardIds(): Promise<string[]>;
  studiedCards(): Promise<Array<{ cardId: string; practiced: boolean }>>;
  listIdsUpdatedThrough(cutoffIso: string): Promise<string[]>;
  findById(sessionId: string): Promise<SessionRecord | null>;
  findActive(): Promise<SessionRecord | null>;
  listActive(): Promise<SessionRecord[]>;
  listRecent(limit?: number, options?: { includeAllDrafts?: boolean }): Promise<SessionRecord[]>;
  listByCardId(cardId: string): Promise<SessionRecord[]>;
  insert(session: SessionRecord): Promise<void>;
  update(session: SessionRecord, expectedVersion: number): Promise<boolean>;
  deleteIfIncomplete(sessionId: string): Promise<boolean>;
}

export interface ObservationRepository {
  insert(observation: ObservationRecord): Promise<void>;
  findById(id: string): Promise<ObservationRecord | null>;
  listBySessionId(
    sessionId: string,
    options?: { includeDeleted?: boolean },
  ): Promise<ObservationRecord[]>;
  listByEventType(eventType: ObservationEventType): Promise<ObservationRecord[]>;
  softDeleteBefore(cutoffIso: string): Promise<number>;
  softDeleteBySession(sessionId: string): Promise<number>;
  deleteBySession(sessionId: string): Promise<number>;
}

export interface MessageRepository {
  insert(message: ExaminerMessageRecord): Promise<void>;
  listBySessionId(
    sessionId: string,
    options?: { includeDeleted?: boolean },
  ): Promise<ExaminerMessageRecord[]>;
  softDeleteBySession(sessionId: string): Promise<number>;
  deleteBySession(sessionId: string): Promise<number>;
}

export interface AssessmentRepository {
  insertMany(assessments: AssessmentRecord[]): Promise<void>;
  listBySessionId(sessionId: string): Promise<AssessmentRecord[]>;
  listBySkillId(skillId: string): Promise<AssessmentRecord[]>;
  listAll(): Promise<AssessmentRecord[]>;
  markEvidenceInvalidatedBySession(sessionId: string): Promise<void>;
}

export interface WeaknessRepository {
  findById(id: string): Promise<WeaknessItemRecord | null>;
  findBySkillId(skillId: string): Promise<WeaknessItemRecord | null>;
  list(options?: { statuses?: WeaknessItemRecord["status"][] }): Promise<WeaknessItemRecord[]>;
  upsert(item: WeaknessItemRecord): Promise<void>;
}

export interface SettingsRepository {
  get(): Promise<AppSettingsRecord>;
  save(settings: AppSettingsRecord): Promise<void>;
}

export interface SyncMetaRepository {
  get(key: string): Promise<SyncMetaRecord | null>;
  set(key: string, value: string, updatedAt: string): Promise<void>;
}

export interface TakeawayRepository {
  findById(id: string): Promise<PersonalTakeawayRecord | null>;
  list(options?: {
    cardId?: string;
    skillId?: string;
    sessionId?: string;
  }): Promise<PersonalTakeawayRecord[]>;
  upsert(item: PersonalTakeawayRecord): Promise<void>;
  detachSession(sessionId: string): Promise<void>;
  deleteById(id: string): Promise<boolean>;
}

export interface RepositoryBundle {
  backup: {
    read(exportedAt: string): Promise<WorkspaceBackup>;
    replace(data: WorkspaceBackup): Promise<void>;
  };
  cards: CardRepository;
  snapshots: CardSnapshotRepository;
  skills: SkillRepository;
  reviewItems: ReviewItemRepository;
  fsrs: FsrsRepository;
  sessions: SessionRepository;
  observations: ObservationRepository;
  messages: MessageRepository;
  assessments: AssessmentRepository;
  weaknesses: WeaknessRepository;
  takeaways: TakeawayRepository;
  settings: SettingsRepository;
  syncMeta: SyncMetaRepository;
}

export interface UnitOfWorkPort {
  runInTransaction<T>(fn: (repos: RepositoryBundle) => T | Promise<T>): Promise<T>;
}
