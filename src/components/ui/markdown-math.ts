import katex from "katex";

export type InlineToken =
  | { type: "text"; value: string }
  | { type: "code"; value: string }
  | { type: "math"; value: string }
  | { type: "bold"; value: string }
  | { type: "italic"; value: string };

export function renderMathToHtml(tex: string, displayMode: boolean): string {
  return katex.renderToString(tex.trim(), {
    displayMode,
    throwOnError: false,
    strict: "ignore",
    trust: false,
  });
}

function isWhitespace(ch: string | undefined): boolean {
  return ch === undefined || /\s/.test(ch);
}

function isDigit(ch: string | undefined): boolean {
  return ch !== undefined && ch >= "0" && ch <= "9";
}

function findInlineMathClose(text: string, openIndex: number): number {
  const afterOpen = text[openIndex + 1];
  // Inline math must not open with whitespace or another '$' (display math)
  if (isWhitespace(afterOpen) || afterOpen === "$") return -1;

  for (let i = openIndex + 1; i < text.length; i++) {
    const ch = text[i];
    // Inline math must not span lines or cross inline code backticks
    if (ch === "\n" || ch === "`") return -1;
    if (ch === "\\" && i + 1 < text.length) {
      i++;
      continue;
    }
    if (ch === "$") {
      // Closing '$' must not be preceded by whitespace and must not be followed by '$' or a digit (e.g. $5-$10)
      const prev = text[i - 1];
      const next = text[i + 1];
      if (!isWhitespace(prev) && next !== "$" && !isDigit(next)) {
        const inner = text.slice(openIndex + 1, i);
        // Reject bare currency-like amounts such as "$10-$20" or comma-separated amounts
        if (/^\d[\d.,]*$/.test(inner) && !/[a-zA-Z\\]/.test(text.slice(openIndex - 2, openIndex))) {
          const prevBeforeOpen = text[openIndex - 1];
          const isSingleDigit = inner.length === 1;
          const afterWord =
            prevBeforeOpen !== undefined && /[a-zA-Z0-9\u4e00-\u9fff(=]/.test(prevBeforeOpen);
          if (!isSingleDigit || (afterWord && next === undefined)) {
            return -1;
          }
          if (inner.length > 1) return -1;
        }
        return i;
      }
      return -1;
    }
  }
  return -1;
}

export function tokenizeInline(text: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let buffer = "";
  let i = 0;

  const flushText = () => {
    if (buffer) {
      tokens.push({ type: "text", value: buffer });
      buffer = "";
    }
  };

  while (i < text.length) {
    const ch = text[i]!;

    // Escaped dollar sign -> literal '$'
    if (ch === "\\" && text[i + 1] === "$") {
      buffer += "$";
      i += 2;
      continue;
    }

    // Inline code span: isolate everything inside backticks (including '$' and '*')
    if (ch === "`") {
      const closeIdx = text.indexOf("`", i + 1);
      if (closeIdx !== -1 && closeIdx > i + 1) {
        flushText();
        tokens.push({ type: "code", value: text.slice(i + 1, closeIdx) });
        i = closeIdx + 1;
        continue;
      }
    }

    // Inline math: $...$ (not $$, not preceded by '\' or '$', not followed by whitespace)
    if (ch === "$" && text[i + 1] !== "$" && text[i - 1] !== "$") {
      // Avoid matching currency or shell vars glued after a digit like 5$x$
      const prev = text[i - 1];
      if (!isDigit(prev)) {
        const closeIdx = findInlineMathClose(text, i);
        if (closeIdx !== -1) {
          flushText();
          tokens.push({ type: "math", value: text.slice(i + 1, closeIdx) });
          i = closeIdx + 1;
          continue;
        }
      }
    }

    // Bold: **...**
    if (ch === "*" && text[i + 1] === "*") {
      const closeIdx = text.indexOf("**", i + 2);
      if (closeIdx !== -1 && closeIdx > i + 2) {
        flushText();
        tokens.push({ type: "bold", value: text.slice(i + 2, closeIdx) });
        i = closeIdx + 2;
        continue;
      }
    }

    // Italic: *...*
    if (ch === "*" && text[i + 1] !== "*") {
      const closeIdx = text.indexOf("*", i + 1);
      if (closeIdx !== -1 && closeIdx > i + 1 && !isWhitespace(text[i + 1])) {
        flushText();
        tokens.push({ type: "italic", value: text.slice(i + 1, closeIdx) });
        i = closeIdx + 1;
        continue;
      }
    }

    buffer += ch;
    i++;
  }

  flushText();
  return tokens;
}

export function extractDisplayMathBlock(
  lines: string[],
  startIndex: number,
): { tex: string; nextIndex: number } | null {
  const first = (lines[startIndex] ?? "").trim();
  if (!first.startsWith("$$")) return null;

  // Single-line display math: $$ ... $$
  if (first.length >= 4 && first.endsWith("$$")) {
    return {
      tex: first.slice(2, -2).trim(),
      nextIndex: startIndex + 1,
    };
  }

  // Multi-line display math block
  const mathLines: string[] = [];
  const afterOpen = first.slice(2);
  if (afterOpen.trim()) {
    mathLines.push(afterOpen);
  }

  let i = startIndex + 1;
  while (i < lines.length) {
    const trimmed = (lines[i] ?? "").trim();
    if (trimmed.endsWith("$$")) {
      const beforeClose = trimmed.slice(0, -2);
      if (beforeClose.trim()) {
        mathLines.push(beforeClose);
      }
      return {
        tex: mathLines.join("\n").trim(),
        nextIndex: i + 1,
      };
    }
    mathLines.push(lines[i] ?? "");
    i++;
  }

  // Unclosed $$ block: fall back to literal paragraph
  return null;
}
