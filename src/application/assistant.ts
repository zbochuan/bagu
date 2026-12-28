import type { AppSettingsRecord } from "@/core/contracts";
import type { ApplicationContext } from "./context";
import type { AssistantOptions } from "./types";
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
