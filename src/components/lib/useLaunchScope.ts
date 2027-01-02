"use client";
// @see doc/subsystems/web-arenas.md

import { useCallback, useLayoutEffect, useRef } from "react";

/** Only the latest launch from this view can update browser storage or navigate. */
export function useLaunchScope() {
  const active = useRef<symbol | null>(null);

  useLayoutEffect(() => {
    return () => {
      active.current = null;
    };
  }, []);

  return useCallback(() => {
    const launch = Symbol();
    active.current = launch;
    return () => active.current === launch;
  }, []);
}
