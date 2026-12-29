# ADR-0005: Session lifecycle, guided review and recovery

English | [中文](0005-session-lifecycle-and-recovery.zh.md)

| Field | Value |
| :--- | :--- |
| Status | Accepted. Training Wheels labels in section 1 partially revised by [ADR-0010](0010-desktop-english-first-and-goal-oriented-navigation.md) |
| Date | 2026-12-28 |
| Revises | [ADR-0001](0001-product-shape-and-examiner-centric-workspace.md) sections 2.2–2.4, 2.6 and [ADR-0002](0002-local-first-dual-store-and-core-architecture.md) section 2.4.C |

## 1. Training intent

A lookup while learning and a hint in a timed interview carry different weight. Record the mode and allowed aids before the first answer. Persist actual assistance separately. Changing the mode starts a new attempt.

| Mode | Editor, hints and reference | Timing and outcome |
| :--- | :--- | :--- |
| Learning (v0.1) | Free choice of aids, teaching and solution access | Optional timer. Record learning evidence without a recall grade. |
| Practice (v0.1) | Configurable aids, hints on demand, solution after giving up | Count up. Track independence and offer a grade for an attempted target. |
| Mock Interview (v0.2) | Lock the aid policy and run limit, including zero runs. Withhold the solution until the attempt ends. | Countdown and written approach before coding. Record performance at the deadline. |

Reserve L1 Rehab, L2 OA and L3 Bare for editor Training Wheels. Label examiner hints **Intuition**, **Key API** and **Pseudocode**. Record changes, hints delivered and solution reveals with timestamps. A syntax drill uses the same attempt lifecycle with a short prompt and no mandatory follow-up.

## 2. Transitions owned by the application

The session module validates every command against the current stage, attempt version and deadline. The model supplies content. The application decides whether to advance. Keep the end reason separate from the stage so the debrief can distinguish a timeout from a voluntary stop.

| Event | Transition or effect |
| :--- | :--- |
| Start | Coding opens in `CODING`, preceded by `PRE_BRIEF` in mock mode. Theory opens in `PROMPT`. |
| Run or submit | Failed tests keep `CODING` open. AC offers `FOLLOW_UP` with 1–2 questions about the submitted code. With runs disabled, explicit submission can enter follow-up without claiming AC. |
| Answer theory | `PROMPT → DRILL_DOWN → CHECKLIST_DIFF → DEBRIEF`. Aim for 2–4 probes where needed. Mark untested criteria explicitly. |
| Finish or skip probes | Freeze available answers and proceed to `DEBRIEF`, showing the theory checklist when applicable. Skipped probes remain unassessed. |
| Give up or reach deadline | Freeze the attempt before revealing help. Offer `GUIDED_REVIEW` or go directly to `DEBRIEF` even without a submission. |
| Pause or disconnect | Save `PAUSED` with the prior stage. Resume there unless a mock deadline has passed, in which case use the timeout path. |
| Confirm or skip rating | `DEBRIEF → COMPLETED`. Complete without a rating in Learning, when no target was attempted or when the user skips. Leave the schedule unchanged. |

Guided Review locates the first blocker, reveals one step at a time and invites a retry with the solution hidden. Return to debrief before starting a linked retry. Keep the original outcome intact and mark the immediate retry as exposed to the solution. Only a later independent check can verify recovery.

## 3. Recovery and one-time completion

1. Persist the [card snapshot](0008-content-revisions-and-index-sync.md), stage, version, draft, messages, assistance history, timer and pending operation IDs locally. Checkpoint drafts on a debounce and flush on transitions. Resume from the last committed checkpoint. A mock deadline uses wall time even during disconnection.
2. Keep runner and model calls outside transactions. Match replies to the operation and draft version. Discard stale replies. On timeout, invalid output or missing model, retain the answer and offer retry or manual debrief. Reveal the static rubric only when the mode permits. An infrastructure failure carries no learner penalty.
3. In one SQLite transaction, check session and review-item versions, store the final decision and assessments, append any review log, update its schedule and mark completion. Enforce one completion per session and uniqueness of `(session_id, review_item_id)` in the log. A duplicate confirmation returns the saved result. A conflicting grade or stale item requires reconciliation, never a second update.

**Trade-off and checks.** Checkpointing adds local writes and can lose the last unsaved keystrokes. Test refresh during a hint, timeout while paused, manual completion offline, a double keypress and a crash before commit. The final two cases must yield at most one review after retry.

## 4. Delivery scope

Use Self-Attention for the first end-to-end acceptance scenario. An independent attempt leads to follow-up or Guided Review, saved assessments, one rating and a due task that reopens from the queue. The second session tests the same skill with a different mask shape. The static rubric must support debriefing even when the model is offline.

| Stage | Delivery target |
| :--- | :--- |
| v0.1 | Daily queue, local library, CodeMirror 6 with Vim, three Training Wheels levels, trusted Python/NumPy/PyTorch tests, coding and theory probes, manual debrief, history, recovery and basic FSRS. Target 6 AI implementations, 4 algorithm exercises, 6 theory questions and 4 Syntax Drills. |
| v0.2 | Automatic Syntax Drill suggestions, cross-card skill profiles, time-budgeted planning and Mock Interview Mode. |
| v0.3 | Intake, skill radar, heatmap and workload forecasts. Show sample sizes and gaps when evidence is sparse. |
| Later | Scope project interviews after a separate review of source permissions and scoring. |
