"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, RefreshCw } from "lucide-react";
import type {
  AppSettingsRecord,
  AssistLevel,
  CardRecord,
  CardType,
  SessionMode,
  Strictness,
} from "@/core/contracts";
import {
  buildTopicGroups,
  resolveCardTopicGroup,
  filterCards,
  type CardMasteryInfo,
  type TrackFilter,
} from "@/core/content/mastery";
import { apiGet, apiPost } from "@/components/lib/api-client";
import { useLaunchScope } from "@/components/lib/useLaunchScope";
import { hot100 } from "@/core/hot100";
import { cardTypeRoute, type ActiveDraftSummary } from "@/components/lib/ui-types";
import { AssistLevelMeta } from "@/components/ui/Badges";
import { ArenaCardItem } from "./ArenaCardItem";
import { CardFilters } from "./CardFilters";
import { QuickIntakeModal } from "./QuickIntakeModal";
import { resolveLaunchAssistLevel } from "./editor-preferences";
import { usePickerState } from "../library/usePickerState";
import { TopicRoadmap } from "./TopicRoadmap";

export interface ArenaCardPickerProps {
  tab?: string;
  targetCardId?: string;
  title: string;
  subtitle: string;
  cardTypes: CardType[];
  fixedDomain?: string;
  excludeDomains?: string[];
  defaultMode?: SessionMode;
  defaultAssistLevel?: AssistLevel;
  useSavedAssistDefault?: boolean;
  showAssistPicker?: boolean;
  showStrictnessPicker?: boolean;
  roadmapTitle?: string;
}

const DEFAULT_MASTERY: CardMasteryInfo = { status: "unpracticed", passed: false };

export function ArenaCardPicker({
  tab = "ai-coding",
  targetCardId,
  title,
  subtitle,
  cardTypes,
  fixedDomain,
  excludeDomains,
  defaultMode,
  defaultAssistLevel = "L2",
  useSavedAssistDefault = false,
  showAssistPicker = true,
  showStrictnessPicker = false,
  roadmapTitle,
}: ArenaCardPickerProps) {
  const router = useRouter();
  const beginLaunch = useLaunchScope();
  const [cards, setCards] = useState<CardRecord[]>([]);
  const [masteryByCardId, setMasteryByCardId] = useState<Record<string, CardMasteryInfo>>({});
  const [activeDrafts, setActiveDrafts] = useState<Record<string, ActiveDraftSummary>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const isMixedCoding = cardTypes.includes("leetcode") && cardTypes.includes("ai_coding");
  const isAiCodingOnly = cardTypes.length === 1 && cardTypes[0] === "ai_coding";
  const isLeetcodeOnly = cardTypes.length === 1 && cardTypes[0] === "leetcode";
  const isBagu = cardTypes.includes("bagu");
  const [track, setTrack] = useState<TrackFilter>(isMixedCoding ? "ai_coding" : "all");
  const [loadFailed, setLoadFailed] = useState(false);
  const { topicKey, domain, difficulty, mastery, cardTypeFilter, maxMinutes, search, closed, expanded, field, openSession, clearFilters } =
    usePickerState(tab, !loading && !loadFailed, targetCardId);
  const request=useRef<AbortController | null>(null);
  // Leave an unresolved mode out of the launch request so the server uses the saved preference.
  const [mode, setMode] = useState(defaultMode);
  const [strictness, setStrictness] = useState<Strictness>("standard");
  const [assistLevel, setAssistLevel] = useState<AssistLevel>(defaultAssistLevel);
  const [settingsLoaded, setSettingsLoaded] = useState(!useSavedAssistDefault);
  const userPickedAssistRef = useRef(false);
  useEffect(() => {
    if (defaultMode && !useSavedAssistDefault) return;
    let active = true;
    apiGet<AppSettingsRecord>("/api/settings")
      .then((settings) => {
        if (!active) return;
        setMode(current => current ?? settings.defaultMode);
        if (useSavedAssistDefault && !userPickedAssistRef.current) setAssistLevel(settings.defaultAssistLevel);
        setSettingsLoaded(true);
      })
      .catch(() => { /* Leave unresolved preferences to the session API. */ });
    return () => { active = false; };
  }, [defaultMode, useSavedAssistDefault]);

  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [discardingId, setDiscardingId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [intakeOpen, setIntakeOpen] = useState(false);

  const loadCards = useCallback(async () => {
    request.current?.abort();
    const controller=new AbortController();
    request.current=controller;
    setLoadFailed(false);
    setLoading(true);
    setError(null);
    try {
      const results = await Promise.all(
        cardTypes.map((type) =>
          apiGet<{
            cards: CardRecord[];
            passedIds: string[];
            masteryByCardId?: Record<string, CardMasteryInfo>;
            activeDraftsByCardId?: Record<string, ActiveDraftSummary>;
          }>(`/api/cards?type=${encodeURIComponent(type)}`, controller.signal),
        ),
      );
      if(controller.signal.aborted) return;
      const excludedSet = excludeDomains ? new Set(excludeDomains) : null;
      const mergedCards = results
        .flatMap((r) => r.cards)
        .filter((c) => (!fixedDomain || c.domain === fixedDomain) && (!excludedSet || !excludedSet.has(c.domain)));
      const mergedMastery: Record<string, CardMasteryInfo> = {};
      const mergedDrafts: Record<string, ActiveDraftSummary> = {};
      for (const res of results) {
        if (res.masteryByCardId) {
          Object.assign(mergedMastery, res.masteryByCardId);
        } else {
          for (const id of res.passedIds) {
            mergedMastery[id] = { status: "mastered", passed: true };
          }
        }
        if (res.activeDraftsByCardId) {
          Object.assign(mergedDrafts, res.activeDraftsByCardId);
        }
      }
      setMasteryByCardId(mergedMastery);
      setActiveDrafts(mergedDrafts);
      setCards(
        mergedCards.sort(
          (a, b) =>
            (hot100.get(a.id)?.order ?? -1) - (hot100.get(b.id)?.order ?? -1) ||
            a.title.localeCompare(b.title),
        ),
      );
    } catch (err) {
      if(controller.signal.aborted) return;
      setLoadFailed(true);
      setError(err instanceof Error ? err.message : "Failed to load cards");
    } finally {
      if(!controller.signal.aborted) setLoading(false);
    }
  }, [cardTypes, fixedDomain, excludeDomains]);

  useEffect(() => {
    void loadCards();
    return ()=>request.current?.abort();
  }, [loadCards]);

  const handleLaunch = async (card: CardRecord) => {
    if (launchingId || discardingId) return;
    const isCurrent = beginLaunch();
    setLaunchingId(card.id);
    setError(null);
    try {
      const launchAssistLevel = resolveLaunchAssistLevel({
        useSavedAssistDefault, settingsLoaded, userPickedAssist: userPickedAssistRef.current, selectedAssist: assistLevel,
      });
      const res = await apiPost<{ session: { id: string } }>("/api/sessions", {
        cardId: card.id, mode, strictness, ...(launchAssistLevel ? { assistLevel: launchAssistLevel } : {}),
      });
      if (!isCurrent()) return;
      openSession(res.session.id, card.id);
      router.push(cardTypeRoute(card.type, res.session.id));
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : "Failed to start session");
      setLaunchingId(null);
      window.scrollTo(0,0);
    }
  };

  const handleDiscardDraft = async (cardId: string, draft: ActiveDraftSummary) => {
    if (discardingId || launchingId) return;
    setDiscardingId(cardId);
    setError(null);
    try {
      await apiPost(`/api/sessions/${encodeURIComponent(draft.sessionId)}/discard`, {
        expectedVersion: draft.version,
      });
      await loadCards();
    } catch {
      setError("Draft could not be discarded. Reload to check the latest version before retrying.");
      window.scrollTo(0,0);
    } finally {
      setDiscardingId(null);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    setError(null);
    setSuccessNotice(null);
    try {
      await apiPost("/api/sync", {});
      await loadCards();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const trackScopedCards = useMemo(() => {
    if (!isMixedCoding || track === "all") return cards;
    if (track === "hot100") return cards.filter((c) => hot100.has(c.id));
    return cards.filter((c) => c.type === "ai_coding");
  }, [cards, isMixedCoding, track]);

  const topicGroups = useMemo(
    () => buildTopicGroups(trackScopedCards, masteryByCardId),
    [trackScopedCards, masteryByCardId],
  );

  const domains = useMemo(
    () => Array.from(new Set(trackScopedCards.map((c) => c.domain))).sort(),
    [trackScopedCards],
  );

  const filtered = useMemo(
    () => filterCards(cards, masteryByCardId, {
      track: isMixedCoding ? track : "all", topicKey, domain, difficulty, mastery, cardType: cardTypeFilter, maxMinutes, search,
    }),
    [cards, masteryByCardId, isMixedCoding, track, topicKey, domain, difficulty, mastery, cardTypeFilter, maxMinutes, search],
  );

  const hasActiveFilters = Boolean(
    topicKey || domain || difficulty || mastery || cardTypeFilter || maxMinutes || search.trim(),
  );
  const primaryDraftCardId = useMemo(() => {
    const withDrafts = filtered.filter((c) => activeDrafts[c.id]);
    if (withDrafts.length === 0) return null;
    withDrafts.sort((a, b) => activeDrafts[b.id]!.updatedAt.localeCompare(activeDrafts[a.id]!.updatedAt) || a.id.localeCompare(b.id));
    return withDrafts[0]!.id;
  }, [filtered, activeDrafts]);
  const hotCount = useMemo(() => cards.filter((c) => hot100.has(c.id)).length, [cards]);
  const aiCount = useMemo(() => cards.filter((c) => c.type === "ai_coding").length, [cards]);

  const switchTrack = (next: TrackFilter) => {
    setTrack(next);
    field("topicKey")("");
    field("domain")("");
    field("cardTypeFilter")("");
  };

  return (
    <div className="space-y-5">
      <div className="library-intro">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-fg-primary">{title}</h1>
          <p className="mt-1 text-sm text-fg-secondary">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-border-subtle bg-surface p-0.5">
            {(["practice", "learning"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => {
                  setMode(m);
                  if (tab === "python-course" && !userPickedAssistRef.current) {
                    setAssistLevel(m === "learning" ? "L1" : "L2");
                  }
                }}
                className={`rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                  mode === m ? "bg-elevated text-fg-primary" : "text-fg-muted hover:text-fg-primary"
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          {showAssistPicker ? (
            <div className="flex flex-col items-start gap-1">
              <div className="inline-flex rounded-md border border-border-subtle bg-surface p-0.5">
                {(["L1", "L2", "L3"] as const).map((lvl) => {
                  const meta = AssistLevelMeta(lvl);
                  return (
                    <button key={lvl} aria-pressed={assistLevel===lvl} type="button" title={meta.description}
                      onClick={() => { userPickedAssistRef.current = true; setAssistLevel(lvl); }}
                      className={`rounded px-2 py-1 text-xs transition-colors ${assistLevel === lvl ? "bg-accent/20 text-accent-hover" : "text-fg-muted hover:text-fg-primary"}`}>
                      {meta.label}
                    </button>
                  );
                })}
              </div>
              <span className="text-xs text-fg-muted">{AssistLevelMeta(assistLevel).description}</span>
            </div>
          ) : null}

          {showStrictnessPicker ? (
            <div className="inline-flex rounded-md border border-border-subtle bg-surface p-0.5">
              {(["gentle", "standard", "pressure"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={strictness===s} onClick={() => setStrictness(s)}
                  className={`rounded px-2.5 py-1 text-xs capitalize transition-colors ${
                    strictness === s
                      ? "bg-warn/20 text-warn"
                      : "text-fg-muted hover:text-fg-primary"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          ) : null}

          <button
            type="button"
            disabled={loading || syncing} onClick={() => setIntakeOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface px-2.5 py-1.5 text-xs font-medium text-fg-secondary hover:bg-hover hover:text-fg-primary transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Add question
          </button>

          <button
            type="button"
            onClick={() => void handleSync()}
            disabled={syncing || loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface px-2.5 py-1.5 text-xs text-fg-secondary hover:bg-hover hover:text-fg-primary disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            Sync
          </button>
        </div>
      </div>

      {isMixedCoding ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(
            [
              { id: "ai_coding", label: `AI Coding (${aiCount})` },
              { id: "hot100", label: `Algorithms · Hot 100 (${hotCount})` },
              { id: "all", label: `All (${cards.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={track === item.id}
              onClick={() => switchTrack(item.id)}
              className="rounded-md border border-border-subtle bg-surface px-3 py-1.5 font-medium text-fg-secondary hover:bg-hover aria-pressed:border-accent/50 aria-pressed:bg-accent/15 aria-pressed:text-accent-hover"
            >
              {item.label}
            </button>
          ))}
          {!loading && hotCount < 100 ? (
            <button
              type="button"
              onClick={() => void handleSync()}
              disabled={syncing || loading}
              className="ml-auto text-xs text-accent-cyan hover:underline"
            >
              Sync to load Hot 100 · {hotCount} indexed
            </button>
          ) : null}
        </div>
      ) : null}

      {successNotice ? (
        <div className="rounded-lg border border-pass/40 bg-pass/10 px-4 py-2.5 text-xs text-pass">
          {successNotice}
        </div>
      ) : null}

      {error ? (
        <div role="alert" className="rounded-lg border border-fail/40 bg-fail/10 px-4 py-3 text-xs text-fail">
          {error}
        </div>
      ) : null}

      <CardFilters open={expanded} setOpen={field("expanded")}
        topics={topicGroups}
        domains={domains}
        availableTypes={cardTypes}
        topicKey={topicKey}
        onTopicChange={field("topicKey")}
        domain={domain}
        onDomainChange={field("domain")}
        difficulty={difficulty}
        onDifficultyChange={field("difficulty")}
        mastery={mastery}
        onMasteryChange={field("mastery")}
        cardType={cardTypeFilter}
        onCardTypeChange={field("cardTypeFilter")}
        maxMinutes={maxMinutes}
        onMaxMinutesChange={field("maxMinutes")}
        search={search}
        onSearchChange={field("search")}
        resultCount={filtered.length}
        hasActiveFilters={hasActiveFilters}
        onClear={clearFilters}
        searchPlaceholder={
          isMixedCoding || isLeetcodeOnly
            ? "Search by title, #number, skill, or tag..."
            : "Search by title, card ID, skill, or tag..."
        }
      />

      {loadFailed ? <button className="action" onClick={()=>void loadCards()}>Retry</button> : loading ? (
        <div className="flex items-center justify-center py-16 text-sm text-fg-muted">
          <Loader2 className="h-4 w-4 animate-spin mr-2" />
          Loading cards...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-border-subtle bg-surface p-10 text-center space-y-3">
          <p className="text-sm text-fg-secondary">
            {cards.length ? "No cards match these filters." : "No cards indexed yet."}
          </p>
          {cards.length ? (
            <button
              type="button"
              className="text-xs text-accent-cyan hover:underline"
              onClick={() => {
                clearFilters();
                if (isMixedCoding) setTrack("all");
              }}
            >
              Clear filters
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleSync()}
              disabled={syncing || loading}
              className="inline-flex items-center gap-2 rounded-md bg-accent px-3.5 py-2 text-xs font-medium text-white hover:bg-accent-bg-hover disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              Sync content/ directory
            </button>
          )}
        </div>
      ) : (
        <TopicRoadmap
          busy={syncing || !!launchingId || !!discardingId}
          closed={closed} setClosed={field("closed")}
          groups={topicGroups}
          cards={filtered}
          title={
            roadmapTitle ??
            (isMixedCoding
              ? track === "hot100" ? "Hot 100 Algorithm Roadmap" : track === "ai_coding" ? "AI Coding Roadmap" : "Combined Roadmap"
              : isLeetcodeOnly ? "Hot 100 Algorithm Roadmap"
                : isAiCodingOnly ? "AI Coding Roadmap"
                  : isBagu ? "Bagu Domain Roadmap" : "Drill Roadmap")
          }
          groupKey={card=>resolveCardTopicGroup(card).key}
          renderCard={card=>(
            <ArenaCardItem
              key={card.id}
              card={card} selectedMode={mode}
              mastery={masteryByCardId[card.id] ?? DEFAULT_MASTERY}
              activeDraft={activeDrafts[card.id]}
              isPrimaryDraft={card.id === primaryDraftCardId}
              launching={launchingId === card.id}
              discarding={discardingId === card.id}
              onResume={openSession}
              onLaunch={(c) => void handleLaunch(c)}
              onDiscardDraft={(id, d) => void handleDiscardDraft(id, d)}
            />
          )}
        />
      )}

      <QuickIntakeModal
        open={intakeOpen}
        onClose={() => setIntakeOpen(false)}
        onSaved={(count) => {
          setSuccessNotice(`Saved and synced ${count} new bagu card(s) to content/bagu/.`);
          void loadCards();
        }}
      />
    </div>
  );
}
