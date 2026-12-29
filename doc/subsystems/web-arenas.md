# Web Arenas and Editor Subsystem

English | [中文](web-arenas.zh.md)

The **web-arenas** subsystem delivers the browser UI across the Command Center, Coding Arena, Bagu Grilling Arena, Syntax Drills, History, and Settings, including the CodeMirror 6 + Vim editor with Compartment-swapped Training Wheels ([ADR-0001](../ADR/0001-product-shape-and-examiner-centric-workspace.md), [ADR-0002](../ADR/0002-local-first-dual-store-and-core-architecture.md)).

## 1. Owned Source Scope

- **Next.js App Router Pages**: `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/coding/page.tsx`, `src/app/coding/[sessionId]/page.tsx`, `src/app/bagu/page.tsx`, `src/app/bagu/[sessionId]/page.tsx`, `src/app/drills/page.tsx`, `src/app/drills/[sessionId]/page.tsx`, `src/app/history/page.tsx`, `src/app/settings/page.tsx`, `next.config.ts`
- **Client Transport & Session State**: `src/components/lib/api-client.ts`, `src/components/lib/usePracticeSession.ts`, `src/components/lib/useStartRelatedSession.ts`, `src/components/lib/ui-types.ts`, `src/components/lib/AssistantProgress.tsx`, `src/components/lib/i18n.tsx`, `src/components/lib/weakness-helpers.ts`, `src/components/lib/weakness-actions.ts`
- **Markdown & Math Rendering**: `src/components/ui/MarkdownView.tsx`, `src/components/ui/markdown-math.ts`
- **CodeMirror 6 Editor**: `src/components/editor/CodeEditor.tsx`, `src/components/editor/python-completions.ts`
- **Arena & Settings Views**: `src/components/command-center/CommandCenterView.tsx`, `src/components/command-center/PracticeHistory.tsx`, `src/components/coding/CodingArenaView.tsx`, `src/components/coding/CodingToolbar.tsx`, `src/components/coding/ExaminerPane.tsx`, `src/components/coding/DebriefPanel.tsx`, `src/components/coding/DebriefChecklist.tsx`, `src/components/coding/DebriefFeedbackGrid.tsx`, `src/components/coding/CompletionCard.tsx`, `src/components/coding/PersonalTakeawayInput.tsx`, `src/components/coding/WeaknessFollowUpSection.tsx`, `src/components/coding/CompletedWeaknessSection.tsx`, `src/components/coding/EvidencePill.tsx`, `src/components/coding/evidence-labels.ts`, `src/components/coding/GiveUpModal.tsx`, `src/components/coding/EditorOnboardingBanner.tsx`, `src/components/coding/PreCodingAlignmentStrip.tsx`, `src/components/coding/ProblemPanel.tsx`, `src/components/coding/TestCaseViews.tsx`, `src/components/coding/ScratchpadPanel.tsx`, `src/components/coding/editor-preferences.ts`, `src/components/coding/test-case-metadata.ts`, `src/components/coding/scratchpad-runner.ts`, `src/components/coding/scratchpad-snippet.ts`, `src/components/coding/ArenaCardPicker.tsx`, `src/components/coding/TopicRoadmap.tsx`, `src/components/coding/CardFilters.tsx`, `src/components/coding/ArenaCardItem.tsx`, `src/components/coding/QuickIntakeModal.tsx`, `src/components/coding/QuickIntakeCandidateList.tsx`, `src/components/bagu/BaguArenaView.tsx`, `src/components/bagu/BaguAnswerComposer.tsx`, `src/components/bagu/composer-helpers.ts`, `src/components/bagu/speech-helpers.ts`, `src/components/bagu/useVoiceDictation.ts`, `src/components/bagu/ReferenceAnswerPanel.tsx`, `src/components/history/HistoryView.tsx`, `src/components/history/CramModeView.tsx`, `src/components/history/HistoryConfirmModals.tsx`, `src/components/settings/SettingsView.tsx`, `src/components/settings/CustomProvidersPanel.tsx`, `src/components/settings/SubscriptionConnection.tsx`, `src/components/settings/BackupPanel.tsx`, `src/components/settings/DataMaintenancePanel.tsx`

## 2. Authoritative Contracts

Source: `src/components/lib/ui-types.ts`

```ts type-equiv
interface StartSessionPayload {
  cardId: string;
  mode?: SessionMode;
  strictness?: Strictness;
  assistLevel?: "L1" | "L2" | "L3";
  reviewItemId?: string | null;
  parentSessionId?: string | null;
}

type HintRequestPayload = {
  tier: HintTier;
  draftCode?: string;
  draftAnswer?: string;
  expectedVersion?: number;
};
```

## 3. Client and Editor Invariants

1. **Compartment-Based Training Wheels**: `CodeEditor.tsx` reconfigures `L1` (curated NumPy/PyTorch/stdlib completions + lint), `L2` (keywords + buffer identifiers), and `L3` (bare Vim/Python highlighting) in place via CodeMirror `Compartment` instances without remounting or losing Vim registers.
2. **Automatic CSRF Handshake & Retry**: `api-client.ts` lazily fetches `/api/csrf`, deduplicates concurrent token requests, attaches `x-bagu-csrf` on every `POST`, and retries once on a `403` CSRF expiration.
3. **Debounced Draft Checkpoints & Stream Cancel**: `usePracticeSession.ts` checkpoints dirty drafts with optimistic `expectedVersion` tracking, flushes pending edits before stage-changing actions, and supports cancelling active assistant streams without losing local text.
4. **First-Visit Keymap Onboarding & Transparent Testing**: First-time users in `CodingArenaView.tsx` start in Standard keymap with a non-intrusive `EditorOnboardingBanner` to pick `Standard (VS Code)` or `Vim` plus default assist level (`L1/L2/L3`). `ProblemPanel.tsx` previews public fixture shapes/criteria before the first run, keeps hidden cases labeled separately as `Hidden Edge Cases`, highlights structured `Expected vs. Actual` shape/numeric diffs, offers an optional collapsible `PreCodingAlignmentStrip`, and exposes an ungraded trusted local Python `ScratchpadPanel` via `/api/sessions/[id]/scratchpad`.
5. **Transparent AI Online/Offline Status**: `AppShell.tsx` surfaces the active model vs offline manual mode via `AssistantStatusBadge` sourced from `/api/settings`, `CustomProvidersPanel.tsx` provides API key entry, outbound consent, and connection self-check via `POST /api/settings/test`, and `DebriefPanel.tsx` disables `Evaluate (AI)` with a direct `/settings` link when offline.
6. **Single-Focus Bagu Arena**: In `Practice` mode, `BaguArenaView.tsx` hides the duplicate top `Prompt` card and `### Key Concepts to Cover` outline while an examiner opening is active, exposes an on-demand `Outline Hint` button (`tier: "outline"`), and disables `Checklist Diff` until grilling completes or the learner clicks `End & Reveal Checklist`. `Learning` mode keeps the study prompt, checklist, `ReferenceAnswerPanel` (intuition diagram, 90s spoken script, pitfall comparison), and `CheatsheetDrawer` open, collapses `Key Concepts to Cover` by default via `resolveBaguPromptDisplay` (never duplicating outline-only cards) and `resolveLearningOutlineVisible` (auto-expanding on first submission while letting learners toggle it closed again afterward or when completed), and provides a 1-click `Close Reference · Start Blind Practice` transition CTA.
7. **Hypercorrection Redo Loop**: Both `BaguArenaView.tsx` and `CodingArenaView.tsx` (via `ExaminerPane.tsx`, `DebriefPanel.tsx`, and `useStartRelatedSession.ts`) show a 1-click `Hide Answer · Redo Now` action after Practice give-up, solution exposure, or `partial`/`fail` rubric verdicts, launching a linked Practice session (`parentSessionId`) with reference answers hidden. `CheatsheetDrawer.tsx` matches `cheatsheet_refs` by both `id` and `contentPath`.
8. **Dual-Modality Bagu Composer & 90s Pacing**: `BaguAnswerComposer.tsx` toggles between default `Freeform` (preserving the `"Write your explanation"` placeholder) and 3-slot `Bullet Schema` mode (`① One-sentence Conclusion`, `② Core Mechanism & Formula`, `③ Boundaries & Engineering Trade-offs`), serialized via `composer-helpers.ts` to clean Markdown through the existing answer submission flow. Local-first Push-to-Talk dictation (`speech-helpers.ts`) requires on-device `SpeechRecognition` (`processLocally = true`) with explicit privacy notice, pointer-captured hold release, finalize-before-submit handling, and graceful fallback when local recognition is unavailable. A per-turn, pause-aware `90s Golden Window` indicator ignores hint messages (`hintTier != null`) and resets only on new prompts/turns, and `DebriefPanel.tsx` surfaces expression-structure badges (`Conclusion-first`, `Hierarchy`, pacing) alongside `Expression` feedback.
9. **KaTeX Math Isolation & Interactive Evidence Traceability**: `MarkdownView.tsx` and `markdown-math.ts` render inline `$...$` and display `$$...$$` formulas via KaTeX (`trust: false`) while keeping fenced/inline code blocks, escaped dollars, prices, and shell variables literal. `evidence-labels.ts` and `EvidencePill.tsx` map raw `msg_*`/`obs_*` evidence IDs into clickable turn/run anchors that scroll to and highlight the corresponding transcript message or test run record (including historical run inspection via `TestCaseViews.tsx`). `i18n.tsx` persists the EN/ZH UI locale in `localStorage`, and bulk raw evidence deletion lives under `DataMaintenancePanel.tsx` inside Settings.
10. **Atomic Weakness Drill Loop**: `DebriefPanel.tsx` + `WeaknessFollowUpSection.tsx` let users 1-click enroll `partial`/`fail` criteria or `proposedWeaknesses` into the targeted review queue (linking matching `syntax_drill` cards when present) and display `Confirmed → Improving → Resolved` progression after completion. `PracticeHistory.tsx` and `HistoryView.tsx` expose `Add to 3m Queue` (`create_review_item`) and `Targeted Check →` launchers via `weakness-actions.ts`.
11. **Streamlined Debrief, Peak-End Card & Draft Management**: Entering `DEBRIEF` auto-triggers evaluation once via `usePracticeSession.ts`. `DebriefChecklist.tsx` renders editable `SUGGESTED` pre-fills from deterministic evidence (with `EvidencePill` links and i18n labels) so Practice completion converges to `1`–`4` + `Enter`. After completion, `CompletionCard.tsx` shows the FSRS interval delta, today's queue progress, `Next Due Card →` (keyboard `Enter`), and a `3-min Targeted Drill →` button when an active weakness surfaced. `ArenaCardPicker.tsx` / `ArenaCardItem.tsx` show `Resume Draft` plus `Start Fresh` / `Discard Draft` when incomplete drafts exist, and `HistoryView.tsx` (with `HistoryConfirmModals.tsx`) supports resuming or discarding abandoned drafts. `CodingArenaView.tsx` delegates its header and examiner thread to `CodingToolbar.tsx` and `ExaminerPane.tsx`.
12. **Personal Takeaways, Cram Mode & Backup Preview**: `PersonalTakeawayInput.tsx` embeds an optional one-line pitfall note editor inside `DebriefPanel.tsx`, bound to the active card and `skill_id`, refreshing only takeaways via `refreshTakeaways()` so unsaved grading edits persist. `HistoryView.tsx` switches between `History` and `CramModeView.tsx`, offering keyboard-friendly collapsible sprint sections (`e`/`c`), active-recall quick-flip masking (`h`), search filtering, `UNVERIFIABLE` badges for deleted-evidence grades, and 1-click Markdown export (`m`). `BackupPanel.tsx` previews takeaway counts alongside cards, sessions, messages, and reviews while downloading a pre-replace snapshot and keeping legacy backups without `takeaways` restorable.
13. **WCAG 2.1 AA Contrast & 12px Typography Baseline**: `src/app/globals.css` maintains `--text-muted` (`#8b8b94`, ≥ 5.2:1 on elevated surfaces), `--accent-primary` (`#4f46e5`, ≥ 6.2:1 with white button text), `--accent-bg-hover` (`#4338ca`, ≥ 7.9:1 with white text on button hover), and `--accent-focus` (`#818cf8`, ≥ 5.9:1 keyboard focus border contrast). UI components enforce a `12px` (`text-xs`) minimum font size for body, helper, and badge text (removing non-keycap `text-[9px]`/`text-[10px]`/`text-[11px]` overrides, reserving sub-12px solely for `.kbd` key caps), keep `PreCodingAlignmentStrip.tsx` hints unwrapped and full-opacity muted placeholders, and allow the `CodeEditor.tsx` status bar to wrap cleanly (`min-h-6`) in narrow desktop panes.
14. **Single Primary CTA Per Screen**: `CommandCenterView.tsx` keeps at most one filled primary button (`bg-accent`): `Resume Draft` when an active draft exists, the first due review row's `Start` when due items exist without a draft, or `Launch Starter` when the queue is empty; `LeetCode Hot 100` is secondary. `ArenaCardPicker.tsx` / `ArenaCardItem.tsx` highlight only the most recently updated visible `Resume Draft` card and style `+ Quick Intake` and category tabs as secondary. `BaguArenaView.tsx` + `DebriefPanel.tsx` / `RatingPanel.tsx` keep `Finish Session` secondary while the composer is active (`secondaryFinishAction={!isCompleted}`) and promote `Close Reference · Start Blind Practice` only when `isCompleted && !showDebrief`.
15. **Unified Settings Save & Consistent Editor Defaults**: `SettingsView.tsx` exposes a single `Save Settings` primary action, both `/coding` and `/drills` honor the saved `defaultAssistLevel` (`L2` fallback; `ArenaCardPicker.tsx` omits `assistLevel` via `resolveLaunchAssistLevel` while `/api/settings` is still loading so server defaults are never overwritten), and `settings-repository.ts` / schema / DDL all default `vimEnabled` to `false` to match the first-visit Standard keymap onboarding.
16. **Readable Training Wheels Labels**: `AssistLevelMeta` in `Badges.tsx` labels tiers as `L1 · Full Hints`, `L2 · OA Mode` (`Autocomplete for keywords & local names, no lint, cheatsheet available`), and `L3 · Whiteboard`, and every assist selector (`ArenaCardPicker.tsx`, `EditorOnboardingBanner.tsx`, `CodingToolbar.tsx`, `SettingsView.tsx`) renders the selected tier's one-line description visibly without hovering.
17. **English-First Copy Hygiene**: In English mode, `TopicRoadmap.tsx`, `CardFilters.tsx`, `ArenaCardItem.tsx`, and `CommandCenterView.tsx` render English Hot 100 topic labels via `formatHot100Topic()` and readable domain names via `formatDomainLabel()` (using `Object.hasOwn` to guard against prototype keys like `constructor` and `__proto__`). `BaguAnswerComposer.tsx` gates `slot.zhLabel` on `locale === "zh"`, while `ReferenceAnswerPanel.tsx`, `BaguArenaView.tsx`, and `DebriefFeedbackGrid.tsx` render pure English in `en` mode and preserve Chinese timing/retry guidance in `zh` mode.

## 4. Verified Usage Example

```ts check
import { cardTypeRoute, formatDuration, formatPrivacyLabel, type StartSessionPayload } from "@/components/lib/ui-types";

const payload: StartSessionPayload = {
  cardId: "attention.self",
  mode: "practice",
  assistLevel: "L2",
};
const route = cardTypeRoute("ai_coding", "sess_01");
const timerText = formatDuration(125);
const badge = formatPrivacyLabel("local_only");
void payload;
void route;
void timerText;
void badge;
```
