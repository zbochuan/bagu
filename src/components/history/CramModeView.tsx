"use client";
// @see doc/subsystems/web-arenas.md

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Pin,
  Search,
  Zap,
} from "lucide-react";
import { formatCramMarkdown, type CramSheetData } from "@/core/cram";
import { useLocale } from "@/components/lib/i18n";
import { CramSearch } from "./CramSearch";
import { libraryCardRoute } from "@/components/lib/ui-types";
import { AssessmentVerdictBadge, CardTypeBadge } from "@/components/ui/Badges";
import { DeleteTakeawayButton } from "@/components/ui/DeleteTakeawayButton";

const sectionKeys = ["takeaways", "weakCriteria", "hardCards", "syntaxLookups"] as const;
type SectionKey = typeof sectionKeys[number];

export interface CramModeViewProps {
  cram: CramSheetData;
  onDeleteTakeaway: (id: string) => Promise<void>;
}

export function CramModeView({ cram, onDeleteTakeaway }: CramModeViewProps) {
  const zh = useLocale().locale === "zh";
  const [query, setQuery] = useState("");
  const [recallHidden, setRecallHidden] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(() => new Set());
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>({
    takeaways: true,
    weakCriteria: true,
    hardCards: true,
    syntaxLookups: true,
  });

  const normalizedQuery = query.trim().toLowerCase();

  const filtered = useMemo<CramSheetData>(() => {
    if (!normalizedQuery) return cram;
    const match = (...parts: Array<string | null | undefined>) =>
      parts.some((p) => (p ?? "").toLowerCase().includes(normalizedQuery));
    return {
      generatedAt: cram.generatedAt,
      takeaways: cram.takeaways.filter((t) =>
        match(t.cardTitle, t.cardId, t.skillId, t.note),
      ),
      weakCriteria: cram.weakCriteria.filter((c) =>
        match(c.cardTitle, c.criterionTitle, c.criterionId, c.skillId, c.latestRationale),
      ),
      hardCards: cram.hardCards.filter((h) =>
        match(h.cardTitle, h.cardId, ...h.skillIds, ...h.takeaways.map((t) => t.note)),
      ),
      syntaxLookups: cram.syntaxLookups.filter((s) =>
        match(s.label, s.cheatsheetId, ...s.cardTitles),
      ),
    };
  }, [cram, normalizedQuery]);

  const handleExportMarkdown = useCallback(() => {
    const md = formatCramMarkdown(filtered);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `bagu-cram-sheet-${filtered.generatedAt.slice(0, 10)}.md`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }, [filtered]);

  const totalItems = sectionKeys.reduce((sum, key) => sum + filtered[key].length, 0);
  const filtering = !!normalizedQuery && sectionKeys.some(key => cram[key].length > 0);
  const visibleSections = useMemo(
    () => sectionKeys.filter(key => !filtering || filtered[key].length > 0),
    [filtered, filtering],
  );
  const allOpen = visibleSections.every(key => openSections[key]);
  const setAllSections = useCallback((open: boolean) => {
    if (!visibleSections.length) return;
    setOpenSections(prev => {
      const next = { ...prev };
      for (const key of visibleSections) next[key] = open;
      return next;
    });
  }, [visibleSections]);

  const sectionProps = (key: SectionKey) => ({
    visible: visibleSections.includes(key),
    count: filtered[key].length,
    open: openSections[key],
    onToggle: () => setOpenSections(prev => ({ ...prev, [key]: !prev[key] })),
  });

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        !target ||
        e.repeat ||
        document.querySelector("dialog[open]") ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
        target.isContentEditable ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey
      ) {
        return;
      }
      if (e.key === "e" || e.key === "c") {
        e.preventDefault();
        setAllSections(e.key === "e");
      } else if (e.key === "h") {
        e.preventDefault();
        setRecallHidden((prev) => !prev);
        setRevealedIds(new Set());
      } else if (e.key === "m") {
        e.preventDefault();
        handleExportMarkdown();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleExportMarkdown, setAllSections]);

  const isMasked = (id: string) => recallHidden && !revealedIds.has(id);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteTakeaway(id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/30 bg-accent/5 p-3.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
          <CramSearch query={query} onChange={setQuery} />
          <span className="font-mono text-xs text-fg-muted">
            {zh ? `${totalItems} 项` : `${totalItems} sprint item${totalItems === 1 ? "" : "s"}`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setRecallHidden((prev) => !prev);
              setRevealedIds(new Set());
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-border-strong bg-elevated px-2.5 py-1.5 text-xs text-fg-primary hover:bg-hover"
            title="Toggle active recall masking (shortcut: h)"
          >
            {recallHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            {recallHidden ? "Reveal All" : "Quick-Flip"}
          </button>
          <button
            type="button"
            disabled={!visibleSections.length}
            onClick={() => setAllSections(!allOpen)}
            className="inline-flex items-center gap-1 rounded-md border border-border-strong bg-elevated px-2.5 py-1.5 text-xs text-fg-secondary hover:text-fg-primary disabled:opacity-50"
            title="Collapse or expand all sections (shortcuts: c / e)"
          >
            {allOpen ? "Collapse All" : "Expand All"}
          </button>
          <button
            type="button"
            onClick={handleExportMarkdown}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-white hover:bg-accent-bg-hover"
            title="Export portable Markdown study sheet (shortcut: m)"
          >
            <Download className="h-3.5 w-3.5" />
            Export Markdown
          </button>
        </div>
      </div>

      <p className="font-mono text-xs text-fg-muted">
        Shortcuts: <span className="kbd">e</span> expand · <span className="kbd">c</span> collapse ·{" "}
        <span className="kbd">h</span> quick-flip recall · <span className="kbd">m</span> export Markdown
      </p>

      {!visibleSections.length && (
        <div role="status" className="flex flex-col items-center gap-3 py-16 text-sm text-fg-secondary">
          <Search aria-hidden="true" size={28} className="text-fg-muted" />
          {zh ? "没有匹配结果" : "No matches"}
        </div>
      )}

      {/* 1. Personal Takeaways */}
      <Section
        title="Personal Takeaways"
        icon={<Pin className="h-3.5 w-3.5 text-accent-cyan" />}
        {...sectionProps("takeaways")}
      >
        {filtered.takeaways.length === 0 ? (
          <EmptyRow text="No personal takeaways saved yet. Add one-line pitfall notes inside any Debrief panel." />
        ) : (
          <ul className="divide-y divide-border-subtle">
            {filtered.takeaways.map((t, index) => {
              const masked = isMasked(`note:${t.id}`);
              return (
                <li
                  key={t.id}
                  className="flex items-start justify-between gap-3 px-4 py-3 text-xs"
                >
                  <div className="min-w-0 space-y-1 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTypeBadge type={t.cardType} />
                      <Link
                        href={libraryCardRoute(t)}
                        className="font-semibold text-fg-primary hover:text-accent-hover"
                      >
                        {t.cardTitle}
                      </Link>
                      {t.skillId ? (
                        <span className="font-mono text-xs text-accent-cyan">
                          {t.skillId}
                        </span>
                      ) : null}
                    </div>
                    {masked ? (
                      <button
                        type="button"
                        onClick={() => toggleReveal(`note:${t.id}`)}
                        className="rounded border border-dashed border-border-strong bg-canvas px-2.5 py-1 text-xs text-fg-muted hover:text-fg-primary"
                      >
                        Click to reveal pitfall note
                      </button>
                    ) : (
                      <p className="text-fg-secondary leading-relaxed">{t.note}</p>
                    )}
                  </div>
                  <DeleteTakeawayButton
                    id={t.id}
                    preview={masked ? { cardTitle: t.cardTitle, position: index + 1 } : { note: t.note }}
                    deletingId={deletingId}
                    onDelete={handleDelete}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      {/* 2. Weak Criteria */}
      <Section
        title="Weak Criteria (Partial / Fail)"
        icon={<Zap className="h-3.5 w-3.5 text-warn" />}
        {...sectionProps("weakCriteria")}
      >
        {filtered.weakCriteria.length === 0 ? (
          <EmptyRow text="No partial or failed criteria recorded yet." />
        ) : (
          <ul className="divide-y divide-border-subtle">
            {filtered.weakCriteria.map((c) => {
              const masked = isMasked(`crit:${c.key}`);
              return (
                <li key={c.key} className="px-4 py-3 space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTypeBadge type={c.cardType} />
                      <span className="font-semibold text-fg-primary">{c.criterionTitle}</span>
                      <span className="text-fg-muted">· {c.cardTitle}</span>
                      <span className="font-mono text-xs text-accent-cyan">
                        {c.skillId}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <AssessmentVerdictBadge verdict={c.latestVerdict} />
                      {c.evidenceInvalidated || c.invalidatedCount > 0 ? (
                        <span
                          className="rounded border border-warn/35 bg-warn/10 px-1.5 py-0.5 font-mono text-xs text-warn"
                          title="Raw evidence was deleted for one or more attempts"
                        >
                          UNVERIFIABLE
                        </span>
                      ) : null}
                      <span className="font-mono text-xs text-fg-muted">
                        {[
                          c.failCount > 0 ? `${c.failCount}F` : null,
                          c.partialCount > 0 ? `${c.partialCount}P` : null,
                          c.invalidatedCount > 0 ? `${c.invalidatedCount}U` : null,
                        ]
                          .filter(Boolean)
                          .join(" / ")}
                      </span>
                    </div>
                  </div>
                  {masked ? (
                    <button
                      type="button"
                      onClick={() => toggleReveal(`crit:${c.key}`)}
                      className="rounded border border-dashed border-border-strong bg-canvas px-2.5 py-1 text-xs text-fg-muted hover:text-fg-primary"
                    >
                      Click to reveal rationale &amp; pitfall notes
                    </button>
                  ) : (
                    <>
                      {c.latestRationale ? (
                        <p className="text-fg-secondary leading-relaxed">{c.latestRationale}</p>
                      ) : null}
                      {c.takeaways.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {c.takeaways.map((t) => (
                            <span
                              key={t.id}
                              className="inline-flex items-center gap-1 rounded border border-accent/30 bg-accent/10 px-2 py-0.5 text-xs text-accent-hover"
                            >
                              <Pin className="h-2.5 w-2.5" />
                              {t.note}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      {/* 3. Hard / Again Cards */}
      <Section
        title="Cards Rated Again / Hard"
        icon={<Zap className="h-3.5 w-3.5 text-fail" />}
        {...sectionProps("hardCards")}
      >
        {filtered.hardCards.length === 0 ? (
          <EmptyRow text="No cards have been rated Again or Hard yet." />
        ) : (
          <ul className="divide-y divide-border-subtle">
            {filtered.hardCards.map((h) => (
              <li
                key={h.cardId}
                className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-xs"
              >
                <div className="min-w-0 space-y-1 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTypeBadge type={h.cardType} />
                    <Link
                      href={libraryCardRoute(h)}
                      className="font-semibold text-fg-primary hover:text-accent-hover"
                    >
                      {h.cardTitle}
                    </Link>
                    {h.skillIds.map((sid) => (
                      <span key={sid} className="font-mono text-xs text-accent-cyan">
                        {sid}
                      </span>
                    ))}
                  </div>
                  {h.takeaways.length > 0 && !isMasked(`hard:${h.cardId}`) ? (
                    <div className="text-xs text-fg-secondary">
                      {h.takeaways.map((t) => (
                        <p key={t.id}>• {t.note}</p>
                      ))}
                    </div>
                  ) : null}
                  {h.takeaways.length > 0 && isMasked(`hard:${h.cardId}`) ? (
                    <button
                      type="button"
                      onClick={() => toggleReveal(`hard:${h.cardId}`)}
                      className="rounded border border-dashed border-border-strong bg-canvas px-2 py-0.5 text-xs text-fg-muted hover:text-fg-primary"
                    >
                      Reveal {h.takeaways.length} note{h.takeaways.length === 1 ? "" : "s"}
                    </button>
                  ) : null}
                </div>
                <div className="flex items-center gap-1.5 shrink-0 font-mono text-xs">
                  {h.againCount > 0 ? (
                    <span className="rounded border border-fail/35 bg-fail/10 px-2 py-0.5 text-fail">
                      Again ×{h.againCount}
                    </span>
                  ) : null}
                  {h.hardCount > 0 ? (
                    <span className="rounded border border-warn/35 bg-warn/10 px-2 py-0.5 text-warn">
                      Hard ×{h.hardCount}
                    </span>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {/* 4. Frequent Syntax Lookups */}
      <Section
        title="Frequently Looked-Up Syntax"
        icon={<Search className="h-3.5 w-3.5 text-accent-hover" />}
        {...sectionProps("syntaxLookups")}
      >
        {filtered.syntaxLookups.length === 0 ? (
          <EmptyRow text="No syntax cheatsheet lookups recorded yet." />
        ) : (
          <ul className="divide-y divide-border-subtle">
            {filtered.syntaxLookups.map((s) => (
              <li
                key={s.key}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-medium text-fg-primary">{s.label}</div>
                  <div className="text-xs text-fg-muted">
                    {s.cardTitles.join(", ")}
                  </div>
                </div>
                <span className="rounded border border-accent/35 bg-accent/10 px-2 py-0.5 font-mono text-xs text-accent-hover shrink-0">
                  {s.count}× lookup{s.count === 1 ? "" : "s"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

function Section({
  title,
  icon,
  count,
  visible,
  open,
  onToggle,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  count: number;
  visible: boolean;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  if (!visible) return null;
  return (
    <section className="rounded-xl border border-border-subtle bg-surface overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-2 bg-elevated/40 px-4 py-2.5 text-left hover:bg-hover/60 transition-colors"
      >
        <span className="flex items-center gap-2 text-sm font-semibold text-fg-primary">
          {open ? (
            <ChevronDown className="h-4 w-4 text-fg-muted" />
          ) : (
            <ChevronRight className="h-4 w-4 text-fg-muted" />
          )}
          {icon}
          {title}
        </span>
        <span className="rounded-full border border-border-subtle bg-canvas px-2 py-0.5 font-mono text-xs text-fg-muted">
          {count}
        </span>
      </button>
      {open ? <div className="border-t border-border-subtle">{children}</div> : null}
    </section>
  );
}

function EmptyRow({ text }: { text: string }) {
  return <div className="px-4 py-5 text-center text-xs text-fg-muted">{text}</div>;
}
