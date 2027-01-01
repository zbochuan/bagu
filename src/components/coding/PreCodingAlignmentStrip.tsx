"use client";

import React, { useEffect, useState } from "react";
import { ChevronDown, ChevronRight, Compass } from "lucide-react";
import type { CardFixture, CardType } from "@/core/contracts";
import { useLocale } from "@/components/lib/i18n";
import {
  EMPTY_ALIGNMENT,
  hasAlignmentContent,
  readAlignment,
  writeAlignment,
  type PreCodingAlignment,
} from "./editor-preferences";

export type AlignmentVariant = "algorithm" | "tensor";

const TENSOR_DOMAINS = new Set(["ai_coding", "transformers", "inference", "training"]);
const TENSOR_COMPARATORS = new Set([
  "tensor_allclose",
  "softmax_properties",
  "attention_properties",
]);

function containsTensorSpec(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some((item) => containsTensorSpec(item));
  const record = value as Record<string, unknown>;
  if (record.__bagu_tensor__ === true) return true;
  return Object.values(record).some((item) => containsTensorSpec(item));
}

export function resolveAlignmentVariant(params: {
  cardType?: CardType;
  domain?: string;
  fixtures?: ReadonlyArray<CardFixture>;
}): AlignmentVariant {
  if (params.cardType === "ai_coding") return "tensor";
  if (params.domain && TENSOR_DOMAINS.has(params.domain)) return "tensor";
  if (params.fixtures) {
    for (const fixture of params.fixtures) {
      if (fixture.is_hidden) continue;
      if (TENSOR_COMPARATORS.has(fixture.comparator_id)) return "tensor";
      if (fixture.input_backend === "numpy" || fixture.input_backend === "torch") {
        return "tensor";
      }
      if (containsTensorSpec(fixture.args) || containsTensorSpec(fixture.kwargs)) {
        return "tensor";
      }
    }
  }
  return "algorithm";
}

export interface PreCodingAlignmentStripProps {
  sessionId: string;
  cardType?: CardType;
  domain?: string;
  fixtures?: ReadonlyArray<CardFixture>;
  readOnly?: boolean;
  defaultOpen?: boolean;
  learning?: boolean;
}

export function PreCodingAlignmentStrip({
  sessionId, cardType, domain, fixtures,
  readOnly = false, defaultOpen = false, learning = false,
}: PreCodingAlignmentStripProps) {
  const zh = useLocale().locale === "zh";
  const [open, setOpen] = useState(defaultOpen);
  const [alignment, setAlignment] = useState<PreCodingAlignment>(EMPTY_ALIGNMENT);
  useEffect(() => {
    setAlignment(readAlignment(sessionId));
  }, [sessionId]);

  function update(next: PreCodingAlignment) {
    setAlignment(next);
    writeAlignment(sessionId, next);
  }

  const filled = hasAlignmentContent(alignment);
  const tensor = React.useMemo(
    () => resolveAlignmentVariant({ cardType, domain, fixtures }) === "tensor",
    [cardType, domain, fixtures],
  );
  const fields: Array<[keyof PreCodingAlignment, string, string]> = [
    [
      "shapeChain",
      tensor
        ? (zh ? "张量维度变化" : "Tensor Shapes")
        : (zh ? "核心思路 / 数据结构" : "Approach / Data Structure"),
      tensor
        ? (learning ? "(B,M,K) @ (B,K,N) → (B,M,N)" : zh ? "各步的输入和输出维度" : "Input and output shapes at each step")
        : (zh ? "你会如何组织数据？" : "How will you organize the data?"),
    ],
    ["timeComplexity", zh ? "时间复杂度" : "Time", zh ? "运行量如何增长？" : "How does work scale?"],
    ["spaceComplexity", zh ? "空间复杂度" : "Space", zh ? "额外占用多少内存？" : "Extra memory needed?"],
    [
      "edgeCases",
      tensor ? (zh ? "边界与数值稳定性" : "Edge Cases / Numerical Stability") : (zh ? "边界情况" : "Edge Cases"),
      zh ? "什么输入可能让方案失效？" : "Which inputs could break your approach?",
    ],
  ];
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <div className="border-b border-border-subtle bg-surface/80">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-1.5 px-3 py-2 text-left text-xs text-fg-secondary hover:bg-hover/60 hover:text-fg-primary"
      >
        <Chevron size={14} className="shrink-0 text-fg-muted" />
        <Compass size={14} className="shrink-0 text-accent-cyan" />
        <span className="font-medium whitespace-nowrap">{zh ? "编码前思路（可选）" : "Plan Before Coding (optional)"}</span>
        {filled ? (
          <span className="truncate text-accent-cyan">{fields.map(([key]) => alignment[key].trim()).filter(Boolean).join(" · ")}</span>
        ) : null}
      </button>
      {open && (
        <div className="grid grid-cols-2 gap-2 border-t border-border-subtle/70 bg-canvas/70 px-3 py-2 text-xs @2xl:grid-cols-4">
          <div className="col-span-full flex items-center justify-between gap-2 text-fg-muted">
            <span>{zh ? "个人草稿仅保存在本机，不计入评分。" : "Private notes saved on this device, not graded."}</span>
            {filled && !readOnly && (
              <button
                type="button"
                onClick={() => update(EMPTY_ALIGNMENT)}
                className="shrink-0 rounded border border-border-subtle px-2 py-0.5 hover:text-fg-primary"
              >
                {zh ? "清空" : "Clear"}
              </button>
            )}
          </div>
          {fields.map(([key, label, placeholder]) => (
            <label
              key={key}
              className={key === "shapeChain" ? "col-span-2" : key === "edgeCases" ? "col-span-full" : ""}
            >
              <span className="text-fg-secondary">{label}</span>
              <input
                type="text"
                disabled={readOnly}
                value={alignment[key]}
                onChange={(event) => update({ ...alignment, [key]: event.target.value })}
                placeholder={placeholder}
                className="mt-1 w-full rounded border border-border-subtle bg-surface px-2 py-1 text-fg-primary placeholder:text-fg-muted focus:border-accent-cyan focus:outline-none disabled:opacity-60"
              />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
