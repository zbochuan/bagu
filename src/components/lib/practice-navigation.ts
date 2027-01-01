"use client";
// @see doc/subsystems/web-arenas.md

import { createContext, useContext, useLayoutEffect, type RefObject } from "react";

type Save = () => Promise<boolean>;
export const PracticeNavigation = createContext<RefObject<Save | null> | null>(null);

export function usePracticeNavigation(save: Save, hasUnsavedEdits: () => boolean) {
  const guard = useContext(PracticeNavigation);
  useLayoutEffect(() => {
    if (guard) guard.current = save;
    const warn = (event: BeforeUnloadEvent) => {
      if (!hasUnsavedEdits()) return;
      event.preventDefault();
      event.returnValue = true;
    };
    // Browser history traversals cannot be cancelled by a Next Link handler.
    const saveOnBack = () => { if (hasUnsavedEdits()) void save(); };
    window.addEventListener("beforeunload", warn);
    window.addEventListener("popstate", saveOnBack);
    return () => {
      if (guard?.current === save) guard.current = null;
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("popstate", saveOnBack);
    };
  }, [guard, save, hasUnsavedEdits]);
}
