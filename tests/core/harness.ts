import { afterEach } from "vitest";
import { createInitializedDb, type BaguDbHandle } from "@/infrastructure/db/client";
import { DrizzleUnitOfWork, createRepositoryBundle } from "@/infrastructure/db/repositories";
import { TsFsrsAdapter } from "@/infrastructure/fsrs";
import {
  createBaguApplication,
  RandomIdGenerator,
  type BaguApplication,
} from "@/application";
import type {
  CardRecord,
  CardSnapshotRecord,
  EvaluatorResponse,
  ExaminerTurnResponse,
  ReviewItem,
  RunnerResult,
} from "@/core/contracts";
import type { ClockPort, LlmEvaluatorPort, LlmExaminerPort, RunnerPort } from "@/core/ports";

class FakeClock implements ClockPort {
  private currentMs: number;
  constructor(initialIso = "2026-12-28T05:00:00.000Z") {
    this.currentMs = Date.parse(initialIso);
  }
  advanceMinutes(min: number): void {
    this.currentMs += min * 60_000;
  }
  advanceDays(days: number): void {
    this.currentMs += days * 86_400_000;
  }
  now(): Date {
    return new Date(this.currentMs);
  }
  nowIso(): string {
    return new Date(this.currentMs).toISOString();
  }
}

const handles: BaguDbHandle[] = [];

afterEach(() => {
  while (handles.length > 0) {
    handles.pop()!.close();
  }
});

export async function setupHarness(options?: {
  runner?: RunnerPort;
  examiner?: LlmExaminerPort;
  evaluator?: LlmEvaluatorPort;
}) {
  const dbHandle = await createInitializedDb(":memory:");
  handles.push(dbHandle);
  const repos = createRepositoryBundle(dbHandle.db);
  const unitOfWork = new DrizzleUnitOfWork(dbHandle.db);
  const fsrs = new TsFsrsAdapter({ enableFuzz: false });
  const clock = new FakeClock("2026-12-28T05:00:00.000Z");
  const ids = new RandomIdGenerator();

  const nowIso = clock.nowIso();

  // Seed skills
  await repos.skills.upsert({
    id: "attention.scaling",
    name: "Attention Scaling",
    domain: "transformers",
    description: "Scale QK^T by 1/sqrt(d_k).",
    createdAt: nowIso,
  });
  await repos.skills.upsert({
    id: "tensor.mask_broadcast",
    name: "Tensor Mask Broadcasting",
    domain: "transformers",
    description: "Broadcast key padding / causal masks.",
    createdAt: nowIso,
  });

  // Seed attention.self card + snapshot + whole-card review item
  const attentionSnap: CardSnapshotRecord = {
    digest: "snap_attention_v1",
    cardId: "attention.self",
    contentRevision: 1,
    rubricRevision: 1,
    contentHash: "ch1",
    rubricHash: "rh1",
    fixturesHash: "fh1",
    createdAt: nowIso,
    payload: {
      card_id: "attention.self",
      content_revision: 1,
      rubric_revision: 1,
      type: "ai_coding",
      title: "Scaled Dot-Product Self-Attention",
      domain: "transformers",
      difficulty: "medium",
      task_key: "attention.self",
      skill_ids: ["attention.scaling", "tensor.mask_broadcast"],
      entrypoint: "scaled_dot_product_attention",
      prompt_markdown: "Implement scaled dot-product attention with broadcasting mask.",
      starter_code: "def scaled_dot_product_attention(q, k, v, mask=None):\n    pass\n",
      solution_code: "def scaled_dot_product_attention(q, k, v, mask=None):\n    # reference\n    return q\n",
      fixtures: [
        {
          id: "fx_mask_b11k",
          name: "Key padding mask (B, 1, 1, K)",
          args: [],
          kwargs: {},
          comparator_id: "attention_properties",
          comparator_config: { mask_shape: [2, 1, 1, 4], atol: 1e-5 },
          requires_torch: false,
          is_hidden: false,
        },
      ],
      rubric: [
        {
          id: "scaling",
          skill_id: "attention.scaling",
          required: true,
          title: "Dot-product scaling",
          description: "Variance scaling.",
          criteria: ["Scale by 1/sqrt(d_k) to prevent softmax saturation."],
        },
        {
          id: "mask",
          skill_id: "tensor.mask_broadcast",
          required: true,
          title: "Mask broadcast",
          description: "Align mask over heads and queries.",
          criteria: ["Broadcast key padding mask properly."],
        },
      ],
      follow_up_prompts: [
        "Why do we divide dot products by sqrt(d_k)?",
        "How would you broadcast a (B, K) key padding mask?",
      ],
      cheatsheet_refs: ["transformer-math-shapes"],
      hints: [],
      time_budget_min: 20,
    },
  };

  const attentionCard: CardRecord = {
    id: "attention.self",
    slug: "self-attention",
    type: "ai_coding",
    title: "Scaled Dot-Product Self-Attention",
    domain: "transformers",
    difficulty: "medium",
    tags: ["attention"],
    source: "seed",
    taskKey: "attention.self",
    contentPath: "content/ai-coding/self-attention.md",
    contentRevision: 1,
    rubricRevision: 1,
    contentHash: "ch1",
    rubricHash: "rh1",
    fixturesHash: "fh1",
    activeSnapshotDigest: attentionSnap.digest,
    timeBudgetMin: 20,
    skillIds: ["attention.scaling", "tensor.mask_broadcast"],
    cheatsheetRefs: ["transformer-math-shapes"],
    archivedAt: null,
    compatibilityFlag: false,
    updatedAt: nowIso,
  };

  await repos.cards.upsert(attentionCard);
  await repos.skills.replaceCardSkills(attentionCard.id, attentionCard.skillIds);
  await repos.snapshots.insertIfAbsent(attentionSnap);

  const wholeCardItem: ReviewItem = {
    id: "ri_attention_card",
    cardId: "attention.self",
    skillId: null,
    taskKey: "attention.self",
    targetType: "card",
    prompt: "Implement Scaled Dot-Product Self-Attention.",
    successCondition: "Pass fixtures and rubric.",
    compatibleSnapshotDigest: attentionSnap.digest,
    status: "active",
    version: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  await repos.reviewItems.upsert(wholeCardItem);
  await repos.fsrs.upsertState(
    fsrs.createInitialState(wholeCardItem.id, clock.now()),
  );

  // Seed a variant card testing tensor.mask_broadcast on a DIFFERENT mask shape
  const variantSnap: CardSnapshotRecord = {
    digest: "snap_mha_v1",
    cardId: "attention.multi_head",
    contentRevision: 1,
    rubricRevision: 1,
    contentHash: "ch2",
    rubricHash: "rh2",
    fixturesHash: "fh2",
    createdAt: nowIso,
    payload: {
      ...attentionSnap.payload,
      card_id: "attention.multi_head",
      title: "Multi-Head Attention (B, K) Mask Variant",
      task_key: "attention.multi_head",
      skill_ids: ["tensor.mask_broadcast"],
      fixtures: [
        {
          id: "fx_mask_bk",
          name: "Broadcast (B, K) key padding mask",
          args: [],
          kwargs: {},
          comparator_id: "attention_properties",
          comparator_config: { mask_shape: [2, 4], atol: 1e-5 },
          requires_torch: false,
          is_hidden: false,
        },
      ],
      rubric: [
        {
          id: "mask_variant",
          skill_id: "tensor.mask_broadcast",
          required: true,
          title: "Mask broadcast on (B, K)",
          description: "Reshape (B, K) -> (B, 1, 1, K).",
          criteria: ["Broadcast (B, K) key padding mask cleanly."],
        },
      ],
    },
  };
  await repos.cards.upsert({
    ...attentionCard,
    id: "attention.multi_head",
    slug: "multi-head-attention",
    title: "Multi-Head Attention (B, K) Mask Variant",
    taskKey: "attention.multi_head",
    contentPath: "content/ai-coding/multi-head-attention.md",
    activeSnapshotDigest: variantSnap.digest,
    skillIds: ["tensor.mask_broadcast"],
  });
  await repos.skills.replaceCardSkills("attention.multi_head", [
    "tensor.mask_broadcast",
  ]);
  await repos.snapshots.insertIfAbsent(variantSnap);

  const defaultRunner: RunnerPort = options?.runner ?? {
    async execute(): Promise<RunnerResult> {
      return {
        verdict: "AC",
        phase: "complete",
        error: null,
        startup_ms: 5,
        import_ms: 10,
        execution_ms: 2,
        validation_ms: 1,
        stdout: "",
        stderr: "",
        truncated: false,
        stdout_truncated: false,
        stderr_truncated: false,
        cases: [
          {
            id: "fx_1",
            name: "mask",
            verdict: "AC",
            passed: true,
            phase: "complete",
            execution_ms: 2,
            validation_ms: 1,
            message: "ok",
            details: {},
          },
        ],
      };
    },
  };

  const defaultExaminer: LlmExaminerPort = options?.examiner ?? {
    async respond(req): Promise<ExaminerTurnResponse> {
      return {
        message: `Examiner probe for ${req.stage} (${req.requestedHintTier ?? "probe"}).`,
        hintTier: req.requestedHintTier ?? null,
        suggestedAction: "continue",
        model: "fake-examiner",
        promptVersion: "v1",
        isFallback: false,
      };
    },
  };

  const defaultEvaluator: LlmEvaluatorPort = options?.evaluator ?? {
    async evaluate(req): Promise<EvaluatorResponse> {
      const firstId = req.validEvidenceIds[0] ?? "";
      return {
        assessments: req.rubric.map((c) => ({
          criterion_id: c.id,
          skill_id: c.skill_id,
          verdict: "pass",
          evidence_ids: firstId ? [firstId] : [],
          assistance_used: [],
          confidence: 0.9,
          rationale: `Passed ${c.id} with evidence.`,
        })),
        interview_feedback: {
          correctness: "All fixtures passed.",
          independence: "Independent attempt.",
          reasoning: "Clear explanation.",
          expression: "Concise.",
        },
        suggested_rating: "good",
        suggested_rating_reason: "Solid unaided recall.",
        proposed_tasks: [],
        model: "fake-evaluator",
        prompt_version: "v1",
      };
    },
  };

  const app: BaguApplication = createBaguApplication({
    repos,
    unitOfWork,
    fsrs,
    runner: defaultRunner,
    examiner: defaultExaminer,
    evaluator: defaultEvaluator,
    clock,
    ids,
  });

  return { app, dbHandle, repos, clock, wholeCardItem };
}
