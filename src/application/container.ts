import { configuredClient } from "@/infrastructure/llm/configured-client";
import type {
  ClockPort,
  FsrsPort,
  IdGeneratorPort,
  LlmEvaluatorPort,
  LlmExaminerPort,
  RunnerPort,
} from "@/core/ports";
import { getDefaultDb, type BaguDbHandle } from "@/infrastructure/db/client";
import { DrizzleUnitOfWork, createRepositoryBundle } from "@/infrastructure/db/repositories";
import { TsFsrsAdapter } from "@/infrastructure/fsrs";
import { PythonRunner } from "@/infrastructure/runner/python-runner";
import { ExaminerAdapter } from "@/infrastructure/llm/examiner";
import { EvaluatorAdapter } from "@/infrastructure/llm/evaluator";
import { createBaguApplication } from "./facade";
import { RandomIdGenerator, SystemClock } from "./ports-defaults";
import type { BaguApplication } from "./types";

export interface AppContainerOverrides {
  dbHandle?: BaguDbHandle;
  runner?: RunnerPort;
  examiner?: LlmExaminerPort;
  evaluator?: LlmEvaluatorPort;
  fsrs?: FsrsPort;
  clock?: ClockPort;
  ids?: IdGeneratorPort;
}

export interface AppContainer {
  app: BaguApplication;
  dbHandle: BaguDbHandle;
  fsrs: FsrsPort;
  runner: RunnerPort;
  examiner: LlmExaminerPort;
  evaluator: LlmEvaluatorPort;
}

export async function createAppContainer(
  overrides: AppContainerOverrides = {},
): Promise<AppContainer> {
  const dbHandle = overrides.dbHandle ?? (await getDefaultDb());
  const repos = createRepositoryBundle(dbHandle.db);
  const unitOfWork = new DrizzleUnitOfWork(dbHandle.db);
  const fsrs = overrides.fsrs ?? new TsFsrsAdapter();
  const clock = overrides.clock ?? new SystemClock();
  const ids = overrides.ids ?? new RandomIdGenerator();
  const runner = overrides.runner ?? new PythonRunner();
  const examiner: LlmExaminerPort = overrides.examiner ?? {
    respond: (request, options) => new ExaminerAdapter(configuredClient(options.provider)).respond(request, options),
  };
  const evaluator: LlmEvaluatorPort = overrides.evaluator ?? {
    evaluate: (request, options) => new EvaluatorAdapter(configuredClient(options.provider)).evaluate(request, options),
  };

  const app = createBaguApplication({
    repos,
    unitOfWork,
    fsrs,
    runner,
    examiner,
    evaluator,
    clock,
    ids,
  });

  return { app, dbHandle, fsrs, runner, examiner, evaluator };
}

let defaultContainerPromise: Promise<AppContainer> | null = null;

/**
 * Returns the default singleton container wired to `data/bagu.db`.
 * When `overrides` are passed, returns a fresh isolated container (useful for tests/DI).
 */
export function getAppContainer(
  overrides?: AppContainerOverrides,
): Promise<AppContainer> {
  if (overrides) {
    return createAppContainer(overrides);
  }
  if (!defaultContainerPromise) {
    defaultContainerPromise = createAppContainer();
  }
  return defaultContainerPromise;
}

export function resetAppContainerForTests(): void {
  defaultContainerPromise = null;
}
