"use client";
// @see doc/subsystems/web-arenas.md

import { useCallback, useLayoutEffect, useRef } from "react";

/** Retire a launch when its view unmounts or switches tabs in place. */
export function useLaunchScope(view?: string) {
  const active = useRef<symbol | null>(null);

  useLayoutEffect(() => {
    return () => {
      active.current = null;
    };
  }, [view]);

  return useCallback(() => {
    const launch = Symbol();
    active.current = launch;
    return () => active.current === launch;
  }, []);
}
