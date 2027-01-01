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

export function usePickerState(tab: string, ready: boolean) {
  const key = "bagu.library.v1." + tab;
  const [values, setValues] = useState(defaults);
  const [hydrated, setHydrated] = useState(false);
  const restored = useRef(false);

  useLayoutEffect(() => {
    try {
      const saved = JSON.parse(read(key) ?? "null");
      if (saved && typeof saved.search === "string" && Array.isArray(saved.closed))
        setValues({ ...defaults, ...saved });
    } catch {
      /* Ignore malformed state. */
    }
    setHydrated(true);
  }, [key]);

  useEffect(() => {
    if (hydrated) write(key, JSON.stringify(values));
  }, [values, hydrated, key]);

  useEffect(() => {
    if (!ready || !hydrated) return;
    if (!restored.current) {
      const y = Number(read(key + ".y"));
      const id = read(key + ".focus");
      const button = id
        ? document.getElementById("question-" + id)?.querySelector<HTMLElement>(".launch")
        : null;
      window.scrollTo(0, Number.isFinite(y) ? y : 0);
      if (button) {
        button.focus({ preventScroll: true });
        button.scrollIntoView({ block: "nearest" });
      }
      write(key + ".focus", "");
      restored.current = true;
    }
    const remember = () => write(key + ".y", String(window.scrollY));
    window.addEventListener("scroll", remember, { passive: true });
    return () => window.removeEventListener("scroll", remember);
  }, [key, ready, hydrated]);

  function field<K extends keyof Filters>(name: K) {
    return (value: Filters[K]) => setValues((v) => ({ ...v, [name]: value }));
  }
  function openSession(session: string, card: string) {
    write(key + ".focus", card);
    write(key + ".y", String(window.scrollY));
    rememberOrigin(session, "/library?tab=" + tab);
  }
  return { ...values, field, openSession, clearFilters: () => setValues(defaults) };
}
