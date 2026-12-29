// @see doc/subsystems/web-arenas.md

export type BaguComposerMode = "freeform" | "schema";

export type BulletSchemaSlotKey = "conclusion" | "mechanism" | "tradeoffs";

export interface BulletSchemaSlots {
  conclusion: string;
  mechanism: string;
  tradeoffs: string;
}

export interface BulletSchemaSlotDef {
  key: BulletSchemaSlotKey;
  badge: string;
  label: string;
  zhLabel: string;
  placeholder: string;
  heading: string;
}

export const BULLET_SCHEMA_SLOTS: readonly BulletSchemaSlotDef[] = [
  {
    key: "conclusion",
    badge: "①",
    label: "One-sentence Conclusion",
    zhLabel: "一句话定性结论",
    placeholder: "Direct takeaway: what is it and what bottleneck does it solve?",
    heading: "① One-sentence Conclusion",
  },
  {
    key: "mechanism",
    badge: "②",
    label: "Core Mechanism & Formula",
    zhLabel: "核心机制与量化公式",
    placeholder: "Key steps, complexity/memory formula, or invariants (keywords & math welcome).",
    heading: "② Core Mechanism & Formula",
  },
  {
    key: "tradeoffs",
    badge: "③",
    label: "Boundaries & Engineering Trade-offs",
    zhLabel: "适用边界与工程 Trade-off",
    placeholder: "Failure modes, assumptions, hardware limits, or alternatives.",
    heading: "③ Boundaries & Engineering Trade-offs",
  },
] as const;

export const EMPTY_BULLET_SCHEMA: BulletSchemaSlots = {
  conclusion: "",
  mechanism: "",
  tradeoffs: "",
};

/**
 * Serializes the 3 Bullet Schema outline slots into clean Markdown sent
 * through the existing session answer submission flow.
 */
export function serializeBulletSchema(slots: BulletSchemaSlots): string {
  const sections: string[] = [];
  for (const def of BULLET_SCHEMA_SLOTS) {
    const value = slots[def.key].trim();
    if (!value) continue;
    sections.push(`**${def.heading}**\n${value}`);
  }
  return sections.join("\n\n");
}

const SLOT_HEADING_PATTERN = /^\*\*(①\s*One-sentence Conclusion|②\s*Core Mechanism & Formula|③\s*Boundaries & Engineering Trade-offs)\*\*\s*$/;

/**
 * Parses a previously serialized Bullet Schema Markdown draft back into its
 * 3 structured slots. Returns null for ordinary freeform text or when
 * non-empty text appears before the first schema heading so callers never
 * silently drop preamble during conversion.
 */
export function parseBulletSchema(markdown: string): BulletSchemaSlots | null {
  const normalized = markdown.replace(/\r\n/g, "\n").trim();
  if (!normalized) return null;

  const lines = normalized.split("\n");
  const buckets: Partial<Record<BulletSchemaSlotKey, string[]>> = {};
  let activeKey: BulletSchemaSlotKey | null = null;
  let matchedHeading = false;
  let hasPreamble = false;

  for (const line of lines) {
    const match = SLOT_HEADING_PATTERN.exec(line.trim());
    if (match?.[1]) {
      matchedHeading = true;
      const def = BULLET_SCHEMA_SLOTS.find((s) => s.heading === match[1]);
      activeKey = def ? def.key : null;
      if (activeKey && !buckets[activeKey]) buckets[activeKey] = [];
      continue;
    }
    if (activeKey) {
      buckets[activeKey]!.push(line);
    } else if (line.trim().length > 0) {
      hasPreamble = true;
    }
  }

  if (!matchedHeading || hasPreamble) return null;

  return {
    conclusion: (buckets.conclusion ?? []).join("\n").trim(),
    mechanism: (buckets.mechanism ?? []).join("\n").trim(),
    tradeoffs: (buckets.tradeoffs ?? []).join("\n").trim(),
  };
}

/**
 * Converts arbitrary freeform text into Bullet Schema slots without losing
 * text prepended before the first schema heading (places preamble in ①).
 */
export function convertFreeformToBulletSchema(markdown: string): BulletSchemaSlots {
  const exact = parseBulletSchema(markdown);
  if (exact) return exact;

  const normalized = markdown.replace(/\r\n/g, "\n").trim();
  if (!normalized) return EMPTY_BULLET_SCHEMA;

  const lines = normalized.split("\n");
  const preamble: string[] = [];
  const buckets: Partial<Record<BulletSchemaSlotKey, string[]>> = {};
  let activeKey: BulletSchemaSlotKey | null = null;
  let matchedHeading = false;

  for (const line of lines) {
    const match = SLOT_HEADING_PATTERN.exec(line.trim());
    if (match?.[1]) {
      matchedHeading = true;
      const def = BULLET_SCHEMA_SLOTS.find((s) => s.heading === match[1]);
      activeKey = def ? def.key : null;
      if (activeKey && !buckets[activeKey]) buckets[activeKey] = [];
      continue;
    }
    if (activeKey) {
      buckets[activeKey]!.push(line);
    } else {
      preamble.push(line);
    }
  }

  if (!matchedHeading) {
    return { ...EMPTY_BULLET_SCHEMA, conclusion: normalized };
  }

  const conclusionParts = [
    preamble.join("\n").trim(),
    (buckets.conclusion ?? []).join("\n").trim(),
  ].filter(Boolean);

  return {
    conclusion: conclusionParts.join("\n\n"),
    mechanism: (buckets.mechanism ?? []).join("\n").trim(),
    tradeoffs: (buckets.tradeoffs ?? []).join("\n").trim(),
  };
}

/**
 * Computes the per-turn pacing key for the 90s Golden Window timer.
 * Excludes examiner hint messages (`hintTier != null`) so requesting a hint
 * never resets the active turn's timer.
 */
export function resolveBaguTurnKey(
  sessionId: string,
  messages: ReadonlyArray<{ id: string; role: string; hintTier: string | null }>,
): string {
  const userTurnCount = messages.filter((m) => m.role === "user").length;
  const lastPromptMsgId =
    [...messages]
      .reverse()
      .find((m) => m.role === "examiner" && m.hintTier === null)?.id ?? "init";
  return `${sessionId}:${userTurnCount}:${lastPromptMsgId}`;
}

export function countFilledSchemaSlots(slots: BulletSchemaSlots): number {
  return BULLET_SCHEMA_SLOTS.filter((s) => slots[s.key].trim().length > 0).length;
}

export const GOLDEN_WINDOW_SECONDS = 90;

export type TurnPacingPhase = "golden" | "wrap_up" | "overtime";

export interface TurnPacingState {
  elapsedSeconds: number;
  budgetSeconds: number;
  remainingSeconds: number;
  overtimeSeconds: number;
  progressPct: number;
  phase: TurnPacingPhase;
  statusLabel: string;
  countdownText: string;
  countUpText: string;
}

export function formatPacingClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

/**
 * Computes per-turn pacing state for the 90-second golden answering window.
 */
export function computeTurnPacing(
  turnElapsedSeconds: number,
  budgetSeconds: number = GOLDEN_WINDOW_SECONDS,
): TurnPacingState {
  const elapsed = Math.max(0, Math.floor(turnElapsedSeconds));
  const budget = Math.max(1, Math.floor(budgetSeconds));
  const remaining = Math.max(0, budget - elapsed);
  const overtime = Math.max(0, elapsed - budget);
  const progressPct = Math.min(100, Math.round((elapsed / budget) * 100));

  let phase: TurnPacingPhase;
  let statusLabel: string;
  if (overtime > 0) {
    phase = "overtime";
    statusLabel = "Over 90s — tighten!";
  } else if (remaining <= Math.min(30, Math.floor(budget / 3))) {
    phase = "wrap_up";
    statusLabel = "Wrap up";
  } else {
    phase = "golden";
    statusLabel = "Golden Window";
  }

  const countdownText =
    overtime > 0 ? `+${formatPacingClock(overtime)}` : formatPacingClock(remaining);
  const countUpText = `${formatPacingClock(elapsed)} / ${formatPacingClock(budget)}`;

  return {
    elapsedSeconds: elapsed,
    budgetSeconds: budget,
    remainingSeconds: remaining,
    overtimeSeconds: overtime,
    progressPct,
    phase,
    statusLabel,
    countdownText,
    countUpText,
  };
}
