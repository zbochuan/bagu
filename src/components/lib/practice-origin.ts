"use client";

import { useEffect, useState } from "react";
import { useLocale } from "./i18n";

const prefix = "bagu.origin.v1.";
// Reopened activity and its course exercises return to Today without joining its queue.
export const STUDY_ACTIVITY_ORIGIN = "study-activity";
// Only canonical Library tabs and card IDs matching SafeIdentifierSchema.
const libraryTab = /^\/library\?tab=(?:ai-coding|algorithms|theory|drills|python-course)(?:&card=[A-Za-z0-9][A-Za-z0-9._-]{0,127})?$/;

function isPracticeOrigin(path: string) {
  return path === STUDY_ACTIVITY_ORIGIN || path === "/" || path === "/review" || path === "/library" || libraryTab.test(path);
}

export function rememberOrigin(id: string, path: string) {
  try {
    sessionStorage.setItem(prefix + id, path);
  } catch {
    /* Private browsing may disable storage. */
  }
}

export function useOrigin(id?: string | null) {
  const zh = useLocale().locale === "zh";
  const [source, setSource] = useState("");
  useEffect(() => {
    try {
      const path = id && sessionStorage.getItem(prefix + id);
      setSource(path && isPracticeOrigin(path) ? path : "");
    } catch {
      setSource("");
    }
  }, [id]);
  const origin = source === STUDY_ACTIVITY_ORIGIN ? "/" : source;
  const label =
    origin === "/"
      ? zh
        ? "返回今日"
        : "Back to Today"
      : origin === "/review"
        ? zh
          ? "返回复盘"
          : "Back to Review"
        : zh
          ? "返回题库"
          : "Back to Library";
  return { origin, label, source };
}
