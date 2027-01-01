"use client";
// @see doc/subsystems/web-arenas.md

import React, { useEffect, useRef, useState } from "react";
import { Compartment, EditorState, Prec, type Extension } from "@codemirror/state";
import {
  EditorView,
  drawSelection,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import {
  bracketMatching,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
  HighlightStyle,
} from "@codemirror/language";
import { python } from "@codemirror/lang-python";
import { autocompletion, closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { lintGutter, linter } from "@codemirror/lint";
import { tags } from "@lezer/highlight";
import { vim, getCM } from "@replit/codemirror-vim";
import type { AssistLevel } from "@/core/contracts";
import {
  curatedAiCompletionSource,
  lightPythonLint,
  localOnlyCompletionSource,
} from "./python-completions";

const geekDarkHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: "#c084fc" },
  { tag: [tags.name, tags.deleted, tags.character, tags.macroName], color: "#f4f4f5" },
  { tag: [tags.function(tags.variableName), tags.labelName], color: "#818cf8" },
  { tag: [tags.color, tags.constant(tags.name), tags.standard(tags.name)], color: "#22d3ee" },
  { tag: [tags.definition(tags.name), tags.separator], color: "#e4e4e7" },
  { tag: [tags.typeName, tags.className, tags.number, tags.changed, tags.annotation], color: "#fbbf24" },
  { tag: [tags.operator, tags.operatorKeyword, tags.url, tags.escape, tags.regexp], color: "#38bdf8" },
  { tag: [tags.meta, tags.comment], color: "#71717a", fontStyle: "italic" },
  { tag: tags.string, color: "#34d399" },
  { tag: tags.bool, color: "#f472b6" },
  { tag: tags.invalid, color: "#ef4444" },
]);

const geekDarkTheme = EditorView.theme(
  {
    "&": {
      backgroundColor: "#0d0d10",
      color: "#f4f4f5",
      height: "100%",
    },
    ".cm-scroller": {
      overflow: "auto",
      fontFamily: "var(--font-mono)",
    },
    ".cm-content": {
      caretColor: "#818cf8",
      padding: "12px 0",
    },
    ".cm-cursor, .cm-dropCursor": {
      borderLeftColor: "#818cf8",
    },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": {
      backgroundColor: "rgba(99, 102, 241, 0.28)",
    },
  },
  { dark: true },
);

function buildAutocompleteExtension(level: AssistLevel): Extension {
  if (level === "L1") {
    return autocompletion({
      override: [curatedAiCompletionSource],
      activateOnTyping: true,
      maxRenderedOptions: 14,
    });
  }
  if (level === "L2") {
    return autocompletion({
      override: [localOnlyCompletionSource],
      activateOnTyping: true,
      maxRenderedOptions: 10,
    });
  }
  // L3 Bare: NO autocomplete
  return [];
}

function buildLintExtension(level: AssistLevel): Extension {
  if (level === "L1") {
    return [lintGutter(), linter(lightPythonLint, { delay: 350 })];
  }
  // L2 & L3: no inline lint hints
  return [];
}

function buildCloseBracketsExtension(level: AssistLevel): Extension {
  if (level === "L3") return [];
  return [closeBrackets(), keymap.of(closeBracketsKeymap)];
}

export interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  assistLevel: AssistLevel;
  vimEnabled: boolean;
  readOnly?: boolean;
  onRun?: () => void;
  onVimModeChange?: (mode: string) => void;
  className?: string;
}

export function CodeEditor({
  value,
  onChange,
  assistLevel,
  vimEnabled,
  readOnly = false,
  onRun,
  onVimModeChange,
  className = "",
}: CodeEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);

  // Hot-swap Compartments — preserve full Vim state (mode, registers, cursor, undo)
  const assistCompRef = useRef(new Compartment());
  const lintCompRef = useRef(new Compartment());
  const bracketsCompRef = useRef(new Compartment());
  const vimCompRef = useRef(new Compartment());
  const readOnlyCompRef = useRef(new Compartment());

  const onChangeRef = useRef(onChange);
  const onRunRef = useRef(onRun);
  const onVimModeChangeRef = useRef(onVimModeChange);
  const lastExternalValueRef = useRef(value);
  const [vimMode, setVimMode] = useState<string>(vimEnabled ? "NORMAL" : "STD");

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);
  useEffect(() => {
    onRunRef.current = onRun;
  }, [onRun]);
  useEffect(() => {
    onVimModeChangeRef.current = onVimModeChange;
  }, [onVimModeChange]);

  // Mount CodeMirror EditorView ONCE
  useEffect(() => {
    if (!containerRef.current) return;

    const runKeymap = Prec.highest(
      keymap.of([
        {
          key: "Mod-Enter",
          run: () => {
            onRunRef.current?.();
            return true;
          },
        },
      ]),
    );

    const updateListener = EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        const nextDoc = update.state.doc.toString();
        lastExternalValueRef.current = nextDoc;
        onChangeRef.current(nextDoc);
      }
      // Track live Vim mode without touching state unnecessarily
      try {
        const cm = getCM(update.view);
        if (cm?.state?.vim) {
          const v = cm.state.vim;
          const nextMode = v.visualBlock
            ? "V-BLOCK"
            : v.visualLine
              ? "V-LINE"
              : v.visualMode
                ? "VISUAL"
                : v.insertMode
                  ? "INSERT"
                  : v.exMode
                    ? "COMMAND"
                    : "NORMAL";
          setVimMode((prev) => {
            if (prev !== nextMode) {
              onVimModeChangeRef.current?.(nextMode);
            }
            return nextMode;
          });
        }
      } catch {
        // ignore when vim compartment disabled
      }
    });

    const state = EditorState.create({
      doc: value,
      extensions: [
        vimCompRef.current.of(vimEnabled ? vim() : []),
        runKeymap,
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        drawSelection(),
        bracketMatching(),
        indentOnInput(),
        indentUnit.of("    "),
        EditorState.tabSize.of(4),
        python(),
        syntaxHighlighting(geekDarkHighlight),
        geekDarkTheme,
        assistCompRef.current.of(buildAutocompleteExtension(assistLevel)),
        lintCompRef.current.of(buildLintExtension(assistLevel)),
        bracketsCompRef.current.of(buildCloseBracketsExtension(assistLevel)),
        readOnlyCompRef.current.of(EditorState.readOnly.of(readOnly)),
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        updateListener,
      ],
    });

    const view = new EditorView({
      state,
      parent: containerRef.current,
    });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Intentionally mount once; all option changes go through Compartments!
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reconfigure Assistance Level via Compartments (preserves Vim mode, registers, cursor)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: [
        assistCompRef.current.reconfigure(buildAutocompleteExtension(assistLevel)),
        lintCompRef.current.reconfigure(buildLintExtension(assistLevel)),
        bracketsCompRef.current.reconfigure(buildCloseBracketsExtension(assistLevel)),
      ],
    });
  }, [assistLevel]);

  // Reconfigure Vim toggle via Compartment
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: vimCompRef.current.reconfigure(vimEnabled ? vim() : []),
    });
    setVimMode(vimEnabled ? "NORMAL" : "STD");
  }, [vimEnabled]);

  // Reconfigure readOnly via Compartment
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: readOnlyCompRef.current.reconfigure(EditorState.readOnly.of(readOnly)),
    });
  }, [readOnly]);

  // Sync genuinely external doc resets (e.g. loading a different session/reset)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    if (value !== lastExternalValueRef.current) {
      const current = view.state.doc.toString();
      if (value !== current) {
        view.dispatch({
          changes: { from: 0, to: current.length, insert: value },
        });
      }
      lastExternalValueRef.current = value;
    }
  }, [value]);

  return (
    <div
      className={`relative flex flex-col overflow-hidden bg-[#0d0d10] ${className}`}
      data-assist-level={assistLevel}
      data-vim-enabled={vimEnabled ? "true" : "false"}
      data-vim-mode={vimMode}
      data-read-only={readOnly}
    >
      <div ref={containerRef} className="min-h-0 flex-1 overflow-hidden" />
      <div className="flex min-h-6 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-0.5 border-t border-border-subtle bg-surface px-3 py-1 font-mono text-xs text-fg-muted">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 min-w-0">
          <span
            className={`font-semibold tracking-wider whitespace-nowrap ${
              vimEnabled
                ? vimMode === "INSERT"
                  ? "text-pass"
                  : vimMode.startsWith("V")
                    ? "text-warn"
                    : "text-accent-hover"
                : "text-fg-secondary"
            }`}
          >
            {vimEnabled ? `-- ${vimMode} --` : "STANDARD"}
          </span>
          <span className="whitespace-nowrap shrink-0">Python 3.12</span>
          <span className="text-fg-muted">
            {assistLevel === "L1"
              ? "L1 · Full Hints (curated + lint)"
              : assistLevel === "L2"
                ? "L2 · OA Mode (local ids)"
                : "L3 · Whiteboard (highlight only)"}
          </span>
        </div>
        {readOnly ? (
          <span className="text-warn">Read-only</span>
        ) : onRun && (
          <span className="whitespace-nowrap">
            <span className="kbd mr-1">Ctrl/⌘ ↵</span>Run
          </span>
        )}
      </div>
    </div>
  );
}
