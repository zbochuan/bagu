import { backupRepository } from "./backup";
import type { RepositoryBundle, UnitOfWorkPort } from "@/core/ports";
import type { BaguDb } from "../client";
import {
  DrizzleCardRepository,
  DrizzleCardSnapshotRepository,
  DrizzleSkillRepository,
} from "./card-repository";
import {
  DrizzleFsrsRepository,
  DrizzleReviewItemRepository,
} from "./review-repository";
import {
  DrizzleMessageRepository,
  DrizzleObservationRepository,
  DrizzleSessionRepository,
} from "./session-repository";
import {
  DrizzleAssessmentRepository,
  DrizzleWeaknessRepository,
} from "./assessment-repository";
import { DrizzleTakeawayRepository } from "./takeaway-repository";
import {
  DrizzleSettingsRepository,
  DrizzleSyncMetaRepository,
} from "./settings-repository";
import type { DbExecutor } from "./utils";

export function createRepositoryBundle(db: DbExecutor): RepositoryBundle {
  return {
    backup: backupRepository(db),
    cards: new DrizzleCardRepository(db),
    snapshots: new DrizzleCardSnapshotRepository(db),
    skills: new DrizzleSkillRepository(db),
    reviewItems: new DrizzleReviewItemRepository(db),
    fsrs: new DrizzleFsrsRepository(db),
    sessions: new DrizzleSessionRepository(db),
    observations: new DrizzleObservationRepository(db),
    messages: new DrizzleMessageRepository(db),
    assessments: new DrizzleAssessmentRepository(db),
    weaknesses: new DrizzleWeaknessRepository(db),
    takeaways: new DrizzleTakeawayRepository(db),
    settings: new DrizzleSettingsRepository(db),
    syncMeta: new DrizzleSyncMetaRepository(db),
  };
}

export class DrizzleUnitOfWork implements UnitOfWorkPort {
  constructor(private readonly db: BaguDb) {}

  async runInTransaction<T>(
    fn: (repos: RepositoryBundle) => T | Promise<T>,
  ): Promise<T> {
    return this.db.transaction(async (tx) => {
      const repos = createRepositoryBundle(tx);
      return await fn(repos);
    });
  }
}
