"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Loader2, Plus, Sparkles, X } from "lucide-react";
import type { Difficulty } from "@/core/contracts";
import {
  BAGU_DOMAINS,
  MAX_CRITERIA_LINES,
  splitCriteriaLines,
  type QuickIntakeCardInput,
} from "@/core/content/intake-types";
import { apiGet, apiPost } from "@/components/lib/api-client";
import {
  QuickIntakeCandidateList,
  type CandidateDraft,
} from "./QuickIntakeCandidateList";

interface AiStatus {
  aiAvailable: boolean;
  providerName: string | null;
  providerKind: string | null;
  privacyPolicy: string;
  reason: string | null;
}

export interface QuickIntakeModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (count: number) => void;
}

export function QuickIntakeModal({ open, onClose, onSaved }: QuickIntakeModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<"manual" | "ai">("manual");
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);

  const [question, setQuestion] = useState("");
  const [keyCriteria, setKeyCriteria] = useState("");
  const [referenceNotes, setReferenceNotes] = useState("");
  const [domain, setDomain] = useState("transformers");
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [timeBudgetMin, setTimeBudgetMin] = useState(15);
  const [slug, setSlug] = useState("");

  const [rawNotes, setRawNotes] = useState("");
  const [extractedNotes, setExtractedNotes] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [candidates, setCandidates] = useState<CandidateDraft[]>([]);

  const [saving, setSaving] = useState(false);
  const busy = saving || extracting;
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setError(null);
    setNotice(null);
    apiGet<AiStatus>("/api/cards/intake")
      .then((res) => {
        if (active) setAiStatus(res);
      })
      .catch(() => {
        if (active) setAiStatus(null);
      });
    return () => {
      active = false;
    };
  }, [open]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  // Native modality blocks the rest of the page, but Tab can still reach browser chrome.
  function cycleFocus(event: React.KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== "Tab") return;
    const controls = event.currentTarget.querySelectorAll<HTMLElement>(
      "button:enabled, input:enabled, textarea:enabled, select:enabled, a[href]",
    );
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.target === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }

  const manualCriteriaCount = splitCriteriaLines(keyCriteria).length;
  const manualOverLimit = manualCriteriaCount > MAX_CRITERIA_LINES;

  const handleClose = () => {
    if (busy) return;
    setError(null);
    setNotice(null);
    onClose();
  };

  const handleManualSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (manualCriteriaCount === 0) {
      setError("Add at least one non-empty key criterion.");
      return;
    }
    if (manualOverLimit) {
      setError(
        `Key criteria has ${manualCriteriaCount} items; maximum is ${MAX_CRITERIA_LINES}. Split into another card or combine points.`,
      );
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const payload: QuickIntakeCardInput = {
        question,
        keyCriteria,
        referenceNotes,
        domain,
        difficulty,
        timeBudgetMin,
        ...(slug.trim() ? { slug: slug.trim() } : {}),
        tags: [],
      };
      await apiPost("/api/cards/intake", { action: "save", cards: [payload] });
      setQuestion("");
      setKeyCriteria("");
      setReferenceNotes("");
      setSlug("");
      onSaved(1);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save card.");
    } finally {
      setSaving(false);
    }
  };

  const handleExtract = async () => {
    if (busy) return;
    setExtracting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiPost<{
        ok: boolean;
        usedFallback: boolean;
        reason?: string;
        providerName?: string;
        candidates: QuickIntakeCardInput[];
      }>("/api/cards/intake", { action: "extract", rawNotes });
      if (!res.ok || res.candidates.length === 0) {
        setNotice(res.reason ?? "Could not extract cards. Use the offline 3-field form.");
        return;
      }
      setExtractedNotes(rawNotes);
      setCandidates(
        res.candidates.map((c, idx) => ({
          ...c,
          selected: true,
          localId: `${Date.now()}_${idx}`,
        })),
      );
      setNotice(
        `Extracted ${res.candidates.length} candidate card(s) via ${res.providerName ?? "AI"}. Review all fields below before saving.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Extraction request failed.");
    } finally {
      setExtracting(false);
    }
  };

  const handleSaveCandidates = async () => {
    if (busy) return;
    const selected = candidates.filter((c) => c.selected);
    if (selected.length === 0) {
      setError("Select at least one candidate card to save.");
      return;
    }
    for (let i = 0; i < selected.length; i += 1) {
      const cand = selected[i]!;
      const count = splitCriteriaLines(cand.keyCriteria).length;
      if (count === 0) {
        setError(`Candidate "${cand.question}" needs at least one key criterion.`);
        return;
      }
      if (count > MAX_CRITERIA_LINES) {
        setError(
          `Candidate "${cand.question}" has ${count} key criteria (maximum is ${MAX_CRITERIA_LINES}). Edit it before saving.`,
        );
        return;
      }
    }

    setSaving(true);
    setError(null);
    try {
      const cardsPayload = selected.map(({ selected: _s, localId: _l, ...rest }) => rest);
      await apiPost("/api/cards/intake", { action: "save", cards: cardsPayload });
      setCandidates(candidates.filter((c) => !c.selected));
      if (selected.length === candidates.length) {
        setRawNotes((current) => current === extractedNotes ? "" : current);
        setExtractedNotes("");
      }
      onSaved(cardsPayload.length);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save selected cards.");
    } finally {
      setSaving(false);
    }
  };

  const updateCandidate = (localId: string, patch: Partial<CandidateDraft>) => {
    setCandidates((prev) =>
      prev.map((item) => (item.localId === localId ? { ...item, ...patch } : item)),
    );
  };

  return (
    <dialog
      ref={dialogRef}
      className="m-auto w-full max-w-2xl rounded-xl bg-transparent p-0 backdrop:bg-black/60"
      aria-labelledby="quick-intake-title"
      onKeyDown={cycleFocus}
      onCancel={(event) => {
        event.preventDefault();
        if (!saving && !extracting) handleClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border-strong bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <div>
            <h2 id="quick-intake-title" className="text-base font-semibold text-fg-primary">
              Quick Intake — Turn Notes into Cards
            </h2>
            <p className="mt-0.5 text-xs text-fg-secondary">
              Creates Zod-validated Markdown cards under <code className="font-mono">content/bagu/</code> and syncs SQLite immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            disabled={busy}
            className="rounded-md p-1.5 text-fg-muted hover:bg-hover hover:text-fg-primary disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 border-b border-border-subtle px-5 py-2.5 text-xs">
          <button
            type="button"
            aria-pressed={tab === "manual"}
            disabled={busy}
            onClick={() => { setTab("manual"); setError(null); }}
            className="rounded-md px-3 py-1.5 font-medium text-fg-secondary hover:bg-hover aria-pressed:bg-accent aria-pressed:text-white"
          >
            Offline 3-Field Form
          </button>
          <button
            type="button"
            aria-pressed={tab === "ai"}
            disabled={busy}
            onClick={() => { setTab("ai"); setError(null); }}
            className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium text-fg-secondary hover:bg-hover aria-pressed:bg-accent aria-pressed:text-white"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Paste Notes (AI)
          </button>
          <span className="ml-auto font-mono text-xs text-fg-muted">
            {aiStatus?.aiAvailable ? `AI Online · ${aiStatus.providerName}` : "Offline mode"}
          </span>
        </div>

        <fieldset disabled={busy} className="min-h-0 min-w-0 flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {error ? (
            <div className="rounded-lg border border-fail/40 bg-fail/10 px-3 py-2 text-xs text-fail">
              {error}
            </div>
          ) : null}
          {notice ? (
            <div className="rounded-lg border border-info/40 bg-info/10 px-3 py-2 text-xs text-info">
              {notice}
            </div>
          ) : null}

          {tab === "manual" ? (
            <form id="quick-intake-manual-form" onSubmit={handleManualSave} className="space-y-3.5">
              <div>
                <label htmlFor="quick-intake-question" className="block text-xs font-medium text-fg-primary mb-1">
                  1. Interview Question *
                </label>
                <input
                  id="quick-intake-question"
                  type="text"
                  required
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="e.g. Why does RMSNorm omit mean subtraction compared to LayerNorm?"
                  className="w-full rounded-md border border-border-strong bg-elevated px-3 py-2 text-sm text-fg-primary placeholder:text-fg-muted focus:border-accent-focus focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="quick-intake-criteria" className="block text-xs font-medium text-fg-primary">
                    2. Key Scoring Criteria (one per line) *
                  </label>
                  <span id="quick-intake-criteria-count" className={`font-mono text-xs ${manualOverLimit ? "text-fail font-semibold" : "text-fg-muted"}`}>
                    {manualCriteriaCount}/{MAX_CRITERIA_LINES}
                  </span>
                </div>
                <textarea
                  id="quick-intake-criteria"
                  aria-describedby="quick-intake-criteria-count"
                  required
                  rows={4}
                  value={keyCriteria}
                  onChange={(e) => setKeyCriteria(e.target.value)}
                  placeholder={"- Re-scaling invariance vs re-centering invariance\n- Lower memory/compute overhead in fused kernels\n- Empirical stability in Llama/Mistral architectures"}
                  className={`w-full rounded-md border bg-elevated px-3 py-2 text-sm text-fg-primary placeholder:text-fg-muted focus:outline-none ${
                    manualOverLimit ? "border-fail" : "border-border-strong focus:border-accent-focus"
                  }`}
                />
              </div>

              <div>
                <label htmlFor="quick-intake-reference" className="block text-xs font-medium text-fg-primary mb-1">
                  3. Reference Notes / Talking Points (optional, hidden until hint/debrief)
                </label>
                <textarea
                  id="quick-intake-reference"
                  rows={3}
                  value={referenceNotes}
                  onChange={(e) => setReferenceNotes(e.target.value)}
                  placeholder="Key intuition, formula reminders, or follow-up gotchas..."
                  className="w-full rounded-md border border-border-strong bg-elevated px-3 py-2 text-sm text-fg-primary placeholder:text-fg-muted focus:border-accent-focus focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 text-xs">
                <label className="space-y-1 text-fg-secondary">
                  <span>Domain</span>
                  <select
                    value={domain}
                    onChange={(e) => setDomain(e.target.value)}
                    className="w-full rounded-md border border-border-strong bg-elevated px-2 py-1.5 text-fg-primary"
                  >
                    {BAGU_DOMAINS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-fg-secondary">
                  <span>Difficulty</span>
                  <select
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                    className="w-full rounded-md border border-border-strong bg-elevated px-2 py-1.5 text-fg-primary"
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </label>
                <label className="space-y-1 text-fg-secondary">
                  <span>Time (min)</span>
                  <input
                    type="number"
                    min={3}
                    max={90}
                    value={timeBudgetMin}
                    onChange={(e) => setTimeBudgetMin(Number(e.target.value) || 15)}
                    className="w-full rounded-md border border-border-strong bg-elevated px-2 py-1.5 text-fg-primary"
                  />
                </label>
                <label className="space-y-1 text-fg-secondary">
                  <span>Slug (optional)</span>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="auto-generated"
                    className="w-full rounded-md border border-border-strong bg-elevated px-2 py-1.5 font-mono text-fg-primary placeholder:text-fg-muted"
                  />
                </label>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {!aiStatus?.aiAvailable ? (
                <div className="rounded-lg border border-warn/40 bg-warn/10 px-3 py-2.5 text-xs text-warn flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {aiStatus?.reason ?? "No online AI provider available. Use the offline 3-field form."}
                  </span>
                  <Link href="/settings" className="underline font-medium shrink-0">
                    Open Settings →
                  </Link>
                </div>
              ) : null}

              <div>
                <label htmlFor="quick-intake-raw-notes" className="block text-xs font-medium text-fg-primary mb-1">
                  Paste raw interview notes (Nowcoder / post-interview memory dump)
                </label>
                <textarea
                  id="quick-intake-raw-notes"
                  rows={5}
                  value={rawNotes}
                  onChange={(e) => setRawNotes(e.target.value)}
                  placeholder="Paste rough interview questions and notes here..."
                  className="w-full rounded-md border border-border-strong bg-elevated px-3 py-2 text-sm text-fg-primary placeholder:text-fg-muted focus:border-accent-focus focus:outline-none"
                />
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    disabled={busy || !aiStatus?.aiAvailable || rawNotes.trim().length < 10}
                    onClick={() => void handleExtract()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-bg-hover disabled:opacity-50"
                  >
                    {extracting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                    Extract Candidate Cards
                  </button>
                </div>
              </div>

              <QuickIntakeCandidateList
                candidates={candidates}
                onUpdate={updateCandidate}
                onRemove={(id) => setCandidates((prev) => prev.filter((c) => c.localId !== id))}
              />
            </div>
          )}
        </fieldset>

        <div className="flex items-center justify-end gap-2 border-t border-border-subtle px-5 py-3">
          <button
            type="button"
            onClick={handleClose}
            disabled={busy}
            className="rounded-md border border-border-subtle bg-elevated px-3 py-1.5 text-xs text-fg-secondary hover:bg-hover hover:text-fg-primary disabled:opacity-50"
          >
            Cancel
          </button>
          {tab === "manual" ? (
            <button
              type="submit"
              form="quick-intake-manual-form"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-1.5 text-xs font-medium text-white hover:bg-accent-bg-hover disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              Create &amp; Sync Card
            </button>
          ) : (
            <button
              type="button"
              disabled={busy || !candidates.some((c) => c.selected)}
              onClick={() => void handleSaveCandidates()}
              className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-1.5 text-xs font-medium text-white hover:bg-accent-bg-hover disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              Save Selected Cards
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
