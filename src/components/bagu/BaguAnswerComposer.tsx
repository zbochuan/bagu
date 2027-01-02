"use client";
// @see doc/subsystems/web-arenas.md

import React, { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlignLeft,
  Clock,
  Flag,
  Lightbulb,
  ListChecks,
  Loader2,
  Mic,
  MicOff,
  Send,
  ShieldCheck,
} from "lucide-react";
import type { HintTier } from "@/core/contracts";
import { useLocale } from "@/components/lib/i18n";
import {
  BULLET_SCHEMA_SLOTS,
  EMPTY_BULLET_SCHEMA,
  GOLDEN_WINDOW_SECONDS,
  computeTurnPacing,
  convertFreeformToBulletSchema,
  countFilledSchemaSlots,
  parseBulletSchema,
  serializeBulletSchema,
  type BaguComposerMode,
  type BulletSchemaSlotKey,
  type BulletSchemaSlots,
} from "./composer-helpers";
import {
  LOCAL_FIRST_VOICE_NOTICE,
  appendDictatedTranscript,
} from "./speech-helpers";
import { useVoiceDictation } from "./useVoiceDictation";

export interface BaguAnswerComposerProps {
  answer: string;
  turnKey: string;
  isPaused: boolean;
  busy: boolean;
  sending: boolean;
  hintLoading: HintTier | null;
  onChange: (nextAnswer: string) => void;
  onSubmit: (e?: FormEvent) => void;
  onHint: (tier: HintTier) => void;
  onGiveUp?: () => void;
  placeholder?: string;
}

const HINT_BUTTONS: ReadonlyArray<{ tier: HintTier; label: string }> = [
  { tier: "outline", label: "Outline Hint" },
  { tier: "intuition", label: "Hint: Intuition" },
  { tier: "key_api", label: "Hint: Key Concepts" },
];

export function BaguAnswerComposer({
  answer,
  turnKey,
  isPaused,
  busy,
  sending,
  hintLoading,
  onChange,
  onSubmit,
  onHint,
  onGiveUp,
  placeholder,
}: BaguAnswerComposerProps) {
  const { locale, t } = useLocale();
  const [composerMode, setComposerMode] = useState<BaguComposerMode>(() =>
    parseBulletSchema(answer) ? "schema" : "freeform",
  );
  const [slots, setSlots] = useState<BulletSchemaSlots>(
    () => parseBulletSchema(answer) ?? EMPTY_BULLET_SCHEMA,
  );
  const [activeSlot, setActiveSlot] = useState<BulletSchemaSlotKey>("conclusion");

  // 90s Golden Window pacing timer (per turn, pause-aware)
  const [turnElapsed, setTurnElapsed] = useState(0);
  const [showCountUp, setShowCountUp] = useState(false);

  const answerRef = useRef(answer);
  const slotsRef = useRef(slots);
  const modeRef = useRef(composerMode);
  const activeSlotRef = useRef(activeSlot);
  const onChangeRef = useRef(onChange);

  answerRef.current = answer;
  slotsRef.current = slots;
  modeRef.current = composerMode;
  activeSlotRef.current = activeSlot;
  onChangeRef.current = onChange;

  const applyDictatedChunk = useCallback((chunk: string) => {
    if (!chunk.trim()) return;
    if (modeRef.current === "schema") {
      const targetKey = activeSlotRef.current;
      const nextSlots: BulletSchemaSlots = {
        ...slotsRef.current,
        [targetKey]: appendDictatedTranscript(slotsRef.current[targetKey], chunk),
      };
      slotsRef.current = nextSlots;
      const serialized = serializeBulletSchema(nextSlots);
      answerRef.current = serialized;
      setSlots(nextSlots);
      onChangeRef.current(serialized);
    } else {
      const nextAnswer = appendDictatedTranscript(answerRef.current, chunk);
      answerRef.current = nextAnswer;
      onChangeRef.current(nextAnswer);
    }
  }, []);

  const [submitAfterDictation, setSubmitAfterDictation] = useState(false);

  const voice = useVoiceDictation({
    disabled: isPaused || busy || sending,
    onFinalTranscript: applyDictatedChunk,
  });
  const speechCode = voice.speechLang === "zh-CN" ? "ZH" : "EN";
  const speechAction = locale === "zh"
    ? (speechCode === "ZH" ? "中文听写，切换到英语" : "英语听写，切换到中文")
    : (speechCode === "ZH" ? "Chinese dictation. Switch to English." : "English dictation. Switch to Chinese.");
  const speechLabel = `${speechCode} · ${speechAction}`;

  useEffect(() => {
    if (!submitAfterDictation || voice.isListening) return;
    setSubmitAfterDictation(false);
    if (answerRef.current.trim()) {
      onSubmit();
    }
  }, [submitAfterDictation, voice.isListening, onSubmit]);

  const requestSubmit = (e?: FormEvent) => {
    e?.preventDefault();
    if (voice.isListening) {
      voice.stopDictation({ onSuccess: () => setSubmitAfterDictation(true) });
      return;
    }
    if (voice.interimText) return;
    onSubmit(e);
  };

  // Reset per-turn 90s pacing timer on each new examiner prompt / submitted turn
  useEffect(() => {
    setTurnElapsed(0);
  }, [turnKey]);

  useEffect(() => {
    if (isPaused || busy || sending) return;
    const interval = setInterval(() => setTurnElapsed((s) => s + 1), 1000);
    return () => clearInterval(interval);
  }, [isPaused, busy, sending]);

  // Keep schema slots synchronized when draft is cleared (e.g. after submit)
  // or hydrated asynchronously from a checkpoint reload.
  useEffect(() => {
    if (!answer.trim()) {
      setSlots(EMPTY_BULLET_SCHEMA);
      return;
    }
    const parsed = parseBulletSchema(answer);
    if (parsed) {
      setSlots(parsed);
    }
  }, [answer]);

  const handleModeSwitch = (nextMode: BaguComposerMode) => {
    if (nextMode === composerMode) return;
    if (nextMode === "schema") {
      const converted = convertFreeformToBulletSchema(answer);
      setSlots(converted);
      const serialized = serializeBulletSchema(converted);
      if (serialized !== answer.trim()) {
        onChange(serialized);
      }
      setActiveSlot("conclusion");
    } else {
      const serialized = serializeBulletSchema(slots);
      if (serialized) onChange(serialized);
    }
    setComposerMode(nextMode);
  };

  const handleSlotChange = (key: BulletSchemaSlotKey, value: string) => {
    const nextSlots: BulletSchemaSlots = { ...slots, [key]: value };
    setSlots(nextSlots);
    onChange(serializeBulletSchema(nextSlots));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!e.nativeEvent.isComposing && (e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      requestSubmit();
    }
  };

  const pacing = computeTurnPacing(turnElapsed, GOLDEN_WINDOW_SECONDS);
  const filledCount = countFilledSchemaSlots(slots);
  const pacingTone =
    pacing.phase === "overtime"
      ? "border-fail/40 bg-fail/10 text-fail"
      : pacing.phase === "wrap_up"
        ? "border-warn/40 bg-warn/10 text-warn"
        : "border-accent-cyan/35 bg-accent-cyan/10 text-accent-cyan";
  const barTone =
    pacing.phase === "overtime"
      ? "bg-fail"
      : pacing.phase === "wrap_up"
        ? "bg-warn"
        : "bg-accent-cyan";

  return (
    <form
      inert={busy}
      onSubmit={requestSubmit}
      className="rounded-xl border border-border-subtle bg-surface p-4 space-y-3"
    >
      {/* Top Composer Bar: Mode Toggle + 90s Golden Window + Voice Dictation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex rounded-md border border-border-subtle bg-canvas p-0.5"
          role="group"
          aria-label="Answer input mode"
        >
          <button
            type="button"
            disabled={isPaused}
            onClick={() => handleModeSwitch("freeform")}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50 ${
              composerMode === "freeform"
                ? "bg-accent/20 text-accent-hover"
                : "text-fg-muted hover:text-fg-primary"
            }`}
          >
            <AlignLeft className="h-3 w-3" />
            Freeform
          </button>
          <button
            type="button"
            disabled={isPaused}
            onClick={() => handleModeSwitch("schema")}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50 ${
              composerMode === "schema"
                ? "bg-accent-cyan/20 text-accent-cyan"
                : "text-fg-muted hover:text-fg-primary"
            }`}
          >
            <ListChecks className="h-3 w-3" />
            Bullet Schema
            {composerMode === "schema" ? (
              <span className="font-mono text-xs opacity-80">{filledCount}/3</span>
            ) : null}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 90s Golden Window Pacing Pill */}
          <button
            type="button"
            onClick={() => setShowCountUp((v) => !v)}
            title="Click to toggle countdown / count-up view. Resets on each new turn and pauses automatically."
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-xs transition-colors ${pacingTone}`}
          >
            <Clock className="h-3 w-3" />
            <span>{showCountUp ? pacing.countUpText : pacing.countdownText}</span>
            <span className="hidden sm:inline text-xs uppercase tracking-wide opacity-85">
              · {pacing.statusLabel}
            </span>
          </button>

          {/* Language Toggle + Push-to-Talk */}
          <div className="inline-flex items-center rounded-md border border-border-subtle bg-canvas p-0.5">
            <button
              type="button"
              disabled={isPaused || voice.speechSupported === false || voice.isListening}
              onClick={voice.toggleLanguage}
              title={speechLabel}
              aria-label={speechLabel}
              className="rounded px-1.5 py-0.5 font-mono text-xs text-fg-muted hover:text-fg-primary disabled:opacity-40"
            >
              {speechCode}
            </button>
            <button
              type="button"
              disabled={isPaused || voice.speechSupported === false}
              aria-pressed={voice.isListening}
              {...voice.buttonHandlers}
              title={
                voice.speechSupported === false
                  ? "Web Speech API not supported in this browser"
                  : "Hold to speak or tap to toggle local voice dictation"
              }
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                voice.isListening
                  ? "bg-fail/20 text-fail"
                  : "text-fg-secondary hover:bg-hover hover:text-fg-primary"
              }`}
            >
              {voice.isListening ? (
                <Mic className="h-3 w-3 animate-pulse" />
              ) : voice.speechSupported === false ? (
                <MicOff className="h-3 w-3" />
              ) : (
                <Mic className="h-3 w-3" />
              )}
              <span>{voice.isListening ? "Listening…" : "Hold to Speak"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Pacing Progress Bar */}
      <div className="h-1 w-full overflow-hidden rounded-full bg-canvas" aria-hidden="true">
        <div
          className={`h-full transition-all duration-500 ${barTone}`}
          style={{ width: `${pacing.progressPct}%` }}
        />
      </div>

      {/* Active Input Surface */}
      {composerMode === "freeform" ? (
        <textarea
          rows={4}
          value={answer}
          disabled={isPaused}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            placeholder ??
            "Write your explanation in plain text or switch to Bullet Schema / Voice. Reference answers stay withheld until grilling finishes (2–4 probes)."
          }
          className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2.5 text-sm text-fg-primary placeholder:text-fg-muted focus:border-accent-focus focus:outline-none disabled:opacity-50"
        />
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-fg-muted">
            <span>
              Outline skeleton mode — short phrases &amp; formulas welcome. Serializes cleanly to Markdown on submit.
            </span>
            <span className="font-mono text-xs text-accent-cyan">
              Mic target: {BULLET_SCHEMA_SLOTS.find((s) => s.key === activeSlot)?.badge}
            </span>
          </div>
          {BULLET_SCHEMA_SLOTS.map((slot) => {
            const isActive = activeSlot === slot.key;
            return (
              <label
                key={slot.key}
                className={`block rounded-lg border px-3 py-2 transition-colors ${
                  isActive
                    ? "border-accent-cyan/50 bg-canvas"
                    : "border-border-subtle bg-canvas/70"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                  <span className="text-xs font-medium text-fg-primary">
                    <span className="mr-1 font-mono text-accent-cyan">{slot.badge}</span>
                    {slot.label}
                  </span>
                  {locale === "zh" ? (
                    <span className="text-xs text-fg-muted">{slot.zhLabel}</span>
                  ) : null}
                </div>
                <textarea
                  rows={slot.key === "mechanism" ? 3 : 2}
                  value={slots[slot.key]}
                  disabled={isPaused}
                  onFocus={() => setActiveSlot(slot.key)}
                  onChange={(e) => handleSlotChange(slot.key, e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={slot.placeholder}
                  className="w-full resize-y bg-transparent text-sm text-fg-primary placeholder:text-fg-muted focus:outline-none disabled:opacity-50"
                />
              </label>
            );
          })}
        </div>
      )}

      {/* Voice Live Transcript & Local-First Notice */}
      {voice.isListening && voice.interimText ? (
        <div className="rounded-md border border-fail/30 bg-fail/5 px-2.5 py-1.5 text-xs text-fg-secondary">
          <span className="font-mono text-xs uppercase tracking-wider text-fail mr-2">
            Live
          </span>
          {voice.interimText}
        </div>
      ) : null}

      {voice.voiceMessage ? (
        <div
          className={`rounded-md border px-2.5 py-1.5 text-xs ${
            voice.voiceStatus === "error"
              ? "border-warn/35 bg-warn/10 text-warn"
              : "border-border-subtle bg-canvas/70 text-fg-muted"
          }`}
        >
          {voice.voiceMessage}
        </div>
      ) : null}

      <div className="flex items-start gap-1.5 text-xs text-fg-muted">
        <ShieldCheck className="h-3 w-3 mt-0.5 shrink-0 text-pass/80" />
        <span>{LOCAL_FIRST_VOICE_NOTICE}</span>
      </div>

      {/* Footer Actions: Hints, Reveal, Submit */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <Lightbulb className="h-3.5 w-3.5 text-warn" />
          {HINT_BUTTONS.map(({ tier, label }) => (
            <button
              key={tier}
              type="button"
              disabled={hintLoading !== null || isPaused}
              onClick={() => onHint(tier)}
              className="rounded border border-border-subtle bg-elevated px-2 py-1 text-xs text-fg-secondary hover:text-warn disabled:opacity-50"
            >
              {label}
            </button>
          ))}
          {onGiveUp && (
            <button
              type="button"
              disabled={isPaused}
              onClick={onGiveUp}
              className="inline-flex items-center gap-1 rounded border border-border-subtle bg-elevated px-2 py-1 text-xs text-fg-muted hover:text-warn"
            >
              <Flag className="h-3 w-3" />
              {t("arena.endChecklist")}
            </button>
          )}
        </div>
        <button
          type="submit"
          disabled={sending || isPaused || (!answer.trim() && !voice.isListening) || (!voice.isListening && Boolean(voice.interimText))}
          className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-1.5 text-xs font-semibold text-white hover:bg-accent-bg-hover disabled:opacity-50"
        >
          {sending || submitAfterDictation ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          {voice.isListening ? "Finish & Submit" : submitAfterDictation ? "Finalizing…" : "Submit Answer"}
        </button>
      </div>
    </form>
  );
}
