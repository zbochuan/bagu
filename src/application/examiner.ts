import type {
  ExaminerMessageRecord,
  ObservationRecord,
  SessionRecord,
} from "@/core/contracts";
import {
  assertTransition,
  isOperationReplyFresh,
  resolveTransitionAfterSubmit,
  validateCommandGuard,
} from "@/core/session";
import { ApplicationError } from "./errors";
import type {
  BaguApplication,
  RequestHintInput,
  RequestHintResult,
  SubmitAnswerInput,
  SubmitAnswerResult,
} from "./types";
import { type ApplicationContext, mapDomainError, extractLatestRunVerdict } from "./context";

export function examinerCommands(deps: ApplicationContext): Pick<BaguApplication,
  "requestHint" | "submitAnswer"
> {
  const { repos, unitOfWork, examiner, clock, ids, requireSession, requireSnapshot, saveUpdatedSession } = deps;

  return {
    async requestHint(input: RequestHintInput): Promise<RequestHintResult> {
      try {
        const session = await requireSession(input.sessionId);
        validateCommandGuard({
          session,
          expectedVersion: input.expectedVersion,
        });
        if (session.stage === "COMPLETED" || session.stage === "PAUSED") {
          throw new ApplicationError(
            "INVALID_TRANSITION",
            `Cannot request hint while session is ${session.stage}.`,
          );
        }

        const snapshot = await requireSnapshot(session.snapshotDigest);
        const settings = await repos.settings.get();
        const messages = await repos.messages.listBySessionId(session.id);
        const observations = await repos.observations.listBySessionId(session.id);

        const operationId = input.operationId ?? ids.nextId("op");
        const claimedVersion = session.version + 1;
        const claimIso = clock.nowIso();

        await saveUpdatedSession(
          {
            ...session,
            pendingOperationId: operationId,
            version: claimedVersion,
            updatedAt: claimIso,
          },
          session.version,
        );

        // Prefer card's authored static hint if present, else call Examiner port
        const staticHint = snapshot.payload.hints.find(
          (h) => h.tier === input.tier,
        );

        let responseMessage: string;
        let isFallback = false;
        let model = "static-card-hint";
        let promptVersion = "card-hint-v1";

        if (staticHint) {
          responseMessage = staticHint.content;
        } else {
          const reply = await examiner.respond(
            {
              sessionId: session.id,
              stage: session.stage,
              strictness: session.strictness,
              cardTitle: snapshot.payload.title,
              promptMarkdown: snapshot.payload.prompt_markdown,
              rubricSummary: snapshot.payload.rubric,
              draftCode: session.draftCode,
              draftAnswer: session.draftAnswer,
              latestRunSummary: extractLatestRunVerdict(observations) ?? undefined,
              recentMessages: messages
                .filter((m) => m.role === "examiner" || m.role === "user")
                .slice(-8)
                .map((m) => ({
                  role: m.role as "examiner" | "user",
                  content: m.content,
                })),
              requestedHintTier: input.tier,
              confirmedGapSummaries: [],
              probeCountSoFar: messages.filter((m) => m.role === "examiner").length,
            },
            {
              effectivePolicy: settings.privacyPolicy,
              sessionId: session.id,
            },
          );
          responseMessage = reply.message;
          isFallback = reply.isFallback;
          model = reply.model;
          promptVersion = reply.promptVersion;
        }

        // Re-check freshness before committing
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
              message: null,
              observation: null,
              isFallback,
            };
          }

          const endIso = clock.nowIso();
          const msg: ExaminerMessageRecord = {
            id: ids.nextId("msg"),
            sessionId: latest.id,
            stage: latest.stage,
            role: "examiner",
            content: responseMessage,
            hintTier: input.tier,
            metaJson: JSON.stringify({ model, promptVersion, isFallback }),
            createdAt: endIso,
            deletedAt: null,
          };
          await txRepos.messages.insert(msg);

          const obs: ObservationRecord = {
            id: ids.nextId("obs"),
            sessionId: latest.id,
            cardId: latest.cardId,
            eventType: "hint_request",
            payloadJson: JSON.stringify({
              tier: input.tier,
              messageId: msg.id,
              isFallback,
            }),
            createdAt: endIso,
            deletedAt: null,
          };
          await txRepos.observations.insert(obs);

          const nextSession: SessionRecord = {
            ...latest,
            pendingOperationId: null,
            version: latest.version + 1,
            updatedAt: endIso,
          };
          await saveUpdatedSession(nextSession, latest.version, txRepos);

          return {
            stale: false,
            operationId,
            draftVersion: claimedVersion,
            session: nextSession,
            message: msg,
            observation: obs,
            isFallback,
          };
        });
      } catch (err) {
        mapDomainError(err);
      }
    },

    async submitAnswer(input: SubmitAnswerInput): Promise<SubmitAnswerResult> {
      try {
        const session = await requireSession(input.sessionId);
        validateCommandGuard({
          session,
          expectedVersion: input.expectedVersion,
        });
        if (session.stage === "COMPLETED" || session.stage === "PAUSED") {
          throw new ApplicationError(
            "INVALID_TRANSITION",
            `Cannot submit answer while session is ${session.stage}.`,
          );
        }

        const snapshot = await requireSnapshot(session.snapshotDigest);
        const settings = await repos.settings.get();
        const existingMessages = await repos.messages.listBySessionId(session.id);
        const observations = await repos.observations.listBySessionId(session.id);

        const operationId = input.operationId ?? ids.nextId("op");
        const claimedVersion = session.version + 1;
        const claimIso = clock.nowIso();

        await saveUpdatedSession(
          {
            ...session,
            draftAnswer: input.answer,
            pendingOperationId: operationId,
            version: claimedVersion,
            updatedAt: claimIso,
          },
          session.version,
        );

        const priorUserProbes = existingMessages.filter((m) => m.role === "user").length;
        const probeCount = priorUserProbes + 1;

        let examinerReplyText: string | null = null;
        let isFallback = false;
        let model = "offline";
        let promptVersion = "v1";

        if (!input.skipRemainingProbes) {
          const nextFollowUp =
            snapshot.payload.follow_up_prompts[probeCount] ??
            snapshot.payload.follow_up_prompts[probeCount - 1];

          const reply = await examiner.respond(
            {
              sessionId: session.id,
              stage: session.stage,
              strictness: session.strictness,
              cardTitle: snapshot.payload.title,
              promptMarkdown: snapshot.payload.prompt_markdown,
              rubricSummary: snapshot.payload.rubric,
              draftCode: session.draftCode,
              draftAnswer: input.answer,
              latestRunSummary: extractLatestRunVerdict(observations) ?? undefined,
              recentMessages: [
                ...existingMessages
                  .filter((m) => m.role === "examiner" || m.role === "user")
                  .slice(-8)
                  .map((m) => ({
                    role: m.role as "examiner" | "user",
                    content: m.content,
                  })),
                { role: "user", content: input.answer },
              ],
              confirmedGapSummaries: [],
              probeCountSoFar: probeCount,
            },
            {
              effectivePolicy: settings.privacyPolicy,
              sessionId: session.id,
            },
          );
          examinerReplyText =
            reply.isFallback && nextFollowUp && probeCount < 3
              ? nextFollowUp
              : reply.message;
          isFallback = reply.isFallback;
          model = reply.model;
          promptVersion = reply.promptVersion;
        }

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
              userMessage: null,
              examinerMessage: null,
              observation: null,
              isFallback,
            };
          }

          const endIso = clock.nowIso();
          const userMsg: ExaminerMessageRecord = {
            id: ids.nextId("msg"),
            sessionId: latest.id,
            stage: latest.stage,
            role: "user",
            content: input.answer,
            hintTier: null,
            metaJson: "{}",
            createdAt: endIso,
            deletedAt: null,
          };
          await txRepos.messages.insert(userMsg);

          const obs: ObservationRecord = {
            id: ids.nextId("obs"),
            sessionId: latest.id,
            cardId: latest.cardId,
            eventType: "answer_submit",
            payloadJson: JSON.stringify({
              stage: latest.stage,
              messageId: userMsg.id,
              answerLength: input.answer.length,
              skippedProbes: Boolean(input.skipRemainingProbes),
            }),
            createdAt: endIso,
            deletedAt: null,
          };
          await txRepos.observations.insert(obs);

          const nextStage = input.skipRemainingProbes
            ? "DEBRIEF"
            : resolveTransitionAfterSubmit(
                snapshot.payload.type,
                latest.stage,
                probeCount,
                2,
              );
          assertTransition(latest.stage, nextStage);

          let examinerMsg: ExaminerMessageRecord | null = null;
          if (examinerReplyText) {
            examinerMsg = {
              id: ids.nextId("msg"),
              sessionId: latest.id,
              stage: nextStage,
              role: "examiner",
              content: examinerReplyText,
              hintTier: null,
              metaJson: JSON.stringify({ model, promptVersion, isFallback }),
              createdAt: endIso,
              deletedAt: null,
            };
            await txRepos.messages.insert(examinerMsg);
          }

          const nextSession: SessionRecord = {
            ...latest,
            stage: nextStage,
            draftAnswer: "", // The submitted answer is now part of the transcript.
            endReason:
              latest.endReason ??
              (input.skipRemainingProbes ? "skipped" : "submitted"),
            pendingOperationId: null,
            version: latest.version + 1,
            updatedAt: endIso,
          };
          await saveUpdatedSession(nextSession, latest.version, txRepos);

          return {
            stale: false,
            operationId,
            draftVersion: claimedVersion,
            session: nextSession,
            userMessage: userMsg,
            examinerMessage: examinerMsg,
            observation: obs,
            isFallback,
          };
        });
      } catch (err) {
        mapDomainError(err);
      }
    },
  };
}
