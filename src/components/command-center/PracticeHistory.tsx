"use client";

import Link from "next/link";
import {
  cardTypeRoute,
  formatShortDate,
  formatStageLabel,
  type CommandCenterData,
} from "@/components/lib/ui-types";
import { formatSkillLabel } from "@/components/coding/evidence-labels";
import { useLocale } from "@/components/lib/i18n";
import { WeaknessStatusBadge } from "@/components/ui/Badges";

export function PracticeHistory({ data }: { data: CommandCenterData | null }) {
  const { locale, t } = useLocale();
  return (
    <aside className="space-y-6">
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-fg-primary">
            {t("cc.weaknessGaps")}
          </h2>
          <Link
            href="/history"
            className="text-xs text-accent-hover hover:underline"
          >
            {t("cc.manage")}
          </Link>
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface divide-y divide-border-subtle">
          {!data || data.weaknesses.length === 0 ? (
            <div className="p-4 text-xs text-fg-muted leading-relaxed">
              {t("cc.noWeaknessGaps")}
            </div>
          ) : (
            data.weaknesses.slice(0, 5).map((w) => (
              <div key={w.id} className="p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-medium text-fg-primary">
                    {w.title}
                  </span>
                  <WeaknessStatusBadge status={w.status} />
                </div>
                <div className="text-[10px] text-fg-muted">
                  {formatSkillLabel(w.skillId)} ·{" "}
                  {locale === "zh"
                    ? `${w.distinctAttemptCount} 次练习`
                    : `${w.distinctAttemptCount} attempts`}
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
            href="/history"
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
                href={cardTypeRoute(card?.type ?? "ai_coding", session.id)}
                className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-hover/40 transition-colors"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-fg-primary">
                    {card?.title ?? session.cardId}
                  </div>
                  <div className="font-mono text-[10px] text-fg-muted">
                    {formatStageLabel(session.stage)} · {session.mode}
                    {session.userFinalRating
                      ? ` · ${session.userFinalRating.toUpperCase()}`
                      : ""}
                  </div>
                </div>
                <span className="font-mono text-[10px] text-fg-muted shrink-0">
                  {formatShortDate(session.updatedAt)}
                </span>
              </Link>
            ))
          )}
        </div>
      </section>
    </aside>
  );
}
