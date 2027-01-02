"use client";
// @see doc/subsystems/web-arenas.md

import { useEffect, useRef, useState, type FormEvent } from "react";
import type {
  FsrsRating,
  HintTier,
  PersonalTakeawayRecord,
  SessionRecord,
  WeaknessEnrollment,
} from "@/core/contracts";
import type { ManualAssessmentDraft } from "@/components/coding/DebriefPanel";
import type { AssistantTask } from "./AssistantProgress";
import type { SessionDetailData } from "./ui-types";
import { useLocale } from "./i18n";
import { usePracticeNavigation } from "./practice-navigation";
import { apiGet, apiPost } from "./api-client";

type Draft = Pick<SessionRecord, "draftCode" | "draftAnswer" | "assistLevel">;
type Action = "pause" | "resume" | "give-up" | "hint" | "answer" | "evaluate" | "complete" | "run" | "observe";

export function usePracticeSession(sessionId: string) {
  const { locale } = useLocale();
  const url = `/api/sessions/${encodeURIComponent(sessionId)}`;
  const [data, setData] = useState<SessionDetailData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pending, setPending] = useState<Action | null>(null);
  const [hintLoading, setHintLoading] = useState<HintTier | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [draft, setDraft] = useState<Draft>({ draftCode: "", draftAnswer: "", assistLevel: "L2" });
  const dirty = useRef<Draft | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const version = useRef(0);
  const elapsed = useRef(0);
  const savedElapsed = useRef(0);
  const [leaving, setLeaving] = useState(false);
  const locked = useRef(false);
  const inFlight = useRef<Promise<void> | null>(null);
  const stage = data?.session.stage;
  const [task, setTask] = useState<AssistantTask | null>(null);
  const [retry, setRetry] = useState<{ action: Action; fields: Record<string, unknown> } | null>(null);
  const active = useRef<AbortController | null>(null);
  const firstPaint = useRef<number | null>(null);
  const autoEvaluatedRef = useRef<string | null>(null);
  useEffect(() => {
    if (task?.text && firstPaint.current === null) {
      firstPaint.current = performance.now();
      performance.measure("assistant.first-visible", { start: task.start, end: firstPaint.current });
    }
  }, [task]);

  function restore(detail: SessionDetailData, keepElapsed = false) {
    const { draftCode, draftAnswer, assistLevel, version: current, elapsedSeconds } = detail.session;
    version.current = current;
    savedElapsed.current = elapsedSeconds;
    elapsed.current = keepElapsed ? Math.max(elapsed.current, elapsedSeconds) : elapsedSeconds;
    setDraft({ draftCode, draftAnswer, assistLevel });
    setElapsedSeconds(elapsed.current);
    setData(detail);
  }

  useEffect(() => {
    const controller = new AbortController();
    apiGet<SessionDetailData>(url, controller.signal)
      .then(restore)
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => {
      controller.abort();
      active.current?.abort();
      clearTimeout(timer.current);
    };
  }, [url]);

  useEffect(() => {
    if (!stage || stage === "PAUSED" || stage === "COMPLETED") return;
    const interval = setInterval(() => {
      elapsed.current += 1;
      setElapsedSeconds(elapsed.current);
    }, 1000);
    return () => clearInterval(interval);
  }, [stage]);

  // Automatically trigger evaluation once when entering DEBRIEF with no debrief yet.
  useEffect(() => {
    if (
      !data ||
      data.session.stage !== "DEBRIEF" ||
      data.debrief !== null ||
      pending !== null ||
      error !== null ||
      autoEvaluatedRef.current === data.session.id
    ) {
      return;
    }
    autoEvaluatedRef.current = data.session.id;
    void command("evaluate", { preferManual: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.session.id, data?.session.stage, data?.debrief, pending, error]);

  // One writer owns the session version. If edits arrive while saving, the
  // next checkpoint must use the version returned by the previous write.
  async function flush(includeTime = false) {
    clearTimeout(timer.current);
    if (inFlight.current) await inFlight.current;
    const needsTime = () => includeTime && stage && stage !== "PAUSED" &&
      stage !== "COMPLETED" && elapsed.current > savedElapsed.current;
    if (!dirty.current && !needsTime()) return;
    const save = async () => {
      setSavingDraft(true);
      do {
        const snapshot = dirty.current;
        const { session } = await apiPost<{ session: SessionRecord }>(url + "/checkpoint", {
          ...snapshot,
          expectedVersion: version.current,
          elapsedSeconds: elapsed.current,
        });
        version.current = session.version;
        savedElapsed.current = session.elapsedSeconds;
        if (snapshot === dirty.current) dirty.current = null;
        setData((prev) => prev && { ...prev, session });
        setSaveError(null);
        if (!dirty.current) setLastSavedAt(new Date());
      } while (dirty.current);
    };
    inFlight.current = save().finally(() => {
      inFlight.current = null;
      setSavingDraft(false);
    });
    await inFlight.current;
  }

  function edit(change: Partial<Draft>) {
    if (locked.current || stage === "COMPLETED" || stage === "PAUSED") return;
    setRetry(null);
    dirty.current = { ...(dirty.current ?? draft), ...change };
    setDraft(dirty.current);
    setLastSavedAt(null);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      void flush().catch((err) => setSaveError(`Draft not saved. ${err.message}`));
    }, 600);
  }

  async function command(action: Action, fields: Record<string, unknown> = {}) {
    if (!data || locked.current || stage === "COMPLETED") return;
    if (stage === "PAUSED" && action !== "resume") return;
    locked.current = true;
    setPending(action);
    setRetry(null);
    const asking = action === "answer" && fields.intent === "question";
    const assistant = action === "hint" || action === "answer" || (action === "evaluate" && !fields.preferManual);
    const controller = new AbortController();
    active.current = controller;
    const operationId = crypto.randomUUID();
    let start = 0;
    let expected = 0;
    let committed = false;
    setError(null);
    if (action === "hint") setHintLoading(fields.tier as HintTier);
    try {
      await flush(action !== "pause");
      expected = version.current;
      if (assistant) {
        start = performance.now();
        performance.mark("assistant.start", { startTime: start });
        firstPaint.current = null;
        setTask({ action: asking ? "question" : action, start, phase: "starting", text: "" });
      }
      const result = await apiPost<{ stale?: boolean; session: SessionRecord }>(url + "/" + action, {
        ...fields,
        ...(assistant ? { operationId } : {}),
        [action === "complete" ? "expectedSessionVersion" : "expectedVersion"]: version.current,
      }, assistant ? {
        signal: controller.signal,
        onEvent: event => setTask(prev => prev && {
          ...prev, text: prev.text + (event.text ?? ""), phase: event.phase ?? prev.phase,
        }),
      } : undefined);
      committed = true;
      if (result.stale) throw new Error("Session changed. Reload to review the latest draft.");
      const detail = await apiGet<SessionDetailData>(url);
      restore(detail, asking);
      if (assistant) performance.measure("assistant.complete", { start });
      return detail;
    } catch (err) {
      if (start) performance.measure(controller.signal.aborted ? "assistant.cancelled" : "assistant.failed", { start });
      if (assistant && expected && !committed) {
        // A disconnect can race the final commit. Reconcile before offering
        // retry, and never re-submit an answer that reached the transcript.
        let latest = await apiGet<SessionDetailData>(url).catch(() => null);
        for (let i = 0; latest?.session.pendingOperationId === operationId && i < 10; i++) {
          await new Promise(resolve => setTimeout(resolve, 100));
          latest = await apiGet<SessionDetailData>(url).catch(() => null);
        }
        if (latest && !latest.session.pendingOperationId &&
          latest.messages.length === data.messages.length && latest.session.assistLevel === draft.assistLevel &&
          latest.session.stage === stage && latest.session.debriefSummaryJson === data.session.debriefSummaryJson &&
          latest.session.draftCode === draft.draftCode && latest.session.draftAnswer === draft.draftAnswer) {
          version.current = latest.session.version;
          setData(latest);
          setRetry({ action, fields });
        } else {
          setError("Session changed or still processing. Reload to check the latest result.");
          return;
        }
      }
      setError(controller.signal.aborted ? "Cancelled. Your draft is saved." :
        err instanceof Error ? err.message : "Session update failed");
    } finally {
      active.current = null;
      setTask(null);
      locked.current = false;
      setPending(null);
      setHintLoading(null);
    }
  }

  function submit(e?: FormEvent, intent: "answer" | "question" = "answer") {
    e?.preventDefault();
    const answer = draft.draftAnswer;
    if (answer.trim()) {
      return command("answer", intent === "question" ? { answer, intent, locale } : { answer });
    }
  }

  async function saveBeforeLeaving() {
    if (locked.current) return false;
    locked.current = true;
    setLeaving(true);
    try {
      await flush(true);
      return true;
    } catch {
      setSaveError("Draft not saved. Try again before leaving.");
      return false;
    } finally {
      locked.current = false;
      setLeaving(false);
    }
  }

  usePracticeNavigation(saveBeforeLeaving, () => !!dirty.current || !!inFlight.current);

  return {
    saveBeforeLeaving,
    data, draft, edit, command, error: error ?? saveError, elapsedSeconds, savingDraft, lastSavedAt,
    progress: {
      task, cancel: () => active.current?.abort(),
      retry: retry ? () => void command(retry.action, retry.fields) : null,
    },
    loading: !data && !error,
    busy: leaving || pending !== null,
    running: pending === "run",
    sending: pending === "answer",
    evaluating: pending === "evaluate",
    completing: pending === "complete",
    hintLoading,
    submit,
    handlePauseResume: () => stage === "PAUSED"
      ? command("resume") : command("pause", { elapsedSeconds }),
    handleHint: (tier: HintTier) => command("hint", { tier }),
    handleEvaluate: (preferManual: boolean) => command("evaluate", { preferManual }),
    handleComplete: (
      rating: FsrsRating | null,
      manualAssessments?: ManualAssessmentDraft[],
      enrollWeaknesses?: WeaknessEnrollment[],
    ) => command("complete", { rating, manualAssessments, enrollWeaknesses }),
    refresh: () => apiGet<SessionDetailData>(url).then(restore).catch(() => undefined),
    refreshTakeaways: () => {
      const cardId = data?.card.id;
      if (!cardId) return Promise.resolve();
      return apiGet<{ takeaways: PersonalTakeawayRecord[] }>(
        `/api/takeaways?cardId=${encodeURIComponent(cardId)}`,
      )
        .then((res) =>
          setData((prev) => (prev ? { ...prev, takeaways: res.takeaways } : prev)),
        )
        .catch(() => undefined);
    },
  };
}
