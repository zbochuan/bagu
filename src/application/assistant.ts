// @see doc/subsystems/examiner-and-assistant.md
import type {
  AppSettingsRecord, CardSnapshotRecord, ExaminerTurnResponse, ObservationRecord, SessionRecord,
} from "@/core/contracts";
import { resolveAssistantStatus } from "@/core/assistant-status";
import type { LlmExaminerPort } from "@/core/ports";
import type { ApplicationContext } from "./context";
import type { AssistantOptions, SubmitAnswerInput } from "./types";
import { ApplicationError } from "./errors";

// Interactive callers can retry failed AI calls or choose manual grading. Never
// commit a partial answer or an automatic fallback as a successful streamed turn.
export function checkAssistant(input: AssistantOptions, settings: AppSettingsRecord, fallback: boolean) {
  input.signal?.throwIfAborted();
  if (fallback && (input.onText || input.onPhase) && settings.providers.some(p => p.providerId === settings.activeProviderId && p.optedIn)) {
    throw new ApplicationError("INFRASTRUCTURE_ERROR", "Assistant unavailable. Retry or check your connection in Settings.");
  }
}

export async function releaseClaim(deps: ApplicationContext, sessionId: string, operationId?: string) {
  if (!operationId) return;
  const current = await deps.requireSession(sessionId);
  if (current.pendingOperationId !== operationId) return;
  await deps.repos.sessions.update({
    ...current, version: current.version + 1, pendingOperationId: null, updatedAt: deps.clock.nowIso(),
  }, current.version);
}

function lastSyntaxError(observations: ObservationRecord[]) {
  const run = observations.findLast(o => o.eventType === "code_run" && !o.deletedAt);
  if (!run) return null;
  try {
    const { runnerResult } = JSON.parse(run.payloadJson);
    if (runnerResult?.verdict !== "SYNTAX_ERROR" || runnerResult.phase !== "syntax") return null;
    // The runner appends the raw source line after this diagnostic. Never echo it.
    const header = runnerResult.error.split(/\r?\n/, 1)[0];
    const match = /^SyntaxError: ([^\r\n`]{1,240}) \(line ([1-9]\d*), column -?\d+\)$/.exec(header);
    return match ? { message: match[1], line: match[2] } : null;
  } catch {
    return null;
  }
}

function offlineAnswer(diagnostic: ReturnType<typeof lastSyntaxError>, zh: boolean) {
  if (!diagnostic) return zh
    ? "离线时只能解释上次运行的语法错误。点击「运行代码」检查最新代码，或在设置中连接助手后再提问。"
    : "Offline, I can only explain a syntax error from the last run. Use Run Code to check your latest edit, or connect an assistant in Settings.";
  const { message, line } = diagnostic;
  if (message === "expected ':'") return zh
    ? `上次运行第 ${line} 行的语句末尾缺少冒号 \`:\`。`
    : `Last run, line ${line} — add a colon \`:\` at the end of the block header.`;
  return zh
    ? `上次运行第 ${line} 行报错 \`SyntaxError: ${message}\`。请检查这一行及其上一行，再运行代码。`
    : `Last run, line ${line} — \`SyntaxError: ${message}\`. Check that line and the one above it, then run the code again.`;
}

export async function answerCodingQuestion(
  examiner: LlmExaminerPort,
  input: SubmitAnswerInput,
  session: SessionRecord,
  card: CardSnapshotRecord["payload"],
  observations: ObservationRecord[],
  settings: AppSettingsRecord,
): Promise<ExaminerTurnResponse> {
  const provider = settings.providers.find(p => p.providerId === settings.activeProviderId && p.optedIn);
  const diagnostic = lastSyntaxError(observations);
  if (provider && resolveAssistantStatus(settings).mode === "online") {
    const reason = diagnostic?.message === "expected ':'" ? " (expected colon)" : "";
    const reply = await examiner.respond({
      sessionId: session.id, stage: session.stage, strictness: session.strictness,
      questionLocale: input.locale ?? "en",
      cardTitle: card.title, promptMarkdown: card.prompt_markdown,
      draftCode: session.draftCode, draftAnswer: input.answer,
      latestRunSummary: diagnostic ? `Last run: SyntaxError on line ${diagnostic.line}${reason}` : undefined,
      rubricSummary: [], recentMessages: [], confirmedGapSummaries: [], probeCountSoFar: 0,
    }, {
      signal: input.signal, onText: input.onText, effectivePolicy: settings.privacyPolicy,
      provider, sessionId: session.id,
    });
    checkAssistant(input, settings, reply.isFallback);
    if (!reply.isFallback) return reply;
  }
  return {
    message: offlineAnswer(diagnostic, input.locale === "zh"), hintTier: null,
    suggestedAction: "continue", model: "local-diagnostic", promptVersion: "diagnostic-v1", isFallback: true,
  };
}
