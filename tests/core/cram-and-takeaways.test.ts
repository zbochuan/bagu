import { describe, expect, it } from "vitest";
import { formatCramMarkdown } from "@/core/cram";
import { setupHarness } from "./harness";

describe("Personal takeaways, Cram Mode aggregation, and backup round-trip (#11)", () => {
  it("saves, updates, filters, preserves across evidence deletion, and deletes personal takeaways", async () => {
    const { app, wholeCardItem } = await setupHarness();
    const { session } = await app.startSession({ cardId: wholeCardItem.cardId });

    const saved = await app.saveTakeaway({
      cardId: wholeCardItem.cardId,
      skillId: "tensor.mask_broadcast",
      sessionId: session.id,
      note: "  Guard all-masked softmax rows to avoid NaN  ",
    });
    expect(saved.note).toBe("Guard all-masked softmax rows to avoid NaN");
    expect(saved.skillId).toBe("tensor.mask_broadcast");
    expect(saved.sessionId).toBe(session.id);

    const updated = await app.saveTakeaway({
      id: saved.id,
      cardId: wholeCardItem.cardId,
      skillId: "tensor.mask_broadcast",
      sessionId: session.id,
      note: "Replace -inf rows with 0 after softmax when entire row is masked",
    });
    expect(updated.id).toBe(saved.id);
    expect(updated.createdAt).toBe(saved.createdAt);

    // Visible on session detail and filtered list
    const detail = await app.getSessionDetail(session.id);
    expect(detail.takeaways.map((t) => t.id)).toEqual([saved.id]);
    expect(await app.listTakeaways({ skillId: "tensor.mask_broadcast" })).toHaveLength(1);
    expect(await app.listTakeaways({ skillId: "attention.scaling" })).toHaveLength(0);

    // Validation errors
    await expect(
      app.saveTakeaway({ cardId: wholeCardItem.cardId, note: "   " }),
    ).rejects.toThrow(/1 and 280/);
    await expect(
      app.saveTakeaway({ cardId: "nonexistent.card", note: "note" }),
    ).rejects.toThrow(/not found/i);

    // Raw evidence deletion preserves personal takeaways
    await app.deleteRawEvidence({ sessionId: session.id });
    expect(await app.listTakeaways({ cardId: wholeCardItem.cardId })).toHaveLength(1);

    // Delete removes it
    expect(await app.deleteTakeaway(saved.id)).toEqual({ deleted: true });
    expect(await app.deleteTakeaway(saved.id)).toEqual({ deleted: false });
    expect(await app.listTakeaways()).toHaveLength(0);
  });

  it("aggregates Again/Hard cards, Partial/Fail criteria, syntax lookups, and takeaways into Cram Mode + Markdown", async () => {
    const { app, clock, wholeCardItem } = await setupHarness();

    // Session 1: rated hard, with syntax lookups and a partial + fail criterion
    const s1 = await app.startSession({ cardId: wholeCardItem.cardId });
    await app.recordObservation({
      sessionId: s1.session.id,
      eventType: "syntax_lookup",
      payload: { cheatsheetId: "transformer-math-shapes", title: "Transformer Math & Shapes" },
    });
    await app.recordObservation({
      sessionId: s1.session.id,
      eventType: "syntax_lookup",
      payload: { cheatsheetId: "transformer-math-shapes", title: "Transformer Math & Shapes" },
    });
    await app.recordObservation({
      sessionId: s1.session.id,
      eventType: "syntax_lookup",
      payload: { cheatsheetId: "pytorch-indexing", title: "PyTorch Indexing" },
    });
    const ev1 = await app.evaluateSession({ sessionId: s1.session.id, preferManual: true });
    await app.completeSession({
      sessionId: s1.session.id,
      rating: "hard",
      expectedSessionVersion: ev1.session.version,
      manualAssessments: [
        {
          criterionId: "scaling",
          verdict: "partial",
          rationale: "Forgot sqrt(d_k) explanation under pressure.",
          evidenceIds: [],
        },
        {
          criterionId: "mask",
          verdict: "fail",
          rationale: "Broadcast shape mismatch on (B, 1, 1, K).",
          evidenceIds: [],
        },
      ],
    });
    await app.saveTakeaway({
      cardId: wholeCardItem.cardId,
      skillId: "tensor.mask_broadcast",
      sessionId: s1.session.id,
      note: "Always expand key padding mask to (B, 1, 1, K).",
    });

    // Session 2: rated again on same card, soft-deleted lookup should be excluded
    clock.advanceDays(1);
    const s2 = await app.startSession({ cardId: wholeCardItem.cardId });
    await app.recordObservation({
      sessionId: s2.session.id,
      eventType: "syntax_lookup",
      payload: { cheatsheetId: "deleted-sheet", title: "Should Be Excluded" },
    });
    await app.deleteRawEvidence({ sessionId: s2.session.id });
    const ev2 = await app.evaluateSession({ sessionId: s2.session.id, preferManual: true });
    await app.completeSession({
      sessionId: s2.session.id,
      rating: "again",
      expectedSessionVersion: ev2.session.version,
      manualAssessments: [
        {
          criterionId: "scaling",
          verdict: "pass",
          rationale: "Clean now.",
          evidenceIds: [],
        },
        {
          criterionId: "mask",
          verdict: "fail",
          rationale: "Still tripped on all-masked row.",
          evidenceIds: [],
        },
      ],
    });

    const history = await app.getHistory();
    const { cram } = history;

    expect(cram.takeaways).toHaveLength(1);
    expect(cram.takeaways[0]?.note).toContain("(B, 1, 1, K)");

    expect(cram.hardCards).toHaveLength(1);
    expect(cram.hardCards[0]).toMatchObject({
      cardId: wholeCardItem.cardId,
      againCount: 1,
      hardCount: 1,
      lastRating: "again",
    });
    expect(cram.hardCards[0]?.takeaways).toHaveLength(1);

    // Human-readable criterion titles resolved from snapshot
    expect(cram.weakCriteria.map((c) => c.criterionId)).toEqual(["mask", "scaling"]);
    expect(cram.weakCriteria[0]).toMatchObject({
      criterionTitle: "Mask broadcast",
      failCount: 2,
      partialCount: 0,
      latestRationale: "Still tripped on all-masked row.",
    });
    expect(cram.weakCriteria[1]).toMatchObject({
      criterionTitle: "Dot-product scaling",
      failCount: 0,
      partialCount: 1,
    });

    // Syntax lookups sorted by frequency desc, soft-deleted excluded
    expect(cram.syntaxLookups.map((l) => [l.cheatsheetId, l.count])).toEqual([
      ["transformer-math-shapes", 2],
      ["pytorch-indexing", 1],
    ]);

    const markdown = formatCramMarkdown(cram);
    expect(markdown).toContain("# Bagu Cram Sheet");
    expect(markdown).toContain("## 1. Personal Takeaways");
    expect(markdown).toContain("## 2. Weak Criteria (Partial / Fail)");
    expect(markdown).toContain("## 3. Cards Rated Again / Hard");
    expect(markdown).toContain("## 4. Frequently Looked-Up Syntax");
    expect(markdown).toContain("Mask broadcast");
    expect(markdown).toContain("Transformer Math & Shapes");
    expect(markdown).toContain("Always expand key padding mask to (B, 1, 1, K).");
  });

  it("round-trips takeaways in backup export/restore and accepts legacy backups without takeaways", async () => {
    const { app, wholeCardItem } = await setupHarness();
    const { session } = await app.startSession({ cardId: wholeCardItem.cardId });
    const note = await app.saveTakeaway({
      cardId: wholeCardItem.cardId,
      skillId: "attention.scaling",
      sessionId: session.id,
      note: "Divide logits by sqrt(d_k) before masked_fill.",
    });

    // Enable a cloud provider before export to confirm restore turns AI off
    await app.updateSettings({
      privacyPolicy: "cloud_minimal",
      activeProviderId: "openai",
      providers: [
        {
          providerId: "openai",
          displayName: "Cloud",
          kind: "openai_compatible",
          baseUrl: "https://api.openai.com/v1",
          model: "gpt-4o-mini",
          optedIn: true,
          optedInAt: "2026-12-28T05:00:00.000Z",
          tokenBudget: 6000,
        },
      ],
    });

    const exported = await app.exportWorkspaceData();
    expect(exported.takeaways).toEqual([note]);

    // Delete takeaway, then restore exported backup -> takeaway returns & AI is off
    await app.deleteTakeaway(note.id);
    expect(await app.listTakeaways()).toHaveLength(0);

    await app.restoreWorkspaceData(exported);
    expect(await app.listTakeaways()).toEqual([note]);
    const settingsAfter = await app.getSettings();
    expect(settingsAfter.privacyPolicy).toBe("local_only");
    expect(settingsAfter.activeProviderId).toBeNull();
    expect(settingsAfter.providers[0]?.optedIn).toBe(false);

    // Legacy backup without `takeaways` property restores cleanly with 0 takeaways
    const { takeaways: _omitted, ...legacyBackup } = exported;
    void _omitted;
    await app.restoreWorkspaceData(legacyBackup);
    expect(await app.listTakeaways()).toHaveLength(0);
  });
});
