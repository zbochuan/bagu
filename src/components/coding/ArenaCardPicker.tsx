"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Play, RefreshCw, Search } from "lucide-react";
import type {
  AppSettingsRecord,
  AssistLevel,
  CardRecord,
  CardType,
  SessionMode,
  Strictness,
} from "@/core/contracts";
import { apiGet, apiPost } from "@/components/lib/api-client";
import { hot100 } from "@/core/hot100";
import { formatSkillLabel } from "@/components/coding/evidence-labels";
import { cardTypeRoute } from "@/components/lib/ui-types";
import { CardTypeBadge, DifficultyBadge } from "@/components/ui/Badges";

export interface ArenaCardPickerProps {
  title: string;
  subtitle: string;
  cardTypes: CardType[];
  defaultAssistLevel?: AssistLevel;
  useSavedAssistDefault?: boolean;
  showAssistPicker?: boolean;
  showStrictnessPicker?: boolean;
}

export function ArenaCardPicker({
  title,
  subtitle,
  cardTypes,
  defaultAssistLevel = "L2",
  useSavedAssistDefault = false,
  showAssistPicker = true,
  showStrictnessPicker = false,
}: ArenaCardPickerProps) {
  const router = useRouter();
  const [cards, setCards] = useState<CardRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const coding = cardTypes.includes("leetcode");
  const [track, setTrack] = useState(coding ? "Hot 100" : "All");
  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState("");
  const [unpassed, setUnpassed] = useState(false);
  const [passed, setPassed] = useState(new Set<string>());
  const [mode, setMode] = useState<SessionMode>("practice");
  const [strictness, setStrictness] = useState<Strictness>("standard");
  const [assistLevel, setAssistLevel] = useState<AssistLevel>(defaultAssistLevel);
  const userPickedAssistRef = useRef(false);

  useEffect(() => {
    if (!useSavedAssistDefault) return;
    let active = true;
    apiGet<AppSettingsRecord>("/api/settings")
      .then((settings) => {
        if (!active || userPickedAssistRef.current) return;
        setAssistLevel(settings.defaultAssistLevel);
      })
      .catch(() => {
        // keep page default when settings cannot be loaded
      });
    return () => {
      active = false;
    };
  }, [useSavedAssistDefault]);
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const loadCards = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const results = await Promise.all(
        cardTypes.map((type) =>
          apiGet<{ cards: CardRecord[]; passedIds: string[] }>(`/api/cards?type=${encodeURIComponent(type)}`),
        ),
      );
      const merged = results.flatMap((r) => r.cards);
      setPassed(new Set(results.flatMap(r => r.passedIds)));
      setCards(merged.sort((a, b) =>
        (hot100.get(a.id)?.order ?? Infinity) - (hot100.get(b.id)?.order ?? Infinity)
      ));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load cards");
    } finally {
      setLoading(false);
    }
  }, [cardTypes]);

  useEffect(() => {
    void loadCards();
  }, [loadCards]);

  const handleLaunch = async (card: CardRecord) => {
    setLaunchingId(card.id);
    setError(null);
    try {
      const res = await apiPost<{ session: { id: string } }>("/api/sessions", {
        cardId: card.id,
        mode,
        strictness,
        assistLevel,
      });
      router.push(cardTypeRoute(card.type, res.session.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start session");
      setLaunchingId(null);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    setError(null);
    try {
      await apiPost("/api/sync", {});
      await loadCards();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const hotCards = cards.filter(c => hot100.has(c.id));
  const solved = hotCards.filter(c => passed.has(c.id)).length;
  const topics = Array.from(new Set(hotCards.map(c => hot100.get(c.id)!.topic)));
  const filtered = cards.filter((card) => {
    const problem = hot100.get(card.id);
    if (track === "Hot 100" && !problem) return false;
    if (track === "AI coding" && card.type !== "ai_coding") return false;
    if (topic && problem?.topic !== topic) return false;
    if (level && card.difficulty !== level) return false;
    if (unpassed && passed.has(card.id)) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    if (/^#?\d+$/.test(q)) return problem?.number === Number(q.replace("#", ""));
    return (
      card.title.toLowerCase().includes(q) ||
      card.id.toLowerCase().includes(q) ||
      card.domain.toLowerCase().includes(q) ||
      card.tags.some((t) => t.toLowerCase().includes(q)) ||
      card.skillIds.some((s) => s.toLowerCase().includes(q))
    );
  });

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle pb-5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-fg-primary">
            {title}
          </h1>
          <p className="mt-1 text-sm text-fg-secondary">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Mode selector */}
          <div className="inline-flex rounded-md border border-border-subtle bg-surface p-0.5">
            {(["practice", "learning"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                  mode === m
                    ? "bg-elevated text-fg-primary"
                    : "text-fg-muted hover:text-fg-primary"
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          {showAssistPicker ? (
            <div className="inline-flex rounded-md border border-border-subtle bg-surface p-0.5">
              {(["L1", "L2", "L3"] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => {
                    userPickedAssistRef.current = true;
                    setAssistLevel(lvl);
                  }}
                  className={`rounded px-2 py-1 font-mono text-xs transition-colors ${
                    assistLevel === lvl
                      ? "bg-accent/20 text-accent-hover"
                      : "text-fg-muted hover:text-fg-primary"
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          ) : null}

          {showStrictnessPicker ? (
            <div className="inline-flex rounded-md border border-border-subtle bg-surface p-0.5">
              {(["gentle", "standard", "pressure"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStrictness(s)}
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
            onClick={() => void handleSync()}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface px-2.5 py-1.5 text-xs text-fg-secondary hover:bg-hover hover:text-fg-primary disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            Sync
          </button>
        </div>
      </div>

      {coding && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {["Hot 100", "AI coding", "All"].map(t => (
              <button key={t} type="button" aria-pressed={track === t}
                onClick={() => { setTrack(t); setTopic(""); setSearch(""); setLevel(""); setUnpassed(false); }}
                className="rounded-md px-3 py-2 text-fg-secondary hover:bg-hover aria-pressed:bg-accent aria-pressed:text-white">
                {t}
              </button>
            ))}
            <div className="ml-auto flex items-center gap-3 text-fg-secondary">
              <progress aria-label="Hot 100 passed" className="h-1.5 w-28 accent-pass" value={solved} max={100} />
              {solved} / 100 passed
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-fg-secondary">
            {track !== "AI coding" && (
              <select aria-label="Topic" value={topic} onChange={e => setTopic(e.target.value)}
                className="rounded-md border border-border-strong bg-surface px-3 py-2">
                <option value="">All topics</option>
                {topics.map(t => <option key={t}>{t}</option>)}
              </select>
            )}
            <select aria-label="Difficulty" value={level} onChange={e => setLevel(e.target.value)}
              className="rounded-md border border-border-strong bg-surface px-3 py-2">
              <option value="">All difficulties</option>
              {["easy", "medium", "hard"].map(d => <option key={d}>{d}</option>)}
            </select>
            {track === "Hot 100" && <label className="flex items-center gap-2">
              <input type="checkbox" checked={unpassed} onChange={e => setUnpassed(e.target.checked)} />
              Hide passed
            </label>}
            <span className="ml-auto">{filtered.length} problems</span>
          </div>
          {!loading && hotCards.length < 100 && <button onClick={handleSync} disabled={syncing}
            className="text-xs text-accent-cyan">Sync to load Hot 100 · {hotCards.length} indexed</button>}
        </div>
      )}
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={coding ? "Search by title, problem number, skill, or tag..." : "Search by title, card ID, skill, or tag..."}
          className="w-full rounded-lg border border-border-subtle bg-surface py-2 pl-9 pr-3 text-sm text-fg-primary placeholder:text-fg-muted focus:border-accent focus:outline-none"
        />
      </div>

      {error ? (
        <div className="rounded-lg border border-fail/40 bg-fail/10 px-4 py-3 text-xs text-fail">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="flex items-center justify-center py-16 text-sm text-fg-muted">
          <Loader2 className="h-4 w-4 animate-spin mr-2" />
          Loading cards...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-border-subtle bg-surface p-10 text-center space-y-3">
          <p className="text-sm text-fg-secondary">
            {cards.length ? "No problems match these filters." : "No cards indexed yet."}
          </p>
          {cards.length ? (
            <button className="text-xs text-accent-cyan" onClick={() => {
              setSearch(""); setTrack("All"); setLevel(""); setTopic(""); setUnpassed(false);
            }}>Clear filters</button>
          ) : (
            <button
              type="button"
              onClick={() => void handleSync()}
              disabled={syncing}
              className="inline-flex items-center gap-2 rounded-md bg-accent px-3.5 py-2 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              Sync content/ directory
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filtered.map((card) => {
            const problem = hot100.get(card.id);
            return (
              <div
                key={card.id}
                className="group flex flex-col justify-between rounded-xl border border-border-subtle bg-surface p-4 hover:border-border-strong transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <CardTypeBadge type={card.type} />
                    <DifficultyBadge difficulty={card.difficulty} />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-fg-primary group-hover:text-accent-hover transition-colors">
                      {problem && <span className="font-mono text-accent-cyan">#{problem.number} </span>}{card.title}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-fg-muted">
                      {problem ? problem.title : card.domain} · {card.timeBudgetMin}m
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {(problem ? [problem.topic] : card.skillIds.slice(0, 3)).map((sid) => (
                      <span
                        key={sid}
                        className="rounded bg-elevated border border-border-subtle px-1.5 py-0.5 text-[10px] text-fg-secondary"
                      >
                        {problem ? sid : formatSkillLabel(sid)}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-border-subtle flex items-center justify-between">
                  <span className="font-mono text-[10px] text-fg-muted">
                    {problem ? (passed.has(card.id) ? <span className="text-pass">✓ Passed</span> : "Hot 100") : card.domain}
                  </span>
                  <button
                    type="button"
                    disabled={launchingId === card.id}
                    onClick={() => void handleLaunch(card)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-elevated border border-border-strong px-3 py-1.5 text-xs font-medium text-fg-primary hover:bg-accent hover:border-accent hover:text-white transition-colors disabled:opacity-50"
                  >
                    {launchingId === card.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Play className="h-3 w-3" />
                    )}
                    Start
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
