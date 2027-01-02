"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { SessionRecord } from "@/core/contracts";
import { apiPost } from "@/components/lib/api-client";
import { readActivePlanState } from "@/components/lib/daily-plan-queue";
import { useLocale } from "@/components/lib/i18n";
import { rememberOrigin, STUDY_ACTIVITY_ORIGIN, useOrigin } from "@/components/lib/practice-origin";
import { cardTypeRoute } from "@/components/lib/ui-types";
import { useLaunchScope } from "@/components/lib/useLaunchScope";

export function CourseContinuation({ session }: { session: SessionRecord }) {
  const { source } = useOrigin(session.id);
  const zh = useLocale().locale === "zh";
  const router = useRouter();
  const beginLaunch = useLaunchScope(session.id);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lesson = session.cardId === "pycourse.04_dicts_lookup";
  const independent = session.cardId === "algo.two_sum" && session.mode === "practice";
  if (!lesson && !independent) return null;
  if (source === STUDY_ACTIVITY_ORIGIN) {
    // CompletionCard may already have consumed this step, or be about to do so.
    const plan = readActivePlanState();
    if (plan?.lastConsumedSessionId === session.id && plan.steps.length) return null;
    if (plan?.activeSessionId === session.id && plan.steps.length > 1) return null;
  } else if (!source.startsWith("/library")) return null;

  async function continuePractice() {
    if (starting) return;
    const isCurrent = beginLaunch();
    setStarting(true);
    setError(null);
    try {
      const next = await apiPost<{ session: { id: string } }>("/api/sessions", {
        cardId: lesson ? "algo.two_sum" : "drill.python_count_pairs",
        mode: "practice",
        assistLevel: session.assistLevel === "L3" ? "L3" : "L2",
        strictness: session.strictness,
        reuseDraft: "independent",
        excludedDraftId: readActivePlanState()?.activeSessionId || undefined,
      });
      if (!isCurrent()) return;
      rememberOrigin(next.session.id, source);
      router.push(cardTypeRoute(lesson ? "leetcode" : "syntax_drill", next.session.id));
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : zh ? "无法打开下一题" : "Could not open the next exercise");
      setStarting(false);
    }
  }

  return (
    <div className="border-b border-border-subtle px-3 py-2 text-xs">
      <button
        type="button"
        className="text-left font-medium text-accent-cyan hover:underline disabled:opacity-60"
        onClick={continuePractice}
        disabled={starting}
      >
        {lesson
          ? zh ? "独立练习 · 两数之和（12 分钟）" : "Try Two Sum independently · 12 min"
          : zh ? "换题练习 · 统计配对数（3 分钟）" : "Try a variation · Count pairs · 3 min"}
        {" →"}
      </button>
      {error && <p role="alert" className="mt-1 text-fail">{error}</p>}
    </div>
  );
}
