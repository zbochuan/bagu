import crypto from "node:crypto";

function sha256(text) {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

export function normalizeNewlines(text) {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

function normalizeSectionForHash(lines) {
  return lines
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .trim();
}

function isTableSeparatorLine(line) {
  const trimmed = line.trim();
  if (!trimmed.includes("|") || !trimmed.includes("-")) return false;
  const cells = trimmed
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function countTableCols(line) {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").length;
}

/**
 * Parse a Markdown file into structured sections (fence-aware).
 */
export function parseMarkdown(content) {
  const normalized = normalizeNewlines(content);
  const lines = normalized.split("\n");

  const sections = [];
  let current = null;
  let inFence = false;
  let fenceChar = "";
  let fenceLen = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!inFence) {
        inFence = true;
        fenceChar = marker[0];
        fenceLen = marker.length;
      } else if (marker[0] === fenceChar && marker.length >= fenceLen && fenceMatch[2].trim() === "") {
        inFence = false;
        fenceChar = "";
        fenceLen = 0;
      }
      if (current) current.lines.push(line);
      continue;
    }

    if (!inFence) {
      const headingMatch = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
      if (headingMatch) {
        current = {
          index: sections.length,
          level: headingMatch[1].length,
          heading: headingMatch[2].trim(),
          lineNo: i + 1,
          lines: [line],
        };
        sections.push(current);
        continue;
      }
    }

    if (current) {
      current.lines.push(line);
    } else if (line.trim() !== "") {
      // Content before the first heading is treated as preamble section (level 0)
      current = {
        index: sections.length,
        level: 0,
        heading: "(preamble)",
        lineNo: i + 1,
        lines: [line],
      };
      sections.push(current);
    }
  }

  for (const sec of sections) {
    sec.metrics = analyzeSectionMetrics(sec.lines);
    sec.sha256 = sha256(normalizeSectionForHash(sec.lines));
  }

  return {
    sha256: sha256(normalizeSectionForHash(lines)),
    sections,
    lines,
  };
}

function analyzeSectionMetrics(lines) {
  const codeBlocks = [];
  const tables = [];
  let bulletListItems = 0;
  let orderedListItems = 0;

  let inFence = false;
  let fenceChar = "";
  let fenceLen = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!inFence) {
        inFence = true;
        fenceChar = marker[0];
        fenceLen = marker.length;
        const lang = fenceMatch[2].trim().split(/\s+/)[0]?.toLowerCase() ?? "";
        codeBlocks.push({ lang });
      } else if (marker[0] === fenceChar && marker.length >= fenceLen && fenceMatch[2].trim() === "") {
        inFence = false;
        fenceChar = "";
        fenceLen = 0;
      }
      continue;
    }

    if (inFence) continue;

    // Detect pipe table starting at header line i with separator at i + 1
    if (i + 1 < lines.length && lines[i].includes("|") && isTableSeparatorLine(lines[i + 1])) {
      const cols = countTableCols(lines[i]);
      let rows = 0;
      let j = i + 2;
      while (j < lines.length && lines[j].trim() !== "" && lines[j].includes("|")) {
        rows++;
        j++;
      }
      tables.push({ cols, rows });
      i = j - 1;
      continue;
    }

    if (/^\s*[-*+]\s+/.test(line)) {
      bulletListItems++;
    } else if (/^\s*\d+\.\s+/.test(line)) {
      orderedListItems++;
    }
  }

  return {
    codeBlocks,
    tables,
    bulletListItems,
    orderedListItems,
  };
}
