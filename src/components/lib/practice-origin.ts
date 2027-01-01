"use client";

import { useEffect, useState } from "react";
import { useLocale } from "./i18n";

const prefix = "bagu.origin.v1.";

export function rememberOrigin(id: string, path: string) {
  try {
    sessionStorage.setItem(prefix + id, path);
  } catch {
    /* Private browsing may disable storage. */
  }
}

export function useOrigin(id?: string | null) {
  const zh = useLocale().locale === "zh";
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    try {
      const path = id && sessionStorage.getItem(prefix + id);
      setOrigin(path && /^(\/|\/review|\/library(\?tab=[a-z0-9-]+)?)$/.test(path) ? path : "");
    } catch {
      setOrigin("");
    }
  }, [id]);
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
  return { origin, label };
}
