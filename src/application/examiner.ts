// @see doc/subsystems/examiner-and-assistant.md
import { isCodingQuestion } from "@/core/session/coding-question";
import { answerCodingQuestion, checkAssistant, releaseClaim } from "./assistant";
import type {
  ExaminerMessageRecord,
  ObservationRecord,
  SessionRecord,
} from "@/core/contracts";
import {
  assertTransition,
  formatBaguOutlineHint,
  isOpeningPromptMessage,
  isOperationReplyFresh,
  resolveTransitionAfterSubmit,
  targetProbesForStrictness,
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
      let claim: string | undefined;
      try {
        input.signal?.throwIfAborted();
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
        const messages = (await repos.messages.listBySessionId(session.id)).filter(m => !isCodingQuestion(m));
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

        claim = operationId;
        input.onPhase?.("generating");

        // Use built-in hints offline and as a fallback if the chosen assistant is unavailable.
        // For bagu `outline` hints, always serve the curated topic-label-only hint
        // (or a neutral framing fallback) directly so conclusions never leak.
        const cardStaticHint = snapshot.payload.hints.find(
          (h) => h.tier === input.tier,
        );
        const staticHint =
          cardStaticHint ??
          (snapshot.payload.type === "bagu" && input.tier === "outline"
            ? {
                tier: "outline" as const,
                content: formatBaguOutlineHint(),
              }
            : undefined);

        let responseMessage: string;
        let isFallback = false;
        let model = "static-card-hint";
        let promptVersion = "card-hint-v1";

        const isStaticOutlineHint =
          snapshot.payload.type === "bagu" && input.tier === "outline" && Boolean(staticHint);

        if (
          staticHint &&
          (isStaticOutlineHint ||
            !settings.providers.some(
              (p) => p.providerId === settings.activeProviderId && p.optedIn,
            ))
        ) {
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
              signal: input.signal,
              onText: input.onText,
              effectivePolicy: settings.privacyPolicy,
              provider: settings.providers.find(p => p.providerId === settings.activeProviderId),
              sessionId: session.id,
            },
          );
          responseMessage = reply.isFallback && staticHint ? staticHint.content : reply.message;
          isFallback = reply.isFallback;
          model = reply.model;
          promptVersion = reply.promptVersion;
        }

        // Re-check freshness before committing
        checkAssistant(input, settings, isFallback);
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
          input.signal?.throwIfAborted();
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
        await releaseClaim(deps, input.sessionId, claim);
        mapDomainError(err);
      }
    },

    async submitAnswer(input: SubmitAnswerInput): Promise<SubmitAnswerResult> {
      let claim: string | undefined;
      try {
        input.signal?.throwIfAborted();
        const session = await requireSession(input.sessionId);
        const asking = input.intent === "question";
        validateCommandGuard({
          session,
          expectedVersion: input.expectedVersion,
          expectedStage: asking ? "CODING" : undefined,
        });
        if (asking && (input.skipRemainingProbes || !input.answer.trim())) {
          throw new ApplicationError("VALIDATION_ERROR", "A question requires text and cannot skip probes.");
        }
        if (session.stage === "COMPLETED" || session.stage === "PAUSED") {
          throw new ApplicationError(
            "INVALID_TRANSITION",
            `Cannot submit answer while session is ${session.stage}.`,
          );
        }

        const snapshot = await requireSnapshot(session.snapshotDigest);
        const settings = await repos.settings.get();
        const existingMessages = (await repos.messages.listBySessionId(session.id)).filter(m => !isCodingQuestion(m));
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

        claim = operationId;
        input.onPhase?.("generating");

        const priorUserProbes = existingMessages.filter(m =>
          m.role === "user" && (session.stage !== "FOLLOW_UP" || m.stage === "FOLLOW_UP")
        ).length;
        const probeCount = priorUserProbes + 1;

        const usedCardOpeningPrompt =
          snapshot.payload.type === "bagu" &&
          existingMessages.some((m) => isOpeningPromptMessage(m, "card_prompt"));
        const completedFollowUps = usedCardOpeningPrompt
          ? existingMessages.filter((m) => m.role === "user" && m.stage === "DRILL_DOWN").length +
            (session.stage === "DRILL_DOWN" ? 1 : 0)
          : probeCount;

        let examinerReplyText: string | null = null;
        let isFallback = false;
        let model = "offline";
        let promptVersion = "v1";
        let suggestedAction: "continue" | "ready_for_checklist" | "ready_for_debrief" | undefined;

        const targetProbes = targetProbesForStrictness(session.strictness);
        const lastCodingReply = session.stage === "FOLLOW_UP" && probeCount >= 2;
        const lastBaguReply =
          snapshot.payload.type === "bagu" &&
          (session.stage === "CHECKLIST_DIFF" ||
            (session.stage === "DRILL_DOWN" && probeCount >= targetProbes));
        if (asking) {
          const reply = await answerCodingQuestion(examiner, input, session, snapshot.payload, observations, settings);
          examinerReplyText = reply.message;
          isFallback = reply.isFallback;
          model = reply.model;
          promptVersion = reply.promptVersion;
        } else if (!input.skipRemainingProbes && !lastCodingReply && !lastBaguReply) {
          const followUpIndex = usedCardOpeningPrompt ? completedFollowUps : probeCount;
          const nextFollowUp =
            snapshot.payload.follow_up_prompts[followUpIndex] ??
            snapshot.payload.follow_up_prompts[Math.max(0, followUpIndex - 1)];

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
              signal: input.signal,
              onText: input.onText,
              effectivePolicy: settings.privacyPolicy,
              provider: settings.providers.find(p => p.providerId === settings.activeProviderId),
              sessionId: session.id,
            },
          );
          if (!reply.isFallback) {
            suggestedAction = reply.suggestedAction;
          }
          examinerReplyText =
            reply.isFallback && nextFollowUp && probeCount < targetProbes
              ? nextFollowUp
              : reply.message;
          isFallback = reply.isFallback;
          model = reply.model;
          promptVersion = reply.promptVersion;
        }

        // A connected question already checked for a failed stream. A local
        // diagnostic is intentional even if privacy blocks a configured provider.
        checkAssistant(input, settings, !asking && isFallback);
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
            metaJson: asking ? JSON.stringify({ kind: "coding_question" }) : "{}",
            createdAt: endIso,
            deletedAt: null,
          };
          await txRepos.messages.insert(userMsg);

          // Repeating a local diagnostic adds no assistance. Connected help
          // counts for independence but never consumes an interview turn.
          const obs: ObservationRecord | null = asking && isFallback ? null : {
            id: ids.nextId("obs"),
            sessionId: latest.id,
            cardId: latest.cardId,
            eventType: asking ? "hint_request" : "answer_submit",
            payloadJson: JSON.stringify(asking ? { kind: "coding_question" } : {
              stage: latest.stage,
              messageId: userMsg.id,
              answerLength: input.answer.length,
              skippedProbes: Boolean(input.skipRemainingProbes),
            }),
            createdAt: endIso,
            deletedAt: null,
          };
          if (obs) await txRepos.observations.insert(obs);

          const nextStage = asking ? latest.stage : input.skipRemainingProbes
            ? "DEBRIEF"
            : resolveTransitionAfterSubmit(
                snapshot.payload.type,
                latest.stage,
                probeCount,
                targetProbes,
                suggestedAction,
              );
          if (!asking) assertTransition(latest.stage, nextStage);

          const shouldSuppressExaminerMessage =
            nextStage === "DEBRIEF" ||
            (nextStage === "CHECKLIST_DIFF" &&
              (isFallback || !suggestedAction || suggestedAction === "continue"));

          let examinerMsg: ExaminerMessageRecord | null = null;
          if (examinerReplyText && !shouldSuppressExaminerMessage) {
            examinerMsg = {
              id: ids.nextId("msg"),
              sessionId: latest.id,
              stage: nextStage,
              role: "examiner",
              content: examinerReplyText,
              hintTier: null,
              metaJson: JSON.stringify({
                kind: asking ? "coding_question" : undefined, model, promptVersion, isFallback,
              }),
              createdAt: endIso,
              deletedAt: null,
            };
            await txRepos.messages.insert(examinerMsg);
          }

          const nextSession: SessionRecord = {
            ...latest,
            stage: nextStage,
            draftAnswer: "", // The submitted answer is now part of the transcript.
            endReason: asking ? latest.endReason : latest.endReason ??
              (input.skipRemainingProbes ? "skipped" : "submitted"),
            pendingOperationId: null,
            version: latest.version + 1,
            updatedAt: endIso,
          };
          input.signal?.throwIfAborted();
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
        await releaseClaim(deps, input.sessionId, claim);
        mapDomainError(err);
      }
    },
  };
}
