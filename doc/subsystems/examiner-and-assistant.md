# Examiner and Assistant Subsystem

English | [中文](examiner-and-assistant.zh.md)

The **examiner-and-assistant** subsystem separates Socratic questioning from rubric evaluation, enforces in-session evidence validation, provides deterministic offline fallback grading, and connects optional ChatGPT (Codex CLI) or Claude (Claude Code) subscriptions ([ADR-0006](../ADR/0006-runner-trust-boundary-and-data-privacy.md), [ADR-0007](../ADR/0007-rubrics-evidence-and-evaluation.md)).

## 1. Owned Source Scope

- **Contracts & Subscription Registry**: `src/core/contracts/llm.ts`, `src/core/assistant-status.ts`, `src/core/subscriptions.ts`, `src/core/stream-lines.ts`
- **Rubric & Weakness Engines**: `src/core/assessment/expression.ts`, `src/core/assessment/prefill.ts`, `src/core/assessment/rubric.ts`, `src/core/assessment/weakness.ts`
- **Application Orchestration**: `src/application/examiner.ts`, `src/application/evaluation.ts`, `src/application/assistant.ts`
- **Provider & CLI Adapters**: `src/infrastructure/llm/outbound-client.ts`, `src/infrastructure/llm/configured-client.ts`, `src/infrastructure/llm/api-key-store.ts`, `src/infrastructure/llm/connection-test.ts`, `src/infrastructure/llm/codex.ts`, `src/infrastructure/llm/codex-stream.ts`, `src/infrastructure/llm/claude.ts`, `src/infrastructure/llm/cli.ts`, `src/infrastructure/llm/subscription-login.ts`, `src/infrastructure/llm/examiner.ts`, `src/infrastructure/llm/evaluator.ts`, `src/infrastructure/llm/eval-check.ts`
- **BFF Endpoints**: `src/app/api/chatgpt/route.ts`, `src/app/api/claude/route.ts`, `src/app/api/settings/route.ts`, `src/app/api/settings/test/route.ts`, `src/app/api/_lib/assistant.ts`, `src/app/api/_lib/subscription.ts`

## 2. Authoritative Contracts

Source: `src/core/contracts/llm.ts`

```ts type-equiv
const PayloadPreviewSchema = z.object({
  role: LlmRoleSchema,
  policyApplied: PrivacyPolicySchema,
  destination: z.string(),
  includedSections: z.array(z.string()),
  excludedSections: z.array(z.string()),
  redactions: z.array(RedactionFindingSchema),
  estimatedTokens: z.number().int().nonnegative(),
  sanitizedPayload: z.string(),
  blocked: z.boolean(),
  blockReason: z.string().nullable(),
});
type PayloadPreview = z.infer<typeof PayloadPreviewSchema>;

const EvaluatorResponseSchema = z.object({
  assessments: z.array(EvaluatorCriterionOutputSchema),
  interview_feedback: InterviewFeedbackSchema,
  suggested_rating: FsrsRatingSchema.nullable(),
  suggested_rating_reason: z.string().nullable(),
  proposed_tasks: z
    .array(
      z.object({
        skill_id: SafeIdentifierSchema,
        task_key: SafeIdentifierSchema,
        title: z.string().min(1),
        prompt: z.string().min(1),
        success_condition: z.string().min(1),
      }),
    )
    .default([]),
  model: z.string(),
  prompt_version: z.string(),
});
type EvaluatorResponse = z.infer<typeof EvaluatorResponseSchema>;
```

Source: `src/core/subscriptions.ts`

```ts type-equiv
const subscriptions = {
  chatgpt: {
    name: "ChatGPT", cli: "Codex", baseUrl: "https://chatgpt.com",
    bin: "BAGU_CODEX_BIN", help: "https://developers.openai.com/codex/auth/",
  },
  claude: {
    name: "Claude", cli: "Claude Code", baseUrl: "https://claude.ai",
    bin: "BAGU_CLAUDE_BIN", help: "https://code.claude.com/docs/en/setup",
  },
} as const;

type Connection = {
  status: "connected" | "missing" | "api_key" | "signed_out" | "pending" | "failed";
  url?: string;
};
```

## 3. Examiner, Evaluator, and Subscription Invariants

1. **Role Separation & Evidence Verification**: `LlmEvaluatorPort` never sees examiner verdict hints. Every returned criterion judgment must reference valid in-session `evidence_ids` via `validateAssessmentsAgainstRubric`; fabricated IDs or overridden test failures fall back safely to static/manual review.
   - A coding question and its reply stay in the conversation. Both are excluded from probes, grading, expression analysis and evidence links. Offline help uses only the latest run’s parser diagnostic and line, with no hint penalty. If unavailable, it suggests running the code or connecting an assistant. Connected replies count as hints for independence. The assistant receives the current question, task, draft code and a limited syntax summary under the active privacy policy. Runner logs, prior conversations and reference solutions stay local.
2. **Official CLI Subscription Delegation**: `bagu` never stores subscription OAuth tokens. Official `codex` and `claude` CLIs own browser authentication (`BAGU_CODEX_BIN` / `BAGU_CLAUDE_BIN`), while switching to `local_only` halts outbound sharing immediately without signing out the CLI.
3. **Streamed Progress & Cancellation**: Hints and probe replies stream NDJSON deltas through `src/core/stream-lines.ts`; aborting releases the session assistant claim without corrupting saved drafts.
4. **Scoped Secrets, Connection Self-Check & Strictness Probes**: User-entered API keys live in `data/llm-secrets.json` (mode `0600`) bound to `(providerId, normalizedBaseUrl)`, never returned in `/api/settings` or `/api/export` backups, and never logged. `POST /api/settings/test` validates reachability, auth status, and latency while enforcing HTTPS/opt-in/policy boundaries. For a selected endpoint without consent, the assistant reports offline status and directs the user to review sharing permissions in Settings. `src/application/examiner.ts` drives probe rounds from session strictness (`gentle=2`, `standard=3`, `pressure=4`) and honors examiner `suggestedAction` (including `[[READY_FOR_CHECKLIST]]` early convergence) without emitting dangling follow-up questions when debrief or checklist opens.
5. **Framing-Only Bagu Outline Hints**: Requesting `tier: "outline"` on a `bagu` card serves the curated topic-label-only `outline` hint (or a neutral framing fallback) without invoking an LLM or leaking answers/formulas, records a `hint_request` observation, and counts as assisted recall in `deriveConservativeSuggestedRating`. After a `card_prompt` opening, offline drill-down asks `follow_up_prompts[0]` and keeps the session in `DRILL_DOWN` until the strictness probe count is reached without emitting an unanswered follow-up on transition.
   - Offline Two Sum hints build on Python 04. **Key API** explains how to check the dictionary for the complement before storing the current index. **Pseudocode** walks through equal values at different indices. Older snapshots without these hints use their own reasoning criterion when any rubric skill starts with `algo.`, even when the reasoning skill is `python.dicts_lookup`.
   - In **Top-K Largest with Python heapq**, **Key API** lists the available heap operations. **Pseudocode** covers the empty result for nonpositive `k`, keeping up to `k` values in a min-heap, counting duplicates and returning values in descending order. Older drafts keep their original snapshot and receive a short offline prompt about the same steps. Both hints count as assistance.
6. **Deterministic Expression Structure Feedback**: `src/core/assessment/expression.ts` (`analyzeExpressionStructure`, `formatExpressionFeedback`, `mergeExpressionFeedback`) evaluates bilingual learner answers for conclusion-first framing, structural hierarchy, and 90s verbosity/rambling checks. Both `buildStaticRubricDebrief` and `EvaluatorAdapter` (system prompt, manual fallback, and validated LLM output merge) populate `interview_feedback.expression` with concrete structure guidance.
7. **Evidence and transfer.** Offline `computeDeterministicPrefills` suggests only an ungraded `correctness` criterion from an unassisted AC or WA with test cases and an observation ID. Explanation and complexity need separate evidence. Good requires all required checks to pass. `src/application/transfer.ts` uses the first eligible independent Practice variant after the gap was first recorded, grouping criteria per skill and session. A later success cannot erase a failed first check. Both model and offline rating suggestions require coverage of the required criteria before recommending success. Using L1 at any point counts as assistance. The learner still chooses the final rating. Earlier solution reveals for a variant, including cleared observations, exclude it from transfer. Later reveals do not erase earlier checks. Evaluation and completion use the `retryAfterReveal` flag saved when a retry starts. Discarding the original draft cannot change that assistance record.
   - When evidence is cleared after an L1 change, `clearedL1` keeps the attempt ineligible for independent transfer and limits rating suggestions. Deleted observations stay out of model requests.

## 4. Verified Usage Example

```ts check
import { isSubscription, subscriptions } from "@/core/subscriptions";
import { validateAssessmentsAgainstRubric } from "@/core/assessment";

const hasCodex = isSubscription("chatgpt") && subscriptions.chatgpt.bin === "BAGU_CODEX_BIN";
const validated = validateAssessmentsAgainstRubric({
  sessionId: "sess_demo",
  cardId: "attention.self",
  rubricRevision: 1,
  rubric: [
    {
      id: "scaling",
      skill_id: "attention.scaling",
      required: true,
      title: "Dot-product scaling",
      description: "",
      criteria: ["Scale by 1/sqrt(d_k) before softmax."],
    },
  ],
  outputs: [],
  validEvidenceIds: new Set(["obs_run_1"]),
  evaluatorType: "static",
  evaluatorModel: null,
  promptVersion: null,
  createdAt: "2026-12-28T00:00:00.000Z",
  nextId: (prefix) => `${prefix}_1`,
});
void hasCodex;
void validated.coverageComplete;
```
