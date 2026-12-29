import type {
  CardSnapshotRecord,
  DebriefSummary,
  ExaminerMessageRecord,
  ObservationRecord,
  SessionRecord,
} from "@/core/contracts";
import { SessionDomainError } from "@/core/session";
import type {
  ClockPort,
  FsrsPort,
  IdGeneratorPort,
  LlmEvaluatorPort,
  LlmExaminerPort,
  RepositoryBundle,
  RunnerPort,
  UnitOfWorkPort,
} from "@/core/ports";
import { ApplicationError } from "./errors";

export interface BaguApplicationDeps {
  repos: RepositoryBundle;
  unitOfWork: UnitOfWorkPort;
  fsrs: FsrsPort;
  runner: RunnerPort;
  examiner: LlmExaminerPort;
  evaluator: LlmEvaluatorPort;
  clock: ClockPort;
  ids: IdGeneratorPort;
}

export function mapDomainError(err: unknown): never {
  if (err instanceof ApplicationError) {
    throw err;
  }
  if (err instanceof SessionDomainError) {
    if (err.code === "VERSION_CONFLICT") {
      throw new ApplicationError("VERSION_CONFLICT", err.message);
    }
    if (err.code === "DEADLINE_EXCEEDED") {
      throw new ApplicationError("DEADLINE_EXCEEDED", err.message);
    }
    if (err.code === "MODE_FORBIDDEN") {
      throw new ApplicationError("MODE_FORBIDDEN", err.message);
    }
    throw new ApplicationError("INVALID_TRANSITION", err.message);
  }
  throw err;
}

export function collectUserAnswers(
  messages: readonly Pick<ExaminerMessageRecord, "role" | "content">[],
  draftAnswer: string,
): string[] {
  const userAnswers = messages.filter((m) => m.role === "user").map((m) => m.content);
  if (userAnswers.length === 0 && draftAnswer.trim()) {
    userAnswers.push(draftAnswer);
  }
  return userAnswers;
}

export function extractAssistanceList(observations: readonly ObservationRecord[]): string[] {
  const used = new Set<string>();
  for (const obs of observations) {
    if (obs.deletedAt !== null) continue;
    if (obs.eventType === "hint_request") {
      try {
        const p = JSON.parse(obs.payloadJson) as { tier?: string };
        used.add(p.tier ? `hint:${p.tier}` : "hint");
      } catch {
        used.add("hint");
      }
    } else if (obs.eventType === "syntax_lookup") {
      used.add("syntax_lookup");
    } else if (obs.eventType === "solution_reveal") {
      used.add("solution_reveal");
    }
  }
  return [...used];
}

export function extractLatestRunVerdict(
  observations: readonly ObservationRecord[],
): string | null {
  for (let i = observations.length - 1; i >= 0; i -= 1) {
    const obs = observations[i]!;
    if (obs.deletedAt !== null || obs.eventType !== "code_run") continue;
    try {
      const p = JSON.parse(obs.payloadJson) as { verdict?: string };
      if (typeof p.verdict === "string") return p.verdict;
    } catch {
      // ignore malformed payload
    }
  }
  return null;
}

export function safeParseDebrief(raw: string | null): DebriefSummary | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as DebriefSummary;
  } catch {
    return null;
  }
}

export function createContext(deps: BaguApplicationDeps) {
  const { repos } = deps;

  async function requireSession(
    sessionId: string,
    r: RepositoryBundle = repos,
  ): Promise<SessionRecord> {
    const session = await r.sessions.findById(sessionId);
    if (!session) {
      throw new ApplicationError("NOT_FOUND", `Session "${sessionId}" not found.`);
    }
    return session;
  }

  async function requireSnapshot(
    digest: string,
    r: RepositoryBundle = repos,
  ): Promise<CardSnapshotRecord> {
    const snap = await r.snapshots.findByDigest(digest);
    if (!snap) {
      throw new ApplicationError(
        "NOT_FOUND",
        `Card snapshot "${digest}" not found.`,
      );
    }
    return snap;
  }

  async function saveUpdatedSession(
    next: SessionRecord,
    expectedVersion: number,
    r: RepositoryBundle = repos,
  ): Promise<void> {
    const ok = await r.sessions.update(next, expectedVersion);
    if (!ok) {
      throw new ApplicationError(
        "VERSION_CONFLICT",
        `Concurrent update detected on session "${next.id}".`,
      );
    }
  }

  return { ...deps, requireSession, requireSnapshot, saveUpdatedSession };
}

export type ApplicationContext = ReturnType<typeof createContext>;
