"use client";

import React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Code2, Flame, MessageSquareCode, Sparkles } from "lucide-react";
import type { CardType } from "@/core/contracts";
import { ArenaCardPicker } from "@/components/coding/ArenaCardPicker";

export type LibraryTab = "algorithms" | "ai-coding" | "theory" | "drills";

interface LibraryTabSpec {
  id: LibraryTab;
  label: string;
  icon: typeof Code2;
  title: string;
  subtitle: string;
  cardTypes: CardType[];
  showAssistPicker: boolean;
  showStrictnessPicker: boolean;
}

const LIBRARY_TABS: ReadonlyArray<LibraryTabSpec> = [
  {
    id: "ai-coding",
    label: "AI Coding",
    icon: Sparkles,
    title: "AI Coding",
    subtitle: "Hand-implement core Transformer, attention, normalization, and inference primitives in NumPy/PyTorch with local tensor checks.",
    cardTypes: ["ai_coding"],
    showAssistPicker: true,
    showStrictnessPicker: false,
  },
  {
    id: "algorithms",
    label: "Algorithms · Hot 100",
    icon: Code2,
    title: "Algorithms · Hot 100",
    subtitle: "Practice the LeetCode Hot 100 by topic with local Python test fixtures and Socratic post-AC follow-ups.",
    cardTypes: ["leetcode"],
    showAssistPicker: true,
    showStrictnessPicker: false,
  },
  {
    id: "theory",
    label: "Theory",
    icon: MessageSquareCode,
    title: "AI Theory & Systems",
    subtitle: "Multi-turn Socratic theory probing (2–4 probes) under Gentle, Standard, or Pressure strictness, ending in a Checklist Diff.",
    cardTypes: ["bagu"],
    showAssistPicker: false,
    showStrictnessPicker: true,
  },
  {
    id: "drills",
    label: "Syntax Drills",
    icon: Flame,
    title: "3-Minute Syntax Drills",
    subtitle: "Rapid muscle-memory drills for Python stdlib, NumPy, and PyTorch idioms. Fast runner loop, no mandatory follow-up.",
    cardTypes: ["syntax_drill"],
    showAssistPicker: true,
    showStrictnessPicker: false,
  },
];

export function resolveLibraryTab(raw: string | null): LibraryTab {
  if (raw === "algorithms" || raw === "ai-coding" || raw === "theory" || raw === "drills") {
    return raw;
  }
  return "ai-coding";
}

export function LibraryView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTabId = resolveLibraryTab(searchParams.get("tab"));
  const activeTab = LIBRARY_TABS.find((t) => t.id === activeTabId) ?? LIBRARY_TABS[0]!;

  function handleSelectTab(tabId: LibraryTab) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tabId);
    router.replace(`/library?${params.toString()}`, { scroll: false });
  }

  return (
    <div className="flex flex-1 flex-col min-h-0">
      <div className="border-b border-border-subtle bg-surface/60">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-2 px-6 py-2.5 overflow-x-auto">
          {LIBRARY_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = tab.id === activeTab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "border-accent/50 bg-accent/15 text-accent-hover"
                    : "border-border-subtle bg-surface text-fg-secondary hover:bg-hover hover:text-fg-primary"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <ArenaCardPicker
        key={activeTab.id}
        title={activeTab.title}
        subtitle={activeTab.subtitle}
        cardTypes={activeTab.cardTypes}
        defaultAssistLevel="L2"
        useSavedAssistDefault={activeTab.showAssistPicker}
        showAssistPicker={activeTab.showAssistPicker}
        showStrictnessPicker={activeTab.showStrictnessPicker}
      />
    </div>
  );
}
