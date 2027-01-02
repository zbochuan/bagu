"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CardType, Difficulty } from "@/core/contracts";
import type { CardMasteryStatus } from "@/core/content/mastery";
import { rememberOrigin } from "../lib/practice-origin";

interface Filters {
  topicKey: string;
  domain: string;
  difficulty: Difficulty | "";
  mastery: CardMasteryStatus | "";
  cardTypeFilter: CardType | "";
  maxMinutes: number | null;
  search: string;
  closed: string[];
  expanded: boolean;
}

const defaults: Filters = {
  topicKey: "",
  domain: "",
  difficulty: "",
  mastery: "",
  cardTypeFilter: "",
  maxMinutes: null,
  search: "",
  closed: [],
  expanded: false,
};
function read(key: string) {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    /* Keep in-memory controls usable. */
  }
}

export function usePickerState(tab: string, ready: boolean, targetCardId?: string) {
  const key = "bagu.library.v1." + tab;
  const [values, setValues] = useState(defaults);
  const [hydrated, setHydrated] = useState(Boolean(targetCardId));
  const restored = useRef(false);

  useLayoutEffect(() => {
    // Card links use a temporary, expanded view without overwriting this tab's filters.
    if (targetCardId) return;
    try {
      const saved = JSON.parse(read(key) ?? "null");
      if (saved && typeof saved.search === "string" && Array.isArray(saved.closed))
        setValues({ ...defaults, ...saved });
    } catch {
      /* Ignore malformed state. */
    }
    setHydrated(true);
  }, [key, targetCardId]);

  useEffect(() => {
    if (hydrated && !targetCardId) write(key, JSON.stringify(values));
  }, [values, hydrated, key, targetCardId]);

  useEffect(() => {
    if (!ready || !hydrated) return;
    if (!restored.current) {
      const id = targetCardId ?? read(key + ".focus");
      if (!targetCardId) {
        const y = Number(read(key + ".y"));
        window.scrollTo(0, Number.isFinite(y) ? y : 0);
        write(key + ".focus", "");
      }
      const button = id
        ? document.getElementById("question-" + id)?.querySelector<HTMLElement>(".launch")
        : null;
      if (button) {
        button.focus({ preventScroll: true });
        button.scrollIntoView({ block: targetCardId ? "center" : "nearest" });
      }
      restored.current = true;
    }
    if (targetCardId) return;
    const remember = () => write(key + ".y", String(window.scrollY));
    window.addEventListener("scroll", remember, { passive: true });
    return () => window.removeEventListener("scroll", remember);
  }, [key, ready, hydrated, targetCardId]);

  function field<K extends keyof Filters>(name: K) {
    return (value: Filters[K]) => setValues((v) => ({ ...v, [name]: value }));
  }
  function openSession(session: string, card: string) {
    const category = "/library?tab=" + tab;
    if (targetCardId) {
      rememberOrigin(session, category + "&card=" + encodeURIComponent(card));
      return;
    }
    write(key + ".focus", card);
    write(key + ".y", String(window.scrollY));
    rememberOrigin(session, category);
  }
  return { ...values, field, openSession, clearFilters: () => setValues(defaults) };
}
