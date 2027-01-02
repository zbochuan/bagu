// @see doc/subsystems/web-arenas.md
import { useRef } from "react";
import { Search, X } from "lucide-react";
import { useLocale } from "@/components/lib/i18n";

interface Props {
  query: string;
  onChange: (query: string) => void;
}

export function CramSearch({ query, onChange }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const zh = useLocale().locale === "zh";
  const label = zh ? "筛选题目、技能和笔记" : "Filter cards, skills, notes";
  const clear = zh ? "清空搜索" : "Clear search";

  return (
    <div className="relative flex-1 min-w-[200px] max-w-sm">
      <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-fg-muted" />
      <input
        ref={input}
        type="text"
        aria-label={label}
        value={query}
        onChange={(e) => onChange(e.target.value)}
        placeholder={label + (zh ? "…" : "...")}
        className="w-full rounded-md border border-border-subtle bg-canvas px-8 py-1.5 text-xs text-fg-primary placeholder:text-fg-muted focus:border-accent-focus"
      />
      {query && (
        <button
          type="button"
          title={clear}
          aria-label={clear}
          className="absolute inset-y-0 right-0 grid w-8 place-items-center rounded-md text-fg-secondary hover:bg-hover hover:text-fg-primary"
          onClick={() => {
            onChange("");
            input.current?.focus();
          }}
        >
          <X aria-hidden="true" size={15} />
        </button>
      )}
    </div>
  );
}
