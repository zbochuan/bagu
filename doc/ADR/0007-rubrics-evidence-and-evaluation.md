# ADR-0007: Rubrics, evidence and evaluation quality

English | [中文](0007-rubrics-evidence-and-evaluation.zh.md)

| Field | Value |
| :--- | :--- |
| Status | Accepted |
| Date | 2026-12-28 |
| Revises | [ADR-0001](0001-product-shape-and-examiner-centric-workspace.md) sections 2.3–2.4, 2.6 and [ADR-0002](0002-local-first-dual-store-and-core-architecture.md) section 2.4.C |

## 1. Separate questioning from judgment

A syntax lookup may confirm a parameter. A correct answer after a hint may demonstrate understanding but leaves independent recall uncertain. Preserve both facts and let the user inspect the reasoning behind each assessment.

| Role | Inputs and authority |
| :--- | :--- |
| Examiner | Chooses a permitted hint or probe from the current attempt and relevant past gaps. The [session](0005-session-lifecycle-and-recovery.md) controls timing and answer visibility. |
| Evaluator | Reads the frozen rubric, answers, assistance timeline and trusted test results. Cite evidence for each finding. Exclude earlier diagnoses and the examiner's suggested verdict. |
| Planner | Uses confirmed gaps, due items and the time budget to suggest [review items](0004-card-skill-review-item-and-assessment.md). Only an explicit user rating can advance FSRS. |

These are logical roles in one application. They can share a provider. Validate structured output locally against the active rubric and observation IDs. The model cannot write state, override a deterministic test result or execute tools through a pasted answer.

## 2. A versioned rubric for each card

Each criterion has a stable ID, one skill, a required flag and observable success conditions. The following excerpt defines two independently assessed parts of Self-Attention.

```yaml
card_id: attention.self
rubric_revision: 1
rubric:
  - id: scaling
    skill_id: attention.scaling
    required: true
    criteria:
      - Explain how dot-product variance grows with head dimension under independent, zero-mean, unit-variance components.
      - Relate scaling to softmax saturation.
  - id: mask
    skill_id: tensor.mask_broadcast
    required: true
    criteria:
      - Align a key padding mask with the key axis across all heads and queries.
```

Store `criterion_id`, `skill_id`, `verdict`, `evidence_ids`, `assistance_used`, `confidence` and a short rationale. Link the assessment to the session, rubric revision, evaluator type, model and prompt version where applicable. Confidence expresses uncertainty and does not determine a grade.

| Checklist Diff | Rule |
| :--- | :--- |
| `pass` | Evidence supports all conditions for that criterion. Show any aid used separately. |
| `partial` | An actual answer supports some conditions and leaves gaps. Identify the missing part. |
| `fail` | A response contradicts the criterion, a relevant test fails or the learner explicitly cannot answer. |
| `unassessed` | No valid opportunity or evidence. Skipped probes and infrastructure failures do not count as misses. |

If a required criterion remains unassessed, show incomplete coverage. Reject a claimed verdict with missing, unrelated or out-of-session evidence and fall back to manual review. Present interview feedback on correctness, independence, reasoning and expression separately from an optional recall suggestion. Never convert a checklist label directly into an FSRS rating.

## 3. From observations to verified gaps

1. Keep lookups, runs and hints as observations. Deduplicate by event ID and count at most one finding per skill per attempt in the Weakness Profile. Repeated lookups alone never activate a weakness.
2. A supported shortfall proposes a focused exercise. Confirm a gap through independent failure on a targeted check or explicit user confirmation. A later independent success marks improvement. Verify resolution on a different variant. Users can inspect evidence, dismiss findings and correct labels. Preserve correction provenance and rebuild the affected profile without silently regrading past reviews.
3. Measure transfer using the first later eligible variant per confirmed gap. Require a different task variant, no hints, lookups, autocomplete or prior solution exposure for that variant, and a valid assessment. Report passes divided by assessed checks, plus checked gaps divided by all confirmed gaps in the cohort. Show counts and mark an empty denominator as insufficient data.

## 4. Calibration and cost

Maintain human-labeled examples covering correct, partial, incorrect, untested, assisted and contradictory responses. Before changing models, prompts or rubrics, replay the same fixtures and compare criterion agreement, false failures, unsupported claims and invalid outputs. Review changed decisions manually. Block rollout on fabricated evidence, missed unassessed cases in the regression set or overridden test results.

Curating examples and separating evaluation costs time and model calls. A small seed set makes this tractable. For a passing implementation with a skipped scaling probe, the implementation must retain AC and the explanation must remain unassessed.
