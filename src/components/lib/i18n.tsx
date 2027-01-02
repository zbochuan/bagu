"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

export type Locale = "en" | "zh";

export const LOCALE_STORAGE_KEY = "bagu.locale";

const DICTIONARY = {
  en: {
    "nav.today": "Today",
    "nav.library": "Library",
    "nav.review": "Review",
    "nav.commandCenter": "Command Center",
    "nav.coding": "Coding Arena",
    "nav.drills": "Syntax Drills",
    "nav.bagu": "Bagu Grilling",
    "nav.history": "History",
    "nav.settings": "Settings",
    "nav.shortcutHint": "library",
    "locale.toggle": "Chinese",
    "locale.toggleTitle": "Switch to Chinese",

    "privacy.local_only": "On this device",
    "privacy.cloud_minimal": "Current answer",
    "privacy.cloud_full": "With conversation",

    "cc.eyebrow": "Daily Mission Control",
    "cc.title": "Command Center",
    "cc.syncContent": "Sync Content",
    "cc.hot100": "LeetCode Hot 100",
    "cc.activeDraft": "Active Session Draft",
    "cc.resumeDraft": "Resume Draft",
    "cc.reviewsDue": "Reviews due now",
    "cc.activeWeaknesses": "Active Weaknesses",
    "cc.completedRuns": "Completed Runs",
    "cc.needsAttention": "needs attention",
    "cc.practiceAndLearning": "practice and learning",
    "cc.dueQueue": "Due Review Queue",
    "cc.earliestFirst": "Earliest due first",
    "cc.noReviewsDue": "No reviews due",
    "cc.launchStarter": "Start exercise",
    "cc.weaknessGaps": "Weakness Gaps",
    "cc.manage": "Manage",
    "cc.noWeaknessGaps": "No weakness gaps flagged yet. Quick syntax lookups won't create one on their own.",
    "cc.recentHistory": "Recent History",
    "cc.viewAll": "View all",
    "cc.noSessions": "No sessions recorded yet.",
    "cc.start": "Start",

    "arena.runCode": "Run Code",
    "arena.pause": "Pause",
    "arena.resume": "Resume",
    "arena.cheatsheet": "Cheatsheet",
    "arena.problem": "Problem",
    "arena.tests": "Tests",
    "arena.rubric": "Rubric",
    "arena.solution": "Solution",
    "arena.examiner": "Examiner",
    "arena.noMessages": "No messages",
    "arena.followUpAfterTests": "If tests pass → Follow-up",
    "arena.debriefAfterTests": "If tests pass → Debrief",
    "arena.debrief": "Debrief",
    "arena.ask": "Ask",
    "arena.askHelp": "Assistant answers count as hints.",
    "arena.askPlaceholder": "Ask the examiner about your code…",
    "arena.answering": "Answering your question",
    "arena.reply": "Reply",
    "arena.goToDebrief": "Go to Debrief →",
    "arena.revealSolution": "Reveal Solution",
    "arena.giveUpReveal": "Give Up / Reveal Solution",
    "arena.checklistTitle": "Evaluation Checklist",
    "arena.cheatsheetNote": "Looking up syntax here is tracked for reflection — it won't flag a weakness on its own.",
    "arena.giveUpTitle": "Reveal reference solution?",
    "arena.giveUpBody": "In Practice mode, revealing the reference solution records that you viewed it and moves you to Guided Review.",
    "arena.keepTrying": "Keep trying",
    "arena.giveUpConfirm": "Give Up & Reveal",
    "arena.submitAnswer": "Submit answer",
    "arena.endChecklist": "End & Reveal Checklist",
    "arena.checklistDiff": "Checklist Diff",

    "debrief.title": "Rubric Debrief & FSRS Confirmation",
    "debrief.learningTitle": "Learning checklist",
    "debrief.learningFinish": "Finish anytime without a rating.",
    "debrief.learningInterval": "Learning leaves your review interval unchanged.",
    "debrief.learningOptional": "Evaluation is optional. Starting an evaluation ends your attempt.",
    "debrief.finishSession": "Finish Session",
    "debrief.emptySubtitle": "Run AI evaluation or complete manually against the checklist.",
    "debrief.evaluateAi": "Evaluate (AI)",
    "debrief.staticRubric": "Offline / Static Rubric",
    "debrief.completed": "Completed",
    "debrief.incompleteLead": "Not yet reviewed:",
    "debrief.incompleteTail": "Mark your own verdict or run evaluation before completing.",
    "debrief.sources": "Sources:",
    "debrief.evidenceCleared": "Source records were cleared; this grade is kept as unverified.",
    "debrief.hideManual": "Hide manual grading",
    "debrief.editManual": "Edit manual grades",
    "debrief.notePlaceholder": "Optional note / justification...",
    "debrief.proposedTasks": "Proposed Follow-Up Tasks",
    "debrief.correctness": "Correctness",
    "debrief.independence": "Independence",
    "debrief.reasoning": "Reasoning",
    "debrief.expression": "Expression",
    "debrief.checklistHeader": "Checklist Diff",

    "history.title": "History & Weaknesses",
    "history.subtitle": "Review past sessions, checklist feedback, weakness status, and data retention.",
    "history.weaknessProfile": "Weakness Profile",
    "history.noWeaknesses": "No weakness items recorded yet.",
    "history.confirm": "Confirm",
    "history.dismiss": "Dismiss",
    "history.pastSessions": "Past Sessions",
    "history.transfer": "Transfer",
    "history.insufficientData": "Not enough data yet",
    "history.noSessions": "No sessions yet. Start one from Command Center or any arena.",
    "history.evidence": "Evidence",

    "settings.title": "Settings & Privacy",
    "settings.subtitle": "Choose how to practice, manage language, and back up your records.",
    "settings.save": "Save Settings",
    "settings.saveChanges": "Save changes",
    "settings.syncContent": "Sync Content",
    "settings.dataMaintenance": "Privacy & Data Maintenance",
    "settings.dataMaintenanceDesc": "Clear raw session records (code drafts, answers, test outputs, chat messages, and cached debriefs). Your FSRS review history and scheduling intervals are preserved.",
    "settings.deleteAllEvidence": "Delete All Raw Evidence",
  },
  zh: {
    "nav.today": "今日",
    "nav.library": "题库",
    "nav.review": "复盘",
    "nav.commandCenter": "作战台",
    "nav.coding": "手撕代码",
    "nav.drills": "语法微操",
    "nav.bagu": "八股拷打",
    "nav.history": "历史复盘",
    "nav.settings": "设置",
    "nav.shortcutHint": "题库",
    "locale.toggle": "English",
    "locale.toggleTitle": "Switch to English UI",

    "privacy.local_only": "仅本机",
    "privacy.cloud_minimal": "仅当前作答",
    "privacy.cloud_full": "含本轮对话",

    "cc.eyebrow": "每日备考中枢",
    "cc.title": "今日作战台",
    "cc.syncContent": "同步题库",
    "cc.hot100": "LeetCode Hot 100",
    "cc.activeDraft": "进行中的草稿",
    "cc.resumeDraft": "继续练习",
    "cc.reviewsDue": "待复习",
    "cc.activeWeaknesses": "待强化薄弱点",
    "cc.completedRuns": "已完成练习",
    "cc.needsAttention": "需要重点关注",
    "cc.practiceAndLearning": "含实战与学习模式",
    "cc.dueQueue": "待复习队列",
    "cc.earliestFirst": "按到期时间排序",
    "cc.noReviewsDue": "暂无到期复习",
    "cc.launchStarter": "开始推荐题",
    "cc.weaknessGaps": "薄弱点",
    "cc.manage": "管理",
    "cc.noWeaknessGaps": "暂无薄弱点记录。仅查阅语法提示不会自动标记为薄弱点。",
    "cc.recentHistory": "最近练习",
    "cc.viewAll": "查看全部",
    "cc.noSessions": "暂无练习记录。",
    "cc.start": "开始",

    "arena.runCode": "运行代码",
    "arena.pause": "暂停",
    "arena.resume": "继续",
    "arena.cheatsheet": "速查表",
    "arena.problem": "题目",
    "arena.tests": "测试",
    "arena.rubric": "评分项",
    "arena.solution": "参考解",
    "arena.examiner": "考官",
    "arena.noMessages": "暂无消息",
    "arena.followUpAfterTests": "测试通过后 → 追问",
    "arena.debriefAfterTests": "测试通过后 → 复盘",
    "arena.debrief": "复盘",
    "arena.ask": "提问",
    "arena.askHelp": "助手的解答会计为提示。",
    "arena.askPlaceholder": "向考官提问…",
    "arena.answering": "正在解答",
    "arena.reply": "发送",
    "arena.goToDebrief": "前往复盘 →",
    "arena.revealSolution": "查看参考解",
    "arena.giveUpReveal": "放弃并查看参考解",
    "arena.checklistTitle": "评分检查清单",
    "arena.cheatsheetNote": "查阅速查表仅作复盘参考，不会单独标记为薄弱点。",
    "arena.giveUpTitle": "查看参考解？",
    "arena.giveUpBody": "在实战模式下，查看参考解会记录为已看答案，并进入引导复盘阶段。",
    "arena.keepTrying": "继续思考",
    "arena.giveUpConfirm": "确认并查看",
    "arena.submitAnswer": "提交回答",
    "arena.endChecklist": "结束并对照清单",
    "arena.checklistDiff": "清单核对",

    "debrief.title": "复盘核对与 FSRS 评分",
    "debrief.learningTitle": "学习清单",
    "debrief.learningFinish": "无需评分，可直接结束学习。",
    "debrief.learningInterval": "学习模式不会改变复习间隔。",
    "debrief.learningOptional": "评估可选。开始评估会结束本次作答。",
    "debrief.finishSession": "结束学习",
    "debrief.emptySubtitle": "可运行 AI 评估，或按检查清单手动自评。",
    "debrief.evaluateAi": "AI 评估",
    "debrief.staticRubric": "离线静态清单",
    "debrief.completed": "已完成",
    "debrief.incompleteLead": "尚待核对：",
    "debrief.incompleteTail": "完成前请先自评或运行评估。",
    "debrief.sources": "依据：",
    "debrief.evidenceCleared": "原始记录已清理；保留为待复核状态。",
    "debrief.hideManual": "收起手动评分",
    "debrief.editManual": "编辑手动评分",
    "debrief.notePlaceholder": "可选备注 / 理由...",
    "debrief.proposedTasks": "建议跟进练习",
    "debrief.correctness": "正确性",
    "debrief.independence": "独立性",
    "debrief.reasoning": "推理深度",
    "debrief.expression": "表达清晰度",
    "debrief.checklistHeader": "检查清单核对",

    "history.title": "历史与薄弱点",
    "history.subtitle": "回顾过往练习、清单反馈、薄弱点状态与数据保留情况。",
    "history.weaknessProfile": "薄弱点画像",
    "history.noWeaknesses": "暂无薄弱点记录。",
    "history.confirm": "确认",
    "history.dismiss": "忽略",
    "history.pastSessions": "历史练习",
    "history.transfer": "迁移率",
    "history.insufficientData": "数据不足",
    "history.noSessions": "暂无练习记录，可从作战台或各工作台开始。",
    "history.evidence": "清理记录",

    "settings.title": "设置与隐私",
    "settings.subtitle": "配置练习方式、界面语言与数据备份。",
    "settings.save": "保存设置",
    "settings.saveChanges": "保存更改",
    "settings.syncContent": "同步题库",
    "settings.dataMaintenance": "隐私与数据维护",
    "settings.dataMaintenanceDesc": "清空所有会话的原始记录（代码草稿、回答、测试输出、对话记录及缓存复盘）。你的 FSRS 复习历史与间隔调度将被完整保留。",
    "settings.deleteAllEvidence": "清空全部原始证据",
  },
} as const;

export type TranslationKey = keyof typeof DICTIONARY.en;

export function resolveInitialLocale(stored: string | null | undefined): Locale {
  return stored === "zh" ? "zh" : "en";
}

export function translate(locale: Locale, key: TranslationKey): string {
  return DICTIONARY[locale][key];
}

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  t: (key: TranslationKey) => string;
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: "en",
  setLocale: () => {},
  toggleLocale: () => {},
  t: (key) => DICTIONARY.en[key],
});

export function LocaleProvider({
  children,
  initialLocale = "en",
}: {
  children: React.ReactNode;
  initialLocale?: Locale;
}) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      const next = resolveInitialLocale(saved);
      setLocaleState(next);
      document.documentElement.lang = next;
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors
    }
    if (typeof document !== "undefined") {
      document.documentElement.lang = next;
    }
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale(locale === "en" ? "zh" : "en");
  }, [locale, setLocale]);

  const t = useCallback((key: TranslationKey) => translate(locale, key), [locale]);

  return (
    <LocaleContext.Provider value={{ locale, setLocale, toggleLocale, t }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}
