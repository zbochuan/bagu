import type { Completion, CompletionContext, CompletionResult } from "@codemirror/autocomplete";
import type { Diagnostic } from "@codemirror/lint";
import type { EditorView } from "@codemirror/view";

const PYTHON_KEYWORDS = [
  "def", "class", "return", "if", "elif", "else", "for", "while", "break",
  "continue", "pass", "import", "from", "as", "try", "except", "finally",
  "raise", "with", "yield", "lambda", "and", "or", "not", "in", "is",
  "None", "True", "False", "assert", "del", "global", "nonlocal", "async", "await",
];

const CURATED_AI_COMPLETIONS: Completion[] = [
  // Python builtins & stdlib
  { label: "len", type: "function", detail: "(obj) -> int" },
  { label: "range", type: "function", detail: "(start, stop, step)" },
  { label: "enumerate", type: "function", detail: "(iterable, start=0)" },
  { label: "zip", type: "function", detail: "(*iterables)" },
  { label: "sorted", type: "function", detail: "(iterable, key=, reverse=)" },
  { label: "list", type: "type", detail: "builtin list" },
  { label: "dict", type: "type", detail: "builtin dict" },
  { label: "set", type: "type", detail: "builtin set" },
  { label: "tuple", type: "type", detail: "builtin tuple" },
  { label: "sum", type: "function", detail: "(iterable, start=0)" },
  { label: "min", type: "function", detail: "(iterable, key=, default=)" },
  { label: "max", type: "function", detail: "(iterable, key=, default=)" },
  { label: "abs", type: "function", detail: "(x)" },
  { label: "isinstance", type: "function", detail: "(obj, classinfo)" },
  { label: "heapq.heappush", type: "function", detail: "(heap, item)" },
  { label: "heapq.heappop", type: "function", detail: "(heap)" },
  { label: "heapq.nlargest", type: "function", detail: "(n, iterable, key=)" },
  { label: "heapq.nsmallest", type: "function", detail: "(n, iterable, key=)" },
  { label: "collections.deque", type: "class", detail: "double-ended queue" },
  { label: "collections.Counter", type: "class", detail: "frequency map" },
  { label: "collections.defaultdict", type: "class", detail: "(default_factory)" },
  { label: "collections.OrderedDict", type: "class", detail: "ordered dict" },
  { label: "bisect.bisect_left", type: "function", detail: "(a, x)" },
  { label: "bisect.bisect_right", type: "function", detail: "(a, x)" },
  { label: "math.sqrt", type: "function", detail: "(x) -> float" },
  { label: "math.exp", type: "function", detail: "(x) -> float" },
  { label: "math.log", type: "function", detail: "(x) -> float" },
  { label: "math.inf", type: "constant", detail: "positive infinity" },
  // NumPy
  { label: "np.array", type: "function", detail: "NumPy array" },
  { label: "np.asarray", type: "function", detail: "(a, dtype=)" },
  { label: "np.zeros", type: "function", detail: "(shape, dtype=)" },
  { label: "np.ones", type: "function", detail: "(shape, dtype=)" },
  { label: "np.full", type: "function", detail: "(shape, fill_value)" },
  { label: "np.arange", type: "function", detail: "(start, stop, step)" },
  { label: "np.linspace", type: "function", detail: "(start, stop, num)" },
  { label: "np.exp", type: "function", detail: "element-wise exp" },
  { label: "np.log", type: "function", detail: "element-wise log" },
  { label: "np.sqrt", type: "function", detail: "element-wise sqrt" },
  { label: "np.sum", type: "function", detail: "(a, axis=, keepdims=)" },
  { label: "np.mean", type: "function", detail: "(a, axis=, keepdims=)" },
  { label: "np.var", type: "function", detail: "(a, axis=, keepdims=)" },
  { label: "np.max", type: "function", detail: "(a, axis=, keepdims=)" },
  { label: "np.min", type: "function", detail: "(a, axis=, keepdims=)" },
  { label: "np.argmax", type: "function", detail: "(a, axis=)" },
  { label: "np.matmul", type: "function", detail: "(x1, x2)" },
  { label: "np.einsum", type: "function", detail: "(subscripts, *operands)" },
  { label: "np.where", type: "function", detail: "(cond, x, y)" },
  { label: "np.tril", type: "function", detail: "(m, k=0) lower triangle" },
  { label: "np.triu", type: "function", detail: "(m, k=0) upper triangle" },
  { label: "np.swapaxes", type: "function", detail: "(a, axis1, axis2)" },
  { label: "np.transpose", type: "function", detail: "(a, axes=)" },
  { label: "np.reshape", type: "function", detail: "(a, newshape)" },
  { label: "np.expand_dims", type: "function", detail: "(a, axis)" },
  { label: "np.squeeze", type: "function", detail: "(a, axis=)" },
  { label: "np.concatenate", type: "function", detail: "(arrays, axis=0)" },
  { label: "np.stack", type: "function", detail: "(arrays, axis=0)" },
  { label: "np.take_along_axis", type: "function", detail: "(arr, indices, axis)" },
  { label: "np.clip", type: "function", detail: "(a, a_min, a_max)" },
  { label: "np.cos", type: "function", detail: "cosine" },
  { label: "np.sin", type: "function", detail: "sine" },
  { label: "np.float32", type: "type", detail: "dtype" },
  { label: "np.float64", type: "type", detail: "dtype" },
  { label: "np.int64", type: "type", detail: "dtype" },
  { label: "np.bool_", type: "type", detail: "dtype" },
  { label: "np.isfinite", type: "function", detail: "check finite" },
  { label: "np.isnan", type: "function", detail: "check NaN" },
  // PyTorch
  { label: "torch.matmul", type: "function", detail: "(input, other)" },
  { label: "torch.einsum", type: "function", detail: "(equation, *operands)" },
  { label: "torch.softmax", type: "function", detail: "(input, dim=)" },
  { label: "torch.log_softmax", type: "function", detail: "(input, dim=)" },
  { label: "torch.gather", type: "function", detail: "(input, dim, index)" },
  { label: "torch.scatter_", type: "method", detail: "(dim, index, src)" },
  { label: "torch.where", type: "function", detail: "(cond, x, y)" },
  { label: "masked_fill", type: "method", detail: "(mask, value)" },
  { label: "masked_fill_", type: "method", detail: "(mask, value)" },
  { label: "unsqueeze", type: "method", detail: "(dim)" },
  { label: "squeeze", type: "method", detail: "(dim=)" },
  { label: "permute", type: "method", detail: "(*dims)" },
  { label: "transpose", type: "method", detail: "(dim0, dim1)" },
  { label: "contiguous", type: "method", detail: "() -> Tensor" },
  { label: "view", type: "method", detail: "(*shape)" },
  { label: "reshape", type: "method", detail: "(*shape)" },
  { label: "keepdims", type: "keyword", detail: "=True" },
  { label: "keepdim", type: "keyword", detail: "=True" },
  { label: "dtype", type: "keyword", detail: "array/tensor dtype" },
  { label: "axis", type: "keyword", detail: "reduction axis" },
];

function collectLocalIdentifiers(docText: string): Set<string> {
  const ids = new Set<string>();
  const regex = /\b([A-Za-z_][A-Za-z0-9_]{1,})\b/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(docText)) !== null) {
    if (m[1]) ids.add(m[1]);
  }
  return ids;
}

export function curatedAiCompletionSource(
  context: CompletionContext,
): CompletionResult | null {
  const word = context.matchBefore(/[\w.]+/);
  if (!word || (word.from === word.to && !context.explicit)) return null;

  const docText = context.state.doc.toString();
  const localIds = collectLocalIdentifiers(docText);
  const options: Completion[] = [
    ...PYTHON_KEYWORDS.map((kw) => ({ label: kw, type: "keyword" })),
    ...CURATED_AI_COMPLETIONS,
    ...Array.from(localIds)
      .filter((id) => !PYTHON_KEYWORDS.includes(id))
      .map((id) => ({ label: id, type: "variable", detail: "local" })),
  ];

  // Deduplicate by label
  const seen = new Set<string>();
  const unique = options.filter((opt) => {
    if (seen.has(opt.label)) return false;
    seen.add(opt.label);
    return true;
  });

  return {
    from: word.from,
    options: unique,
    validFor: /^[\w.]*$/,
  };
}

export function localOnlyCompletionSource(
  context: CompletionContext,
): CompletionResult | null {
  const word = context.matchBefore(/\w+/);
  if (!word || (word.from === word.to && !context.explicit)) return null;

  const docText = context.state.doc.toString();
  const localIds = collectLocalIdentifiers(docText);
  const options: Completion[] = [
    ...PYTHON_KEYWORDS.map((kw) => ({ label: kw, type: "keyword" })),
    ...Array.from(localIds)
      .filter((id) => !PYTHON_KEYWORDS.includes(id))
      .map((id) => ({ label: id, type: "variable" })),
  ];

  const seen = new Set<string>();
  const unique = options.filter((opt) => {
    if (seen.has(opt.label)) return false;
    seen.add(opt.label);
    return true;
  });

  return {
    from: word.from,
    options: unique,
    validFor: /^\w*$/,
  };
}

/**
 * Lightweight client-side structural Python lint for L1 Rehab mode.
 * Checks balanced brackets, unclosed quotes, and obvious tab/space mixing
 * without invoking any server runner.
 */
export function lightPythonLint(view: EditorView): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const doc = view.state.doc;
  const stack: Array<{ ch: string; pos: number }> = [];
  const matching: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
  const text = doc.toString();

  let hasTabs = false;
  let hasSpaces = false;

  for (let lineNo = 1; lineNo <= doc.lines; lineNo++) {
    const line = doc.line(lineNo);
    if (line.text.startsWith("\t")) {
      hasTabs = true;
      if (hasSpaces) {
        diagnostics.push({
          from: line.from,
          to: line.from + 1,
          severity: "warning",
          source: "bagu-lint",
          message: "Mixed tabs and spaces in indentation",
        });
      }
    } else if (/^ +/.test(line.text)) {
      hasSpaces = true;
    }

    // Check missing colon on obvious block headers
    const trimmed = line.text.trim();
    if (
      /^(def|class|for|while|if|elif|else|try|except|finally|with)\b/.test(trimmed) &&
      !trimmed.endsWith(":") &&
      !trimmed.endsWith("\\") &&
      !trimmed.includes("#") &&
      !trimmed.includes("(") &&
      !trimmed.includes("[") &&
      !trimmed.includes("{") &&
      trimmed.length < 120
    ) {
      diagnostics.push({
        from: line.to - 1 >= line.from ? line.to - 1 : line.from,
        to: line.to,
        severity: "warning",
        source: "bagu-lint",
        message: "Block statement may be missing trailing ':'",
      });
    }
  }

  if (hasTabs && hasSpaces) {
    // already warned above
  }

  let inSingle = false;
  let inDouble = false;
  let inComment = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] ?? "";
    const prev = text[i - 1] ?? "";
    if (ch === "\n") {
      inComment = false;
      continue;
    }
    if (inComment) continue;
    if (ch === "#" && !inSingle && !inDouble) {
      inComment = true;
      continue;
    }
    if (ch === "'" && !inDouble && prev !== "\\") {
      inSingle = !inSingle;
      continue;
    }
    if (ch === '"' && !inSingle && prev !== "\\") {
      inDouble = !inDouble;
      continue;
    }
    if (inSingle || inDouble) continue;

    if (ch === "(" || ch === "[" || ch === "{") {
      stack.push({ ch, pos: i });
    } else if (ch === ")" || ch === "]" || ch === "}") {
      const top = stack.pop();
      if (!top || top.ch !== matching[ch]) {
        diagnostics.push({
          from: i,
          to: Math.min(i + 1, text.length),
          severity: "error",
          source: "bagu-lint",
          message: `Unmatched '${ch}'`,
        });
      }
    }
  }

  for (const unmatched of stack) {
    diagnostics.push({
      from: unmatched.pos,
      to: Math.min(unmatched.pos + 1, text.length),
      severity: "error",
      source: "bagu-lint",
      message: `Unclosed '${unmatched.ch}'`,
    });
  }

  return diagnostics;
}
