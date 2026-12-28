"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { FsrsRating, HintTier, SessionRecord } from "@/core/contracts";
import type { ManualAssessmentDraft } from "@/components/coding/DebriefPanel";
import type { SessionDetailData } from "./ui-types";
import { apiGet, apiPost } from "./api-client";

type Draft = Pick<SessionRecord, "draftCode" | "draftAnswer" | "assistLevel">;
type Action = "pause" | "resume" | "give-up" | "hint" | "answer" | "evaluate" | "complete" | "run";

export function usePracticeSession(sessionId: string) {
  const url = `/api/sessions/${encodeURIComponent(sessionId)}`;
  const [data, setData] = useState<SessionDetailData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pending, setPending] = useState<Action | null>(null);
  const [hintLoading, setHintLoading] = useState<HintTier | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [draft, setDraft] = useState<Draft>({ draftCode: "", draftAnswer: "", assistLevel: "L2" });
  const dirty = useRef<Draft | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const version = useRef(0);
  const locked = useRef(false);
  const inFlight = useRef<Promise<void> | null>(null);
  const stage = data?.session.stage;

  function restore(detail: SessionDetailData) {
    const { draftCode, draftAnswer, assistLevel, version: current, elapsedSeconds } = detail.session;
    version.current = current;
    setDraft({ draftCode, draftAnswer, assistLevel });
    setElapsedSeconds(elapsedSeconds);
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
      clearTimeout(timer.current);
    };
  }, [url]);

  useEffect(() => {
    if (!stage || stage === "PAUSED" || stage === "COMPLETED") return;
    const interval = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => clearInterval(interval);
  }, [stage]);

  // One writer owns the session version. If edits arrive while saving, the
  // next checkpoint must use the version returned by the previous write.
  async function flush() {
    clearTimeout(timer.current);
    if (inFlight.current) await inFlight.current;
    if (!dirty.current) return;
    const save = async () => {
      setSavingDraft(true);
      while (dirty.current) {
        const snapshot = dirty.current;
        const { session } = await apiPost<{ session: SessionRecord }>(url + "/checkpoint", {
          ...snapshot,
          expectedVersion: version.current,
          elapsedSeconds,
        });
        version.current = session.version;
        if (snapshot === dirty.current) dirty.current = null;
        setData((prev) => prev && { ...prev, session });
        setSaveError(null);
        if (!dirty.current) setLastSavedAt(new Date().toLocaleTimeString());
      }
    };
    inFlight.current = save().finally(() => {
      inFlight.current = null;
      setSavingDraft(false);
    });
    await inFlight.current;
  }

  function edit(change: Partial<Draft>) {
    if (locked.current || stage === "COMPLETED" || stage === "PAUSED") return;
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
    setError(null);
    if (action === "hint") setHintLoading(fields.tier as HintTier);
    try {
      await flush();
      const result = await apiPost<{ stale?: boolean; session: SessionRecord }>(url + "/" + action, {
        ...fields,
        [action === "complete" ? "expectedSessionVersion" : "expectedVersion"]: version.current,
      });
      if (result.stale) throw new Error("Session changed. Reload to review the latest draft.");
      version.current = result.session.version;
      const detail = await apiGet<SessionDetailData>(url);
      restore(detail);
      return detail;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Session update failed");
    } finally {
      locked.current = false;
      setPending(null);
      setHintLoading(null);
    }
  }

  function submit(e?: FormEvent) {
    e?.preventDefault();
    const answer = draft.draftAnswer.trim();
    if (answer) return command("answer", { answer });
  }

  return {
    data, draft, edit, command, error: error ?? saveError, elapsedSeconds, savingDraft, lastSavedAt,
    loading: !data && !error,
    busy: pending !== null,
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
    handleComplete: (rating: FsrsRating | null, manualAssessments?: ManualAssessmentDraft[]) =>
      command("complete", { rating, manualAssessments }),
  };
}
