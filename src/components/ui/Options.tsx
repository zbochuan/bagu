"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Ellipsis } from "lucide-react";

export function Options({
  label,
  children,
  trigger,
}: {
  label: string;
  children: ReactNode;
  trigger?: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const el = ref.current!;
    function close(e: Event) {
      if (el.open && !el.contains(e.target as Node)) el.open = false;
    }
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
    };
  }, [open]);
  return (
    <details
      ref={ref}
      className="options"
      onToggle={(e) => setOpen(e.currentTarget.open)}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.currentTarget.open = false;
          e.currentTarget.querySelector("summary")?.focus();
        }
      }}
    >
      <summary
        aria-label={label}
        title={label}
        onClick={(e) => {
          const el = e.currentTarget;
          el.parentElement!.classList.toggle(
            "above",
            el.getBoundingClientRect().bottom > window.innerHeight - 220,
          );
        }}
      >
        {trigger ?? <Ellipsis size={18} />}
      </summary>
      <div
        className="option-sheet"
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("button,a")) {
            ref.current!.open = false;
            ref.current!.querySelector("summary")?.focus();
          }
        }}
      >
        {children}
      </div>
    </details>
  );
}
