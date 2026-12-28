"use client";

import Link from "next/link";
import {
  cardTypeRoute,
  formatShortDate,
  formatStageLabel,
  type CommandCenterData,
} from "@/components/lib/ui-types";
import { WeaknessStatusBadge } from "@/components/ui/Badges";

export function PracticeHistory({ data }: { data: CommandCenterData | null }) {
  return (
    <aside className="space-y-6">
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-fg-primary">
            Weakness Gaps
          </h2>
          <Link
            href="/history"
            className="text-xs text-accent-hover hover:underline"
          >
            Manage
          </Link>
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface divide-y divide-border-subtle">
          {!data || data.weaknesses.length === 0 ? (
            <div className="p-4 text-xs text-fg-muted">
              No confirmed or proposed weakness gaps yet. Repeated syntax
              lookups alone never activate a gap.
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
                <div className="font-mono text-[10px] text-fg-muted">
                  {w.skillId} · {w.distinctAttemptCount} attempts
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-fg-primary">
            Recent History
          </h2>
          <Link
            href="/history"
            className="text-xs text-accent-hover hover:underline"
          >
            View all
          </Link>
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface divide-y divide-border-subtle">
          {!data || data.recentSessions.length === 0 ? (
            <div className="p-4 text-xs text-fg-muted">
              No sessions recorded yet.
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
