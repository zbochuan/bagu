"use client";
// @see doc/subsystems/web-arenas.md

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocale } from "@/components/lib/i18n";

type Side = "left" | "right";
type Sizes = Record<Side, number>;

const STORAGE_KEY = "bagu.coding-arena.panes.v1";
const INITIAL = { left: 380, right: 400 };
const MIN = { left: 258, right: 280 };
const MAX = { left: 640, right: 640 };
const DIVIDER = 10;
const EDITOR_MIN = 360;

function constrain(value: number, side: Side, max = MAX[side]) {
  return Number.isFinite(value)
    ? Math.max(MIN[side], Math.min(max, Math.round(value)))
    : INITIAL[side];
}

// Fit the visible sides in the spare space. Keep preferred widths untouched
// when the window shrinks, a side hides, or the reference replaces the examiner.
export function fitPaneSizes(width: number, preferred: Sizes, visible: Record<Side, boolean>) {
  const minimum = { left: visible.left ? MIN.left : 0, right: visible.right ? MIN.right : 0 };
  const left = visible.left ? constrain(preferred.left, "left") - MIN.left : 0;
  const right = visible.right ? constrain(preferred.right, "right") - MIN.right : 0;
  const dividers = Number(visible.left) + Number(visible.right);
  const budget = Math.max(minimum.left + minimum.right, width - EDITOR_MIN - DIVIDER * dividers);
  const extra = budget - minimum.left - minimum.right;
  const leftShare = left + right > extra ? Math.round(extra * left / (left + right)) : left;
  const rendered = {
    left: minimum.left + leftShare,
    right: minimum.right + Math.min(right, extra - leftShare),
  };
  return {
    rendered,
    max: {
      left: Math.min(MAX.left, budget - rendered.right),
      right: Math.min(MAX.right, budget - rendered.left),
    },
  };
}

export function usePaneSizes(showLeft: boolean, showRight: boolean) {
  const [preferred, setPreferred] = useState(INITIAL);
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
      if (stored) setPreferred({
        left: constrain(stored.left, "left"),
        right: constrain(stored.right, "right"),
      });
    } catch { /* Storage is optional. */ }
  }, []);
  useLayoutEffect(() => {
    if (!container) return;
    setWidth(container.clientWidth);
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [container]);
  const visible = { left: showLeft, right: showRight };
  const { rendered, max } = fitPaneSizes(width, preferred, visible);
  const style = {
    "--left-size": rendered.left + "px",
    "--right-size": rendered.right + "px",
    "--divider-size": DIVIDER + "px",
  } as React.CSSProperties;

  function handleProps(side: Side) {
    return {
      side, size: rendered[side], max: max[side],
      resize: (size: number | null, persist: boolean) => {
        const other = side === "left" ? "right" : "left";
        // Freeze the visible opposite side when dragging in a constrained window.
        const next = size === null ? INITIAL : {
          ...preferred,
          [other]: visible[other] ? rendered[other] : preferred[other],
          [side]: constrain(size, side, max[side]),
        };
        setPreferred(next);
        if (persist) {
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
          } catch { /* Keep the current layout in memory. */ }
        }
      },
    };
  }
  return { setContainer, style, handleProps };
}

export function PaneResizer({ side, size, max, resize }: {
  side: Side;
  size: number;
  max: number;
  resize: (size: number | null, persist: boolean) => void;
}) {
  const start = useRef<{ x: number; size: number } | null>(null);
  const direction = side === "left" ? 1 : -1;
  const zh = useLocale().locale === "zh";
  const label = side === "left"
    ? (zh ? "调整题面宽度" : "Resize problem panel")
    : (zh ? "调整右栏宽度" : "Resize right panel");
  function drag(event: React.PointerEvent, finish: boolean) {
    if (!start.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const delta = event.clientX - start.current.x;
    if (delta || size !== start.current.size) resize(start.current.size + direction * delta, finish);
    if (finish) start.current = null;
  }
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={size}
      aria-valuemin={MIN[side]}
      aria-valuemax={max}
      title={zh ? "拖动或按左右键调整宽度，双击或按 Enter 重置布局" : "Drag or use arrow keys to resize. Double-click or press Enter to reset layout."}
      className="pane-divider"
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        start.current = { x: event.clientX, size };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => drag(event, false)}
      onPointerUp={(event) => drag(event, true)}
      onLostPointerCapture={() => { start.current = null; }}
      onDoubleClick={() => resize(null, true)}
      onKeyDown={(event) => {
        if (event.key === "Enter") resize(null, true);
        else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          const delta = event.key === "ArrowLeft" ? -24 : 24;
          const next = constrain(size + direction * delta, side, max);
          if (next !== size) resize(next, true);
        } else return;
        event.preventDefault();
        event.stopPropagation();
      }}
    />
  );
}
