"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Target } from "lucide-react";
import {
  cardTypeRoute,
  formatShortDate,
  formatStageLabel,
  type CommandCenterData,
} from "@/components/lib/ui-types";
import { formatSkillLabel } from "@/components/coding/evidence-labels";
import { useLocale } from "@/components/lib/i18n";
import { launchTargetedWeaknessCheck } from "@/components/lib/weakness-actions";
import { rememberOrigin, STUDY_ACTIVITY_ORIGIN } from "@/components/lib/practice-origin";
import { useLaunchScope } from "@/components/lib/useLaunchScope";
import { isActiveWeaknessStatus } from "@/components/lib/weakness-helpers";
import { WeaknessStatusBadge } from "@/components/ui/Badges";

export function PracticeHistory({ data }: { data: CommandCenterData | null }) {
  const { locale, t } = useLocale();
  const router = useRouter();
  const beginLaunch = useLaunchScope();
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [launchError, setLaunchError] = useState<string | null>(null);

  const handleTargetedCheck = async (weaknessId: string) => {
    const isCurrent = beginLaunch();
    setLaunchingId(weaknessId);
    setLaunchError(null);
    try {
      const route = await launchTargetedWeaknessCheck(weaknessId, "/", isCurrent);
      if (isCurrent()) router.push(route);
    } catch (err) {
      if (!isCurrent()) return;
      setLaunchError(
        err instanceof Error ? err.message : "Failed to launch targeted check",
      );
      setLaunchingId(null);
    }
  };
  return (
    <aside className="space-y-6">
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-fg-primary">
            {t("cc.weaknessGaps")}
          </h2>
          <Link
            href="/review#weaknesses"
            className="text-xs text-accent-hover hover:underline"
          >
            {t("cc.manage")}
          </Link>
        </div>
        {launchError ? (
          <div className="rounded-lg border border-fail/35 bg-fail/10 px-3 py-1.5 text-xs text-fail">
            {launchError}
          </div>
        ) : null}
        <div className="rounded-xl border border-border-subtle bg-surface divide-y divide-border-subtle">
          {!data || data.weaknesses.length === 0 ? (
            <div className="p-4 text-xs text-fg-muted leading-relaxed">
              {t("cc.noWeaknessGaps")}
            </div>
          ) : (
            data.weaknesses.slice(0, 5).map((w) => (
              <div key={w.id} className="p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-medium text-fg-primary">
                    {w.title}
                  </span>
                  <WeaknessStatusBadge status={w.status} />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs text-fg-muted truncate">
                    {formatSkillLabel(w.skillId)} ·{" "}
                    {locale === "zh"
                      ? `${w.distinctAttemptCount} 次练习`
                      : `${w.distinctAttemptCount} attempts`}
                    {w.proposedReviewItemId ? (locale === "zh" ? " · 已入队" : " · queued") : ""}
                  </div>
                  {isActiveWeaknessStatus(w.status) ? (
                    <button
                      type="button"
                      disabled={launchingId !== null}
                      onClick={() => void handleTargetedCheck(w.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-accent/40 bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent-hover hover:bg-accent/25 disabled:opacity-50 transition-colors"
                    >
                      {launchingId === w.id ? (
                        <Loader2 className="h-2.5 w-2.5 animate-spin" />
                      ) : (
                        <Target className="h-2.5 w-2.5" />
                      )}
                      {w.status === "proposed"
                        ? locale === "zh" ? "确认并练习" : "Confirm & practice"
                        : locale === "zh" ? "练习薄弱点" : "Practice weak point"}
                    </button>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-fg-primary">
            {t("cc.recentHistory")}
          </h2>
          <Link
            href="/review#sessions"
            className="text-xs text-accent-hover hover:underline"
          >
            {t("cc.viewAll")}
          </Link>
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface divide-y divide-border-subtle">
          {!data || data.recentSessions.length === 0 ? (
            <div className="p-4 text-xs text-fg-muted">
              {t("cc.noSessions")}
            </div>
          ) : (
            data.recentSessions.slice(0, 6).map(({ session, card }) => (
              <Link
                key={session.id}
                onClick={() => rememberOrigin(session.id, session.stage === "COMPLETED" ? STUDY_ACTIVITY_ORIGIN : "/")}
                href={cardTypeRoute(card?.type ?? "ai_coding", session.id)}
                className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-hover/40 transition-colors"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-fg-primary">
                    {card?.title ?? session.cardId}
                  </div>
                  <div className="font-mono text-xs text-fg-muted">
                    {formatStageLabel(session.stage)} · {session.mode}
                    {session.userFinalRating
                      ? ` · ${session.userFinalRating.toUpperCase()}`
                      : ""}
                  </div>
                </div>
                <span className="font-mono text-xs text-fg-muted shrink-0">
                  {formatShortDate(session.updatedAt, locale)}
                </span>
              </Link>
            ))
          )}
        </div>
      </section>
    </aside>
  );
}
