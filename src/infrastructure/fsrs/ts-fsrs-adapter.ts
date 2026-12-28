import {
  FSRS,
  Rating,
  State,
  createEmptyCard,
  generatorParameters,
  type Card as TsFsrsCard,
  type Grade,
} from "ts-fsrs";
import type {
  FsrsCardState,
  FsrsRating,
  FsrsStateRecord,
} from "@/core/contracts";
import type { FsrsPort, FsrsScheduleResult } from "@/core/ports";

export const PINNED_SCHEDULER_VERSION = "ts-fsrs@6.0.1";

const STATE_TO_DOMAIN: Record<State, FsrsCardState> = {
  [State.New]: "new",
  [State.Learning]: "learning",
  [State.Review]: "review",
  [State.Relearning]: "relearning",
};

const DOMAIN_TO_STATE: Record<FsrsCardState, State> = {
  new: State.New,
  learning: State.Learning,
  review: State.Review,
  relearning: State.Relearning,
};

const RATING_TO_TS_FSRS: Record<FsrsRating, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

const ALL_RATINGS: readonly FsrsRating[] = ["again", "hard", "good", "easy"];

export interface TsFsrsAdapterOptions {
  requestRetention?: number;
  maximumInterval?: number;
  enableFuzz?: boolean;
  enableShortTerm?: boolean;
}

function computeElapsedDays(lastReviewIso: string | null, now: Date): number {
  if (!lastReviewIso) return 0;
  const lastMs = Date.parse(lastReviewIso);
  if (Number.isNaN(lastMs)) return 0;
  const diffDays = (now.getTime() - lastMs) / 86_400_000;
  return diffDays > 0 ? Number(diffDays.toFixed(6)) : 0;
}

function toTsFsrsCard(record: FsrsStateRecord): TsFsrsCard {
  return {
    due: new Date(record.due),
    stability: record.stability,
    difficulty: record.difficulty,
    scheduled_days: record.scheduledDays,
    learning_steps: record.learningSteps,
    reps: record.reps,
    lapses: record.lapses,
    state: DOMAIN_TO_STATE[record.state],
    last_review: record.lastReview ? new Date(record.lastReview) : undefined,
  };
}

export class TsFsrsAdapter implements FsrsPort {
  public readonly schedulerVersion = PINNED_SCHEDULER_VERSION;
  public readonly schedulerConfigJson: string;
  private readonly scheduler: FSRS;

  constructor(options: TsFsrsAdapterOptions = {}) {
    const params = generatorParameters({
      request_retention: options.requestRetention ?? 0.9,
      maximum_interval: options.maximumInterval ?? 36500,
      enable_fuzz: options.enableFuzz ?? false,
      enable_short_term: options.enableShortTerm ?? true,
    });
    this.scheduler = new FSRS(params);
    this.schedulerConfigJson = JSON.stringify({
      library: "ts-fsrs",
      version: "6.0.1",
      request_retention: params.request_retention,
      maximum_interval: params.maximum_interval,
      enable_fuzz: params.enable_fuzz,
      enable_short_term: params.enable_short_term,
    });
  }

  createInitialState(reviewItemId: string, now: Date): FsrsStateRecord {
    const empty = createEmptyCard(now);
    const nowIso = now.toISOString();
    return {
      reviewItemId,
      state: STATE_TO_DOMAIN[empty.state],
      due: empty.due.toISOString(),
      stability: empty.stability,
      difficulty: empty.difficulty,
      elapsedDays: 0,
      scheduledDays: empty.scheduled_days,
      learningSteps: empty.learning_steps,
      reps: empty.reps,
      lapses: empty.lapses,
      lastReview: null,
      schedulerVersion: this.schedulerVersion,
      schedulerConfigJson: this.schedulerConfigJson,
      version: 1,
      updatedAt: nowIso,
    };
  }

  schedule(
    current: FsrsStateRecord,
    rating: FsrsRating,
    now: Date,
  ): FsrsScheduleResult {
    const card = toTsFsrsCard(current);
    const grade = RATING_TO_TS_FSRS[rating];
    const result = this.scheduler.next(card, now, grade);
    const elapsedDays = computeElapsedDays(current.lastReview, now);
    const scheduledDays = result.card.scheduled_days;

    const nextState: FsrsStateRecord = {
      reviewItemId: current.reviewItemId,
      state: STATE_TO_DOMAIN[result.card.state],
      due: result.card.due.toISOString(),
      stability: result.card.stability,
      difficulty: result.card.difficulty,
      elapsedDays,
      scheduledDays,
      learningSteps: result.card.learning_steps,
      reps: result.card.reps,
      lapses: result.card.lapses,
      lastReview: result.card.last_review
        ? result.card.last_review.toISOString()
        : now.toISOString(),
      schedulerVersion: this.schedulerVersion,
      schedulerConfigJson: this.schedulerConfigJson,
      version: current.version + 1,
      updatedAt: now.toISOString(),
    };

    return {
      nextState,
      scheduledDays,
      elapsedDays,
    };
  }

  previewRatings(
    current: FsrsStateRecord,
    now: Date,
  ): Record<FsrsRating, FsrsScheduleResult> {
    const out = {} as Record<FsrsRating, FsrsScheduleResult>;
    for (const rating of ALL_RATINGS) {
      out[rating] = this.schedule(current, rating, now);
    }
    return out;
  }
}
