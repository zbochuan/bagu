// @see doc/subsystems/examiner-and-assistant.md
import { assessmentDraft, isCodingQuestion } from "@/core/session/coding-question";
import { checkAssistant, releaseClaim } from "./assistant";
import type { DebriefSummary, SessionRecord } from "@/core/contracts";
import { isOperationReplyFresh, validateCommandGuard } from "@/core/session";
import {
  assessmentAssistLevel,
  buildStaticRubricDebrief,
  deriveConservativeSuggestedRating,
  validateAssessmentsAgainstRubric,
} from "@/core/assessment";
import type { LlmEvaluatorPort } from "@/core/ports";
import type { BaguApplication, EvaluateSessionInput, EvaluateSessionResult } from "./types";
import {
  type ApplicationContext,
  collectUserAnswers,
  mapDomainError,
  extractAssistanceList,
  extractLatestRunVerdict,
  safeParseDebrief,
} from "./context";
import { scopeSnapshotForReviewItem } from "./weakness-enrollment";

export function evaluationCommands(deps: ApplicationContext): Pick<BaguApplication,
  "evaluateSession"
> {
  const { repos, unitOfWork, evaluator, clock, ids, requireSession, requireSnapshot, saveUpdatedSession } = deps;

  return {
    async evaluateSession(
      input: EvaluateSessionInput,
    ): Promise<EvaluateSessionResult> {
      let claim: string | undefined;
      try {
        input.signal?.throwIfAborted();
        const session = await requireSession(input.sessionId);
        validateCommandGuard({
          session,
          expectedVersion: input.expectedVersion,
        });
        if (session.stage === "COMPLETED") {
          const existingDebrief = safeParseDebrief(session.debriefSummaryJson);
          return {
            stale: false,
            session,
            debrief: existingDebrief,
            usedFallback: false,
          };
        }

        const rawSnapshot = await requireSnapshot(session.snapshotDigest);
        const reviewItem = session.reviewItemId
          ? await repos.reviewItems.findById(session.reviewItemId)
          : null;
        const snapshot = scopeSnapshotForReviewItem(rawSnapshot, reviewItem);
        const knownSkillIds = new Set(
          (await repos.skills.list()).map((s) => s.id),
        );
        const observations = await repos.observations.listBySessionId(session.id);
        const messages = (await repos.messages.listBySessionId(session.id)).filter(m => !isCodingQuestion(m));
        const draftAnswer = assessmentDraft(session, snapshot.payload.type, messages);
        const settings = await repos.settings.get();
        const assistanceUsed = extractAssistanceList(observations, assessmentAssistLevel(session));
        if (session.retryAfterReveal) {
          assistanceUsed.push("retry after reveal");
        }
        const latestRunVerdict = extractLatestRunVerdict(observations);
        const validEvidenceIds = new Set<string>([
          ...observations.map((o) => o.id),
          ...messages.map((m) => m.id),
        ]);

        const userAnswers = collectUserAnswers(messages, draftAnswer);

        // Offline / Manual static-rubric path (no LLM call)
        if (input.preferManual || input.manualAssessments?.length) {
          const debrief = buildStaticRubricDebrief({
            sessionId: session.id,
            cardId: session.cardId,
            rubricRevision: snapshot.rubricRevision,
            rubric: snapshot.payload.rubric,
            manualAssessments: input.manualAssessments,
            validEvidenceIds,
            assistanceUsed,
            latestRunVerdict,
            solutionExposed: session.solutionExposed,
            mode: session.mode,
            hasTargetReviewItem: session.reviewItemId !== null,
            userAnswers,
            createdAt: clock.nowIso(),
            nextId: (p) => ids.nextId(p),
          });

          const nextSession: SessionRecord = {
            ...session,
            stage: "DEBRIEF",
            aiSuggestedRating: debrief.suggestedRating,
            debriefSummaryJson: JSON.stringify(debrief),
            pendingOperationId: null,
            version: session.version + 1,
            updatedAt: clock.nowIso(),
          };
          await saveUpdatedSession(nextSession, session.version);

          return {
            stale: false,
            session: nextSession,
            debrief,
            usedFallback: false,
          };
        }

        const operationId = input.operationId ?? ids.nextId("op");
        const claimedVersion = session.version + 1;
        await saveUpdatedSession(
          {
            ...session,
            pendingOperationId: operationId,
            version: claimedVersion,
            updatedAt: clock.nowIso(),
          },
          session.version,
        );

        claim = operationId;
        input.onPhase?.("generating");

        let evalResult: Awaited<ReturnType<LlmEvaluatorPort["evaluate"]>> | null =
          null;
        let evalError: string | null = null;
        try {
          evalResult = await evaluator.evaluate(
            {
              sessionId: session.id,
              cardId: session.cardId,
              rubricRevision: snapshot.rubricRevision,
              rubric: snapshot.payload.rubric,
              promptMarkdown: snapshot.payload.prompt_markdown,
              draftCode: session.draftCode || undefined,
              draftAnswer: draftAnswer || messages.findLast(m => m.role === "user")?.content,
              transcript: messages
                .filter((m) => m.role === "examiner" || m.role === "user")
                .map((m) => ({
                  observationId: m.id,
                  role: m.role as "examiner" | "user",
                  content: m.content,
                })),
              assistanceTimeline: observations.map((o) => ({
                observationId: o.id,
                eventType: o.eventType,
                // Keep stdout, stderr and individual test data local.
                detail: o.eventType === "code_run"
                  ? extractLatestRunVerdict([o]) ?? "unknown"
                  : o.payloadJson,
              })),
              testResultSummary: latestRunVerdict
                ? `Latest verdict: ${latestRunVerdict}`
                : undefined,
              validEvidenceIds: [...validEvidenceIds],
              solutionExposed: session.solutionExposed,
            },
            {
              signal: input.signal,
              effectivePolicy: settings.privacyPolicy,
              provider: settings.providers.find(p => p.providerId === settings.activeProviderId),
              sessionId: session.id,
            },
          );
        } catch (err) {
          evalError =
            err instanceof Error ? err.message : "Evaluator failed unexpectedly.";
        }

        input.onPhase?.("validating");
        checkAssistant(input, settings, !evalResult || evalResult.model === "manual-fallback");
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
              session: latest,
              debrief: null,
              usedFallback: false,
            };
          }

          let debrief: DebriefSummary;
          let usedFallback = false;

          if (!evalResult || evalResult.model === "manual-fallback") {
            usedFallback = true;
            debrief = buildStaticRubricDebrief({
              sessionId: latest.id,
              cardId: latest.cardId,
              rubricRevision: snapshot.rubricRevision,
              rubric: snapshot.payload.rubric,
              validEvidenceIds,
              assistanceUsed,
              latestRunVerdict,
              solutionExposed: latest.solutionExposed,
              mode: latest.mode,
              hasTargetReviewItem: latest.reviewItemId !== null,
              userAnswers,
              warnings: [
                evalResult?.interview_feedback.reasoning ??
                  `Evaluator unavailable (${evalError ?? "unknown error"}); fell back to static rubric debrief.`,
              ],
              createdAt: clock.nowIso(),
              nextId: (p) => ids.nextId(p),
            });
          } else {
            const validated = validateAssessmentsAgainstRubric({
              sessionId: latest.id,
              cardId: latest.cardId,
              rubricRevision: snapshot.rubricRevision,
              rubric: snapshot.payload.rubric,
              outputs: evalResult.assessments,
              validEvidenceIds,
              evaluatorType: "llm",
              evaluatorModel: evalResult.model,
              promptVersion: evalResult.prompt_version,
              createdAt: clock.nowIso(),
              nextId: (p) => ids.nextId(p),
            });

            if (!validated.valid) {
              checkAssistant(input, settings, true);
              usedFallback = true;
              debrief = buildStaticRubricDebrief({
                sessionId: latest.id,
                cardId: latest.cardId,
                rubricRevision: snapshot.rubricRevision,
                rubric: snapshot.payload.rubric,
                validEvidenceIds,
                assistanceUsed,
                latestRunVerdict,
                solutionExposed: latest.solutionExposed,
                mode: latest.mode,
                hasTargetReviewItem: latest.reviewItemId !== null,
                userAnswers,
                warnings: [
                  "Rejected LLM assessment due to invalid evidence_ids; fell back to static rubric debrief.",
                  ...validated.rejectedReasons,
                ],
                createdAt: clock.nowIso(),
                nextId: (p) => ids.nextId(p),
              });
            } else {
              const validProposed: DebriefSummary["proposedWeaknesses"] = [];
              const proposalWarnings: string[] = [];
              for (const t of evalResult.proposed_tasks) {
                if (!knownSkillIds.has(t.skill_id)) {
                  proposalWarnings.push(
                    `Ignored proposed follow-up "${t.title}" because skill "${t.skill_id}" is not in the skill catalog.`,
                  );
                  continue;
                }
                validProposed.push({
                  skillId: t.skill_id,
                  taskKey: t.task_key,
                  title: t.title,
                  prompt: t.prompt,
                  successCondition: t.success_condition,
                });
              }
              const local = deriveConservativeSuggestedRating({
                mode: latest.mode,
                hasTargetReviewItem: latest.reviewItemId !== null,
                solutionExposed: latest.solutionExposed,
                assistanceUsed,
                latestRunVerdict,
                assessments: validated.assessments,
              });
              // A model may abstain or be more cautious. It cannot override missing or assisted evidence.
              const limitSuggestion = !local.rating || (
                evalResult.suggested_rating !== null && evalResult.suggested_rating !== "again" &&
                local.rating !== "good"
              );
              debrief = {
                sessionId: latest.id,
                cardId: latest.cardId,
                rubricRevision: snapshot.rubricRevision,
                coverageComplete: validated.coverageComplete,
                requiredUnassessedIds: validated.requiredUnassessedIds,
                assessments: validated.assessments,
                interviewFeedback: evalResult.interview_feedback,
                suggestedRating: limitSuggestion ? local.rating : evalResult.suggested_rating,
                suggestedRatingReason: limitSuggestion ? local.reason : evalResult.suggested_rating_reason,
                proposedWeaknesses: validProposed,
                evaluatorType: "llm",
                warnings: [...validated.warnings, ...proposalWarnings],
              };
            }
          }

          const nextSession: SessionRecord = {
            ...latest,
            stage: "DEBRIEF",
            aiSuggestedRating: debrief.suggestedRating,
            debriefSummaryJson: JSON.stringify(debrief),
            pendingOperationId: null,
            version: latest.version + 1,
            updatedAt: clock.nowIso(),
          };
          input.signal?.throwIfAborted();
          await saveUpdatedSession(nextSession, latest.version, txRepos);

          return {
            stale: false,
            session: nextSession,
            debrief,
            usedFallback,
          };
        });
      } catch (err) {
        await releaseClaim(deps, input.sessionId, claim);
        mapDomainError(err);
      }
    },
  };
}
