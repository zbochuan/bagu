"use client";

import React from "react";
import {
  extractDisplayMathBlock,
  renderMathToHtml,
  tokenizeInline,
} from "./markdown-math";

function renderInline(text: string): React.ReactNode[] {
  const tokens = tokenizeInline(text);
  return tokens.map((token, idx) => {
    switch (token.type) {
      case "code":
        return (
          <code
            key={idx}
            className="rounded bg-elevated border border-border-subtle px-1.5 py-0.5 font-mono text-[0.85em] text-accent-cyan"
          >
            {token.value}
          </code>
        );
      case "math":
        return (
          <span
            key={idx}
            className="inline-block align-baseline px-0.5"
            dangerouslySetInnerHTML={{ __html: renderMathToHtml(token.value, false) }}
          />
        );
      case "bold":
        return (
          <strong key={idx} className="font-semibold text-fg-primary">
            {renderInline(token.value)}
          </strong>
        );
      case "italic":
        return (
          <em key={idx} className="italic text-fg-primary/90">
            {renderInline(token.value)}
          </em>
        );
      case "text":
      default:
        return token.value;
    }
  });
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

export function MarkdownView({
  content,
  className = "",
}: {
  content: string;
  className?: string;
}) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";

    // Fenced code block
    if (line.trimStart().startsWith("```")) {
      const lang = line.trimStart().slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !(lines[i] ?? "").trimStart().startsWith("```")) {
        codeLines.push(lines[i] ?? "");
        i++;
      }
      i++; // consume closing fence
      blocks.push(
        <div
          key={key++}
          className="my-3 overflow-hidden rounded-lg border border-border-subtle bg-[#0d0d10]"
        >
          {lang ? (
            <div className="border-b border-border-subtle bg-elevated/60 px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-fg-muted">
              {lang}
            </div>
          ) : null}
          <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-fg-primary">
            <code>{codeLines.join("\n")}</code>
          </pre>
        </div>,
      );
      continue;
    }

    // Display math block ($$ ... $$)
    const displayMath = extractDisplayMathBlock(lines, i);
    if (displayMath) {
      blocks.push(
        <div
          key={key++}
          className="my-2 overflow-x-auto"
          dangerouslySetInnerHTML={{
            __html: renderMathToHtml(displayMath.tex, true),
          }}
        />,
      );
      i = displayMath.nextIndex;
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      blocks.push(<hr key={key++} className="my-4 border-border-subtle" />);
      i++;
      continue;
    }

    // Heading
    const headingMatch = /^(#{1,4})\s+(.*)$/.exec(line);
    if (headingMatch) {
      const level = headingMatch[1]?.length ?? 1;
      const text = headingMatch[2] ?? "";
      if (level === 1) {
        blocks.push(
          <h1
            key={key++}
            className="mt-4 mb-2 text-lg font-semibold tracking-tight text-fg-primary first:mt-0"
          >
            {renderInline(text)}
          </h1>,
        );
      } else if (level === 2) {
        blocks.push(
          <h2
            key={key++}
            className="mt-4 mb-2 text-sm font-semibold uppercase tracking-wider text-fg-primary border-b border-border-subtle pb-1 first:mt-0"
          >
            {renderInline(text)}
          </h2>,
        );
      } else if (level === 3) {
        blocks.push(
          <h3
            key={key++}
            className="mt-3 mb-1.5 text-sm font-semibold text-fg-primary first:mt-0"
          >
            {renderInline(text)}
          </h3>,
        );
      } else {
        blocks.push(
          <h4
            key={key++}
            className="mt-3 mb-1 text-xs font-semibold uppercase tracking-wider text-fg-secondary"
          >
            {renderInline(text)}
          </h4>,
        );
      }
      i++;
      continue;
    }

    // Table
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:|-]+\|[\s:|-]+\|?\s*$/.test(lines[i + 1] ?? "")
    ) {
      const header = parseTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && (lines[i] ?? "").includes("|") && (lines[i] ?? "").trim()) {
        rows.push(parseTableRow(lines[i] ?? ""));
        i++;
      }
      blocks.push(
        <div
          key={key++}
          className="my-3 overflow-x-auto rounded-lg border border-border-subtle"
        >
          <table className="w-full border-collapse text-left text-xs">
            <thead className="bg-elevated/80 text-fg-secondary">
              <tr>
                {header.map((cell, ci) => (
                  <th
                    key={ci}
                    className="border-b border-border-subtle px-3 py-2 font-medium"
                  >
                    {renderInline(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {rows.map((row, ri) => (
                <tr key={ri} className="hover:bg-hover/40">
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-3 py-2 text-fg-primary/90">
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Blockquote
    if (line.trimStart().startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i] ?? "").trimStart().startsWith(">")) {
        quoteLines.push((lines[i] ?? "").trimStart().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push(
        <blockquote
          key={key++}
          className="my-3 border-l-2 border-accent/60 bg-elevated/40 px-3 py-2 text-sm text-fg-secondary"
        >
          {quoteLines.map((ql, idx) => (
            <p key={idx} className={idx > 0 ? "mt-1" : ""}>
              {renderInline(ql)}
            </p>
          ))}
        </blockquote>,
      );
      continue;
    }

    // Unordered list
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i] ?? "")) {
        items.push((lines[i] ?? "").replace(/^\s*[-*]\s+/, ""));
        i++;
      }
      blocks.push(
        <ul key={key++} className="my-2 list-disc space-y-1 pl-5 text-sm text-fg-secondary">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i] ?? "")) {
        items.push((lines[i] ?? "").replace(/^\s*\d+\.\s+/, ""));
        i++;
      }
      blocks.push(
        <ol key={key++} className="my-2 list-decimal space-y-1 pl-5 text-sm text-fg-secondary">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    // Paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      (lines[i] ?? "").trim() &&
      !(lines[i] ?? "").trimStart().startsWith("```") &&
      !extractDisplayMathBlock(lines, i) &&
      !/^#{1,4}\s+/.test(lines[i] ?? "") &&
      !(lines[i] ?? "").trimStart().startsWith(">") &&
      !/^\s*[-*]\s+/.test(lines[i] ?? "") &&
      !/^\s*\d+\.\s+/.test(lines[i] ?? "")
    ) {
      paraLines.push(lines[i] ?? "");
      i++;
    }
    blocks.push(
      <p key={key++} className="my-2 text-sm leading-relaxed text-fg-secondary">
        {renderInline(paraLines.join(" "))}
      </p>,
    );
  }

  return <div className={`space-y-1 ${className}`}>{blocks}</div>;
}
