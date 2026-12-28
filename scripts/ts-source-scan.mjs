/**
 * Zero-dependency lexical and brace-balanced TypeScript scanner for Node 24+ / TS 7 repos.
 *
 * Handles single/double/template strings, comments, JSDoc blocks, top-level declarations,
 * Next.js route HTTP method exports, and Drizzle `sqliteTable(...)` definitions without
 * requiring TypeScript 5/6's legacy JS compiler API (`typescript@7.x` ships the native `tsc`).
 *
 * @see doc/subsystems/ci-and-governance.md
 */

const HTTP_METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);

/**
 * Tokenize comments, strings, braces/parens/brackets, identifiers, and punctuation with byte offsets.
 */
export function tokenizeTypeScript(source) {
  const tokens = [];
  const len = source.length;
  let i = 0;

  while (i < len) {
    const ch = source[i];
    const next = source[i + 1];

    // Whitespace
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Line comment
    if (ch === "/" && next === "/") {
      const start = i;
      i += 2;
      while (i < len && source[i] !== "\n") i++;
      tokens.push({ kind: "comment", jsdoc: false, start, end: i, value: source.slice(start, i) });
      continue;
    }

    // Block or JSDoc comment
    if (ch === "/" && next === "*") {
      const start = i;
      const isJsDoc = source[i + 2] === "*" && source[i + 3] !== "/";
      i += 2;
      while (i < len && !(source[i] === "*" && source[i + 1] === "/")) i++;
      i = Math.min(len, i + 2);
      tokens.push({ kind: "comment", jsdoc: isJsDoc, start, end: i, value: source.slice(start, i) });
      continue;
    }

    // Single or double quoted string
    if (ch === "'" || ch === '"') {
      const quote = ch;
      const start = i;
      i++;
      let raw = "";
      while (i < len && source[i] !== quote) {
        if (source[i] === "\\") {
          raw += source.slice(i, i + 2);
          i += 2;
        } else {
          raw += source[i];
          i++;
        }
      }
      i = Math.min(len, i + 1);
      tokens.push({ kind: "string", start, end: i, value: source.slice(start, i), text: raw });
      continue;
    }

    // Template literal (supports nested `${...}`)
    if (ch === "`") {
      const start = i;
      i++;
      while (i < len && source[i] !== "`") {
        if (source[i] === "\\") {
          i += 2;
        } else if (source[i] === "$" && source[i + 1] === "{") {
          i += 2;
          let depth = 1;
          while (i < len && depth > 0) {
            if (source[i] === "\\") {
              i += 2;
              continue;
            }
            if (source[i] === "'" || source[i] === '"' || source[i] === "`") {
              const q = source[i++];
              while (i < len && source[i] !== q) {
                if (source[i] === "\\") i += 2;
                else i++;
              }
              i++;
              continue;
            }
            if (source[i] === "{") depth++;
            else if (source[i] === "}") depth--;
            i++;
          }
        } else {
          i++;
        }
      }
      i = Math.min(len, i + 1);
      tokens.push({ kind: "template", start, end: i, value: source.slice(start, i) });
      continue;
    }

    // Regex literal heuristic (when preceded by operator/punctuation/keyword, not identifier/close-bracket)
    if (ch === "/") {
      const prev = findLastCodeToken(tokens);
      const canStartRegex =
        !prev ||
        (prev.kind === "punct" && !")]}".includes(prev.value)) ||
        (prev.kind === "ident" && ["return", "case", "throw", "typeof", "void", "in", "of"].includes(prev.value));
      if (canStartRegex) {
        const start = i;
        i++;
        let inClass = false;
        while (i < len) {
          if (source[i] === "\\") {
            i += 2;
            continue;
          }
          if (source[i] === "[") inClass = true;
          else if (source[i] === "]") inClass = false;
          else if (source[i] === "/" && !inClass) {
            i++;
            while (i < len && /[a-z]/i.test(source[i])) i++;
            break;
          } else if (source[i] === "\n") {
            break;
          }
          i++;
        }
        tokens.push({ kind: "regex", start, end: i, value: source.slice(start, i) });
        continue;
      }
    }

    // Identifier / keyword
    if (/[A-Za-z_$]/.test(ch)) {
      const start = i;
      i++;
      while (i < len && /[A-Za-z0-9_$]/.test(source[i])) i++;
      tokens.push({ kind: "ident", start, end: i, value: source.slice(start, i) });
      continue;
    }

    // Number
    if (/[0-9]/.test(ch)) {
      const start = i;
      i++;
      while (i < len && /[0-9._a-zA-Z]/.test(source[i])) i++;
      tokens.push({ kind: "number", start, end: i, value: source.slice(start, i) });
      continue;
    }

    // Punctuation
    tokens.push({ kind: "punct", start: i, end: i + 1, value: ch });
    i++;
  }

  return tokens;
}

function findLastCodeToken(tokens) {
  for (let idx = tokens.length - 1; idx >= 0; idx--) {
    if (tokens[idx].kind !== "comment") return tokens[idx];
  }
  return null;
}

/**
 * Extract top-level named declarations (interface, type, const/let/var, class, enum, function)
 * along with any immediately preceding JSDoc comment(s).
 */
export function extractTopLevelDeclarations(source) {
  const tokens = tokenizeTypeScript(source);
  const declarations = [];
  let depth = 0;
  let pendingJsDocs = [];

  for (let idx = 0; idx < tokens.length; idx++) {
    const tok = tokens[idx];

    if (tok.kind === "comment") {
      if (depth === 0 && tok.jsdoc) {
        // Reject file-header JSDoc if separated by a blank line from the declaration
        pendingJsDocs.push(tok);
      }
      continue;
    }

    if (tok.kind === "punct") {
      if ("{([".includes(tok.value)) depth++;
      else if ("})]".includes(tok.value)) depth = Math.max(0, depth - 1);
      if (depth === 0 && tok.value === ";") pendingJsDocs = [];
      continue;
    }

    if (depth !== 0 || tok.kind !== "ident") continue;

    // Look for top-level statement start
    const startIdx = idx;
    let cursor = idx;
    let exported = false;
    if (tokens[cursor]?.kind === "ident" && tokens[cursor].value === "export") {
      exported = true;
      cursor++;
      while (tokens[cursor]?.kind === "comment") cursor++;
      if (tokens[cursor]?.kind === "ident" && tokens[cursor].value === "default") {
        cursor++;
        while (tokens[cursor]?.kind === "comment") cursor++;
      }
    }
    if (tokens[cursor]?.kind === "ident" && tokens[cursor].value === "declare") {
      cursor++;
      while (tokens[cursor]?.kind === "comment") cursor++;
    }
    if (tokens[cursor]?.kind === "ident" && tokens[cursor].value === "async") {
      cursor++;
      while (tokens[cursor]?.kind === "comment") cursor++;
    }
    if (tokens[cursor]?.kind === "ident" && tokens[cursor].value === "abstract") {
      cursor++;
      while (tokens[cursor]?.kind === "comment") cursor++;
    }

    const kw = tokens[cursor];
    if (!kw || kw.kind !== "ident") {
      pendingJsDocs = [];
      continue;
    }

    const declKinds = new Set(["interface", "type", "const", "let", "var", "class", "enum", "function"]);
    if (!declKinds.has(kw.value)) {
      // Skip past this top-level statement (e.g., import ...)
      idx = advanceToStatementEnd(tokens, startIdx);
      pendingJsDocs = [];
      continue;
    }

    let nameCursor = cursor + 1;
    while (tokens[nameCursor]?.kind === "comment") nameCursor++;
    const nameTok = tokens[nameCursor];

    const endIdx = advanceToStatementEnd(tokens, startIdx, kw.value);
    const stmtStart = tokens[startIdx].start;
    const stmtEnd = tokens[endIdx].end;

    // Filter JSDocs immediately attached (no intervening blank line > 1 empty line before statement)
    const attachedJsDocs = pendingJsDocs.filter((doc) => {
      const between = source.slice(doc.end, stmtStart);
      return !/\n\s*\n/.test(between);
    });
    pendingJsDocs = [];

    if (nameTok && nameTok.kind === "ident") {
      let rawDecl = source.slice(stmtStart, stmtEnd);
      if (exported) {
        rawDecl = rawDecl.replace(/^export\s+(default\s+)?/, "");
      }
      declarations.push({
        name: nameTok.value,
        kind: kw.value,
        exported,
        jsDoc: attachedJsDocs.map((d) => d.value).join("\n"),
        declaration: rawDecl,
      });
    }

    idx = endIdx;
  }

  return declarations;
}

function advanceToStatementEnd(tokens, fromIdx, declKeyword = "") {
  const blockTerminated = new Set(["interface", "class", "enum", "function"]);
  let depth = 0;
  let sawTopBrace = false;

  for (let i = fromIdx; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.kind === "comment") continue;
    if (t.kind === "punct") {
      if ("{([".includes(t.value)) {
        if (depth === 0 && t.value === "{") sawTopBrace = true;
        depth++;
      } else if ("})]".includes(t.value)) {
        depth = Math.max(0, depth - 1);
        if (depth === 0 && sawTopBrace && t.value === "}" && blockTerminated.has(declKeyword)) {
          return i;
        }
      } else if (depth === 0 && t.value === ";") {
        return i;
      }
    }
  }
  return tokens.length - 1;
}

/**
 * Extract exported Next.js Route Handler HTTP methods (`GET`, `POST`, etc.),
 * supporting `export async function GET`, `export const POST = ...`,
 * `export const { GET, POST } = ...`, and `export { GET, POST }`.
 */
export function scanExportedHttpMethods(source) {
  const tokens = tokenizeTypeScript(source).filter((t) => t.kind !== "comment");
  const methods = new Set();
  let depth = 0;

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.kind === "punct") {
      if ("{([".includes(t.value)) depth++;
      else if ("})]".includes(t.value)) depth = Math.max(0, depth - 1);
      continue;
    }
    if (depth !== 0 || t.kind !== "ident" || t.value !== "export") continue;

    let c = i + 1;
    if (tokens[c]?.kind === "ident" && tokens[c].value === "async") c++;

    const kw = tokens[c];
    if (!kw) continue;

    if (kw.kind === "ident" && kw.value === "function") {
      const fnName = tokens[c + 1];
      if (fnName?.kind === "ident" && HTTP_METHODS.has(fnName.value)) {
        methods.add(fnName.value);
      }
    } else if (kw.kind === "ident" && (kw.value === "const" || kw.value === "let" || kw.value === "var")) {
      const target = tokens[c + 1];
      if (target?.kind === "ident" && HTTP_METHODS.has(target.value)) {
        methods.add(target.value);
      } else if (target?.kind === "punct" && target.value === "{") {
        let j = c + 2;
        while (j < tokens.length && !(tokens[j].kind === "punct" && tokens[j].value === "}")) {
          if (tokens[j].kind === "ident" && HTTP_METHODS.has(tokens[j].value)) {
            // Check aliasing `{ foo: GET }` vs `{ GET }`
            if (tokens[j - 1]?.value === ":" || tokens[j + 1]?.value !== ":") {
              methods.add(tokens[j].value);
            }
          }
          j++;
        }
      }
    } else if (kw.kind === "punct" && kw.value === "{") {
      let j = c + 1;
      while (j < tokens.length && !(tokens[j].kind === "punct" && tokens[j].value === "}")) {
        if (tokens[j].kind === "ident" && HTTP_METHODS.has(tokens[j].value)) {
          if (tokens[j + 1]?.value !== "as") methods.add(tokens[j].value);
        }
        j++;
      }
    }
  }

  return [...methods].sort();
}

/**
 * Extract Drizzle `sqliteTable("sql_table", { prop: text("sql_col")... })` tables and columns.
 */
export function scanDrizzleSqliteTables(source) {
  const tokens = tokenizeTypeScript(source).filter((t) => t.kind !== "comment");
  const tables = new Map();

  for (let i = 0; i < tokens.length; i++) {
    if (
      tokens[i].kind === "ident" &&
      tokens[i].value === "sqliteTable" &&
      tokens[i + 1]?.value === "(" &&
      tokens[i + 2]?.kind === "string" &&
      tokens[i + 3]?.value === "," &&
      tokens[i + 4]?.value === "{"
    ) {
      const tableName = tokens[i + 2].text;
      const cols = [];
      let objDepth = 1;
      let j = i + 5;

      while (j < tokens.length && objDepth > 0) {
        const tok = tokens[j];
        if (tok.kind === "punct") {
          if (tok.value === "{") objDepth++;
          else if (tok.value === "}") {
            objDepth--;
            if (objDepth === 0) break;
          }
        }
        // Top-level column property inside `{ colProp: colBuilder("sql_col_name", ...) }`
        if (
          objDepth === 1 &&
          tok.kind === "ident" &&
          tokens[j + 1]?.value === ":" &&
          tokens[j + 2]?.kind === "ident" &&
          tokens[j + 3]?.value === "(" &&
          tokens[j + 4]?.kind === "string"
        ) {
          cols.push(tokens[j + 4].text);
        }
        j++;
      }
      tables.set(tableName, cols);
      i = j;
    }
  }

  return tables;
}
