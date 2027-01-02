"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { useLocale } from "./i18n";

export type AssistantTask = {
  action: "hint" | "answer" | "question" | "evaluate";
  start: number;
  phase: string;
  text: string;
};

export function AssistantProgress({ task, cancel, retry }: {
  task: AssistantTask | null; cancel: () => void; retry: (() => void) | null;
}) {
  const { t } = useLocale();
  const [seconds, setSeconds] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const start = task?.start;
  useEffect(() => {
    if (start === undefined) return;
    panel.current?.scrollIntoView({ block: "nearest" });
    setSeconds(0);
    const timer = setInterval(() => setSeconds(Math.floor((performance.now() - start) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [start]);

  if (!task && !retry) return null;
  const label = task?.phase === "validating" ? "Checking evidence" :
    task?.action === "evaluate" ? "Grading against rubric" :
    task?.action === "question" ? t("arena.answering") :
    task?.action === "hint" ? "Writing hint" : "Preparing follow-up";
  return (
    <div ref={panel} className="shrink-0 border-b border-accent/30 bg-accent/10 px-3 py-2 text-xs">
      <div className="flex items-center gap-2">
        {task && <>
          <Loader2 size={13} className="animate-spin text-accent-hover" />
          <span role="status">{label} · {seconds}s</span>
        </>}
        <button type="button" onClick={task ? cancel : retry!}
          className="ml-auto rounded border border-border-strong bg-surface px-2 py-1 hover:bg-hover">
          {task ? "Cancel" : "Retry"}
        </button>
      </div>
      {task?.text && <div data-testid="stream-preview"
        className="mt-2 max-h-[35vh] overflow-auto whitespace-pre-wrap break-words leading-relaxed">
        {task.text}
      </div>}
    </div>
  );
}
