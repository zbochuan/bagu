import type { AppContainer } from "@/application";

export async function seedOneCard(container: AppContainer) {
  const now = new Date().toISOString();
  const { createRepositoryBundle } = await import(
    "@/infrastructure/db/repositories"
  );
  const repos = createRepositoryBundle(container.dbHandle.db);
  await repos.skills.upsert({
    id: "tensor.mask_broadcast",
    name: "Mask Broadcasting",
    domain: "ai",
    description: "Attention mask broadcasting",
    createdAt: now,
  });
  const payload = {
    card_id: "attention.test",
    content_revision: 1,
    rubric_revision: 1,
    type: "ai_coding" as const,
    title: "Test Self-Attention",
    domain: "ai",
    difficulty: "medium" as const,
    task_key: "attention.test",
    skill_ids: ["tensor.mask_broadcast"],
    entrypoint: "scaled_dot_product_attention",
    prompt_markdown: "Implement attention.",
    starter_code: "def scaled_dot_product_attention(q, k, v, mask=None):\n    pass\n",
    solution_code: "def scaled_dot_product_attention(q, k, v, mask=None):\n    return v\n",
    fixtures: [],
    rubric: [
      {
        id: "crit.scale",
        skill_id: "tensor.mask_broadcast",
        required: true,
        title: "Scaling factor",
        description: "Uses 1/sqrt(d_k)",
        criteria: ["Divides by sqrt(d_k)"],
      },
    ],
    follow_up_prompts: ["What happens at 128k context?"],
    cheatsheet_refs: [],
    hints: [{ tier: "intuition" as const, content: "Scale dot products before softmax." }],
    time_budget_min: 15,
  };
  const digest = "digest_test_attention_v1";
  await repos.cards.upsert({
    id: "attention.test",
    slug: "attention-test",
    type: "ai_coding",
    title: "Test Self-Attention",
    domain: "ai",
    difficulty: "medium",
    tags: ["attention"],
    source: "seed",
    taskKey: "attention.test",
    contentPath: "ai-coding/attention-test.md",
    contentRevision: 1,
    rubricRevision: 1,
    contentHash: "hash_c1",
    rubricHash: "hash_r1",
    fixturesHash: "hash_f1",
    activeSnapshotDigest: digest,
    timeBudgetMin: 15,
    skillIds: ["tensor.mask_broadcast"],
    cheatsheetRefs: [],
    archivedAt: null,
    compatibilityFlag: false,
    updatedAt: now,
  });
  await repos.snapshots.insertIfAbsent({
    digest,
    cardId: "attention.test",
    contentRevision: 1,
    rubricRevision: 1,
    contentHash: "hash_c1",
    rubricHash: "hash_r1",
    fixturesHash: "hash_f1",
    payload,
    createdAt: now,
  });
  await repos.reviewItems.upsert({
    id: "ri_card_attention.test",
    cardId: "attention.test",
    skillId: null,
    taskKey: "attention.test",
    targetType: "card",
    prompt: "Test Self-Attention",
    successCondition: "Pass fixtures and follow-up",
    compatibleSnapshotDigest: digest,
    status: "active",
    version: 1,
    createdAt: now,
    updatedAt: now,
  });
  const initState = container.fsrs.createInitialState(
    "ri_card_attention.test",
    new Date(Date.now() - 3600_000),
  );
  await repos.fsrs.upsertState(initState);
}
