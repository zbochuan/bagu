"use client";

import React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Code2, Flame, GraduationCap, MessageSquareCode, Sparkles } from "lucide-react";
import type { AssistLevel, CardType, SessionMode } from "@/core/contracts";
import { useLocale } from "@/components/lib/i18n";
import { ArenaCardPicker } from "@/components/coding/ArenaCardPicker";

export type LibraryTab = "algorithms" | "ai-coding" | "theory" | "drills" | "python-course";

interface LibraryTabSpec {
  id: LibraryTab;
  label: string;
  icon: typeof Code2;
  title: string;
  subtitle: string;
  cardTypes: CardType[];
  fixedDomain?: string;
  excludeDomains?: string[];
  defaultMode?: SessionMode;
  defaultAssistLevel?: AssistLevel;
  useSavedAssistDefault?: boolean;
  showAssistPicker: boolean;
  showStrictnessPicker: boolean;
  roadmapTitle?: string;
}

const LIBRARY_TABS: ReadonlyArray<LibraryTabSpec> = [
  {
    id: "ai-coding",
    label: "AI Coding",
    icon: Sparkles,
    title: "AI Coding",
    subtitle: "Build Transformer layers and inference routines in NumPy and PyTorch.",
    cardTypes: ["ai_coding"],
    showAssistPicker: true,
    showStrictnessPicker: false,
  },
  {
    id: "algorithms",
    label: "Algorithms · Hot 100",
    icon: Code2,
    title: "Algorithms · Hot 100",
    subtitle: "Solve by topic, test locally and explain your approach after each pass.",
    cardTypes: ["leetcode"],
    showAssistPicker: true,
    showStrictnessPicker: false,
  },
  {
    id: "python-course",
    label: "Python 2h Course",
    icon: GraduationCap,
    title: "2-Hour Python Syntax Review Course",
    subtitle: "Learning includes worked examples. Practice hides the steps so you can try each task on your own.",
    cardTypes: ["syntax_drill"],
    fixedDomain: "python_basics",
    defaultMode: "learning",
    defaultAssistLevel: "L1",
    useSavedAssistDefault: false,
    showAssistPicker: true,
    showStrictnessPicker: false,
    roadmapTitle: "2-Hour Python Syntax Roadmap (120m)",
  },
  {
    id: "theory",
    label: "Theory",
    icon: MessageSquareCode,
    title: "AI Theory & Systems",
    subtitle: "Explain a concept, answer follow-up questions and review what you missed.",
    cardTypes: ["bagu"],
    showAssistPicker: false,
    showStrictnessPicker: true,
  },
  {
    id: "drills",
    label: "Syntax Drills",
    icon: Flame,
    title: "3-Minute Syntax Drills",
    subtitle: "Practice Python, NumPy and PyTorch syntax in short, timed drills.",
    cardTypes: ["syntax_drill"],
    excludeDomains: ["python_basics"],
    showAssistPicker: true,
    showStrictnessPicker: false,
  },
];

export function resolveLibraryTab(raw: string | null): LibraryTab {
  if (
    raw === "algorithms" ||
    raw === "ai-coding" ||
    raw === "theory" ||
    raw === "drills" ||
    raw === "python-course"
  ) {
    return raw;
  }
  return "ai-coding";
}

export function LibraryView() {
  const router = useRouter();
  const zh = useLocale().locale === "zh";
  const searchParams = useSearchParams();
  const activeTabId = resolveLibraryTab(searchParams.get("tab"));
  const targetCardId = searchParams.get("card") || undefined;
  const activeTab = LIBRARY_TABS.find((t) => t.id === activeTabId) ?? LIBRARY_TABS[0]!;

  function handleSelectTab(tabId: LibraryTab) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tabId);
    params.delete("card");
    router.push(`/library?${params.toString()}`, { scroll: false });
  }

  return (
    <div className="desk library">
      <div className="library-tabs">
        <div className="flex items-center flex-wrap">
          {LIBRARY_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = tab.id === activeTab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectTab(tab.id)}
                className="flex items-center gap-2"
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <ArenaCardPicker
        key={activeTab.id + ":" + (targetCardId ?? "")}
        targetCardId={targetCardId}
        tab={activeTab.id}
        title={activeTab.title}
        subtitle={zh && activeTab.id === "python-course"
          ? "学习模式提供示例。练习模式收起解题步骤，方便独立作答。"
          : activeTab.subtitle}
        cardTypes={activeTab.cardTypes}
        fixedDomain={activeTab.fixedDomain}
        excludeDomains={activeTab.excludeDomains}
        defaultMode={activeTab.defaultMode}
        defaultAssistLevel={activeTab.defaultAssistLevel ?? "L2"}
        useSavedAssistDefault={activeTab.useSavedAssistDefault ?? activeTab.showAssistPicker}
        showAssistPicker={activeTab.showAssistPicker}
        showStrictnessPicker={activeTab.showStrictnessPicker}
        roadmapTitle={activeTab.roadmapTitle}
      />
    </div>
  );
}
