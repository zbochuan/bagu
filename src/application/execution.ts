import type { ObservationRecord, SessionRecord } from "@/core/contracts";
import {
  isOperationReplyFresh,
  resolveTransitionAfterRun,
  validateCommandGuard,
} from "@/core/session";
import { ApplicationError } from "./errors";
import type { BaguApplication, RunCodeInput, RunCodeResult } from "./types";
import { type ApplicationContext, mapDomainError } from "./context";

export function executionCommands(deps: ApplicationContext): Pick<BaguApplication,
  "runCode"
> {
  const { unitOfWork, runner, clock, ids, requireSession, requireSnapshot, saveUpdatedSession } = deps;

  return {
    async runCode(input: RunCodeInput): Promise<RunCodeResult> {
      try {
        const session = await requireSession(input.sessionId);
        validateCommandGuard({
          session,
          expectedVersion: input.expectedVersion,
          expectedStage: ["CODING", "FOLLOW_UP", "GUIDED_REVIEW"],
        });

        const snapshot = await requireSnapshot(session.snapshotDigest);
        const payload = snapshot.payload;
        if (!payload.entrypoint || payload.fixtures.length === 0) {
          throw new ApplicationError(
            "VALIDATION_ERROR",
            "Card snapshot does not have runnable entrypoint/fixtures.",
          );
        }

        const operationId = input.operationId ?? ids.nextId("op");
        const startNowIso = clock.nowIso();
        const claimedVersion = session.version + 1;

        const claimedSession: SessionRecord = {
          ...session,
          draftCode: input.code,
          pendingOperationId: operationId,
          version: claimedVersion,
          updatedAt: startNowIso,
        };
        await saveUpdatedSession(claimedSession, session.version);

        // Execute OUTSIDE SQLite transaction (ADR-0005 §3.2)
        const runnerResult = await runner.execute({
          code: input.code,
          entrypoint: payload.entrypoint,
          timeout_ms: input.timeoutMs ?? 5_000,
          max_output_bytes: 65_536,
          seed: 0,
          required_modules: payload.fixtures.some((f) => f.requires_torch)
            ? ["torch"]
            : [],
          fixtures: payload.fixtures.map((f) => ({
            id: f.id,
            name: f.name,
            args: f.args,
            kwargs: f.kwargs,
            expected: f.expected,
            comparator_id: f.comparator_id,
            comparator_config: f.comparator_config,
            requires_torch: f.requires_torch,
            input_backend: f.input_backend,
            seed: f.seed,
          })),
        });

        // Re-check freshness after async runner finishes
        return await unitOfWork.runInTransaction(async (txRepos) => {
          const latest = await requireSession(input.sessionId, txRepos);
          const freshness = isOperationReplyFresh({
            currentPendingOperationId: latest.pendingOperationId,
            currentVersion: latest.version,
            replyOperationId: operationId,
            replyDraftVersion: claimedVersion,
          });

          if (!freshness.fresh) {
            return {
              stale: true,
              discardedReason: freshness.reason,
              operationId,
              draftVersion: claimedVersion,
              session: latest,
              runnerResult,
              observation: null,
            };
          }

          const endIso = clock.nowIso();
          const obs: ObservationRecord = {
            id: ids.nextId("obs"),
            sessionId: latest.id,
            cardId: latest.cardId,
            eventType: "code_run",
            payloadJson: JSON.stringify({
              runnerResult,
              verdict: runnerResult.verdict,
              phase: runnerResult.phase,
              execution_ms: runnerResult.execution_ms,
              passedCount: runnerResult.cases.filter((c) => c.passed).length,
              totalCount: runnerResult.cases.length,
              codeDigestLength: input.code.length,
            }),
            createdAt: endIso,
            deletedAt: null,
          };
          await txRepos.observations.insert(obs);

          const nextStage = resolveTransitionAfterRun(
            payload.type,
            runnerResult.verdict,
            latest.stage,
          );
          const nextSession: SessionRecord = {
            ...latest,
            stage: nextStage,
            endReason:
              runnerResult.verdict === "AC" ? "ac" : latest.endReason === "ac" ? null : latest.endReason,
            pendingOperationId: null,
            version: latest.version + 1,
            updatedAt: endIso,
          };
          await saveUpdatedSession(nextSession, latest.version, txRepos);

          // Record opening follow-up question if transitioning to FOLLOW_UP
          if (nextStage === "FOLLOW_UP" && latest.stage !== "FOLLOW_UP") {
            const prompt =
              payload.follow_up_prompts[0] ??
              "Walk through the time/space complexity and key edge cases of your implementation.";
            await txRepos.messages.insert({
              id: ids.nextId("msg"),
              sessionId: latest.id,
              stage: "FOLLOW_UP",
              role: "examiner",
              content: prompt,
              hintTier: null,
              metaJson: JSON.stringify({
                kind: "follow_up",
                carriedQuestion: Boolean(latest.draftAnswer.trim()),
              }),
              createdAt: endIso,
              deletedAt: null,
            });
          }

          return {
            stale: false,
            operationId,
            draftVersion: claimedVersion,
            session: nextSession,
            runnerResult,
            observation: obs,
          };
        });
      } catch (err) {
        mapDomainError(err);
      }
    },
  };
}
