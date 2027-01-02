"use client";
// @see doc/subsystems/web-arenas.md

import { useCallback, useEffect, useRef, useState } from "react";
import {
  checkLocalSpeechAvailability,
  detectSpeechRecognition,
  resolveDefaultSpeechLang,
  resolveSpeechErrorState,
  type SpeechRecognitionLike,
  type VoiceDictationStatus,
} from "./speech-helpers";

export interface UseVoiceDictationOptions {
  disabled: boolean;
  onFinalTranscript: (text: string) => void;
}

interface DictationSession {
  recognition: SpeechRecognitionLike;
  stopping: boolean;
  onSuccess?: () => void;
}

export function useVoiceDictation({
  disabled,
  onFinalTranscript,
}: UseVoiceDictationOptions) {
  const [speechSupported, setSpeechSupported] = useState<boolean | null>(null);
  const [voiceStatus, setVoiceStatus] = useState<VoiceDictationStatus>("idle");
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);
  const [interimText, setInterimText] = useState("");
  const [speechLang, setSpeechLang] = useState<"zh-CN" | "en-US">("en-US");

  const activeRef = useRef<DictationSession | null>(null);
  const pointerDownAtRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const startedByDownRef = useRef(false);
  const startTokenRef = useRef(0);
  const onFinalRef = useRef(onFinalTranscript);
  onFinalRef.current = onFinalTranscript;

  useEffect(() => {
    const support = detectSpeechRecognition();
    const usable = support.supported && support.localSupported;
    setSpeechSupported(usable);
    setSpeechLang(resolveDefaultSpeechLang());
    if (!usable) {
      setVoiceStatus("unsupported");
      setVoiceMessage(support.fallbackMessage);
    }
  }, []);

  const stopDictation = useCallback(({ abort, onSuccess }: {
    abort?: boolean;
    onSuccess?: () => void;
  } = {}) => {
    startTokenRef.current += 1;
    const session = activeRef.current;
    if (!session || abort) {
      activeRef.current = null;
      setInterimText("");
      setVoiceStatus((prev) => (prev === "listening" ? "idle" : prev));
      if (!session) return;
    } else {
      if (onSuccess) session.onSuccess = onSuccess;
      if (session.stopping) return;
      session.stopping = true;
    }
    try {
      if (abort) session.recognition.abort();
      else session.recognition.stop();
    } catch {
      if (activeRef.current !== session) return;
      activeRef.current = null;
      setInterimText("");
      setVoiceStatus("error");
      setVoiceMessage("Could not finish dictation. Review your draft before submitting.");
    }
  }, []);

  useEffect(() => {
    if (disabled) stopDictation({ abort: true });
  }, [disabled, stopDictation]);

  useEffect(() => () => stopDictation({ abort: true }), [stopDictation]);

  const startDictation = useCallback(async () => {
    const support = detectSpeechRecognition();
    if (!support.supported || !support.localSupported || !support.ctor) {
      setSpeechSupported(false);
      setVoiceStatus("unsupported");
      setVoiceMessage(support.fallbackMessage);
      return;
    }

    stopDictation({ abort: true });
    const token = ++startTokenRef.current;
    const availability = await checkLocalSpeechAvailability(support.ctor, speechLang);
    if (token !== startTokenRef.current) return;

    if (availability !== "available") {
      setVoiceStatus(availability === "unsupported" ? "unsupported" : "error");
      setVoiceMessage(
        availability === "unsupported"
          ? support.fallbackMessage
          : `On-device speech pack for ${speechLang} is unavailable. bagu stays local-only — use Bullet Schema or typing instead.`,
      );
      return;
    }

    try {
      const recognition = new support.ctor();
      const session: DictationSession = { recognition, stopping: false };
      recognition.lang = speechLang;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.processLocally = true;
      recognition.onresult = (event) => {
        if (activeRef.current !== session) return;
        let interim = "";
        let finalized = "";
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result?.[0]?.transcript ?? "";
          if (result?.isFinal) finalized += text;
          else interim += text;
        }
        setInterimText(interim.trim());
        if (finalized.trim()) onFinalRef.current(finalized);
      };
      recognition.onerror = (event) => {
        if (activeRef.current !== session) return;
        // SpeechRecognition also fires end after an error. Retire this attempt
        // together with its pending submit before any late events arrive.
        activeRef.current = null;
        const feedback = resolveSpeechErrorState(event.error);
        setVoiceStatus(feedback.status);
        setVoiceMessage(feedback.message);
        setInterimText("");
      };
      recognition.onend = () => {
        if (activeRef.current !== session) return;
        activeRef.current = null;
        setInterimText("");
        setVoiceStatus((prev) => (prev === "listening" ? "idle" : prev));
        session.onSuccess?.();
      };
      activeRef.current = session;
      setVoiceStatus("listening");
      setVoiceMessage(null);
      setInterimText("");
      recognition.start();
    } catch {
      activeRef.current = null;
      setVoiceStatus("error");
      setVoiceMessage(
        "Could not start on-device microphone dictation. Continue typing or use Bullet Schema.",
      );
    }
  }, [speechLang, stopDictation]);

  const isListening = voiceStatus === "listening";

  const releaseCapture = (el: EventTarget & HTMLButtonElement) => {
    const pointerId = activePointerIdRef.current;
    activePointerIdRef.current = null;
    if (pointerId !== null) {
      try {
        if (el.hasPointerCapture?.(pointerId)) el.releasePointerCapture(pointerId);
      } catch {
        // ignore release errors on detached elements
      }
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || disabled || speechSupported === false) return;
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      activePointerIdRef.current = e.pointerId;
    } catch {
      activePointerIdRef.current = null;
    }
    pointerDownAtRef.current = Date.now();
    if (!isListening) {
      startedByDownRef.current = true;
      void startDictation();
    } else {
      startedByDownRef.current = false;
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    releaseCapture(e.currentTarget);
    if (pointerDownAtRef.current === null) return;
    const heldMs = Date.now() - pointerDownAtRef.current;
    pointerDownAtRef.current = null;
    if (heldMs >= 250 || !startedByDownRef.current) {
      stopDictation();
    }
  };

  const onPointerCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    releaseCapture(e.currentTarget);
    pointerDownAtRef.current = null;
    stopDictation();
  };

  const onLostPointerCapture = () => {
    activePointerIdRef.current = null;
    if (pointerDownAtRef.current !== null) {
      pointerDownAtRef.current = null;
      stopDictation();
    }
  };

  const onClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    // Handle keyboard Enter/Space activation cleanly
    if (e.detail !== 0 || disabled || speechSupported === false) return;
    if (isListening) stopDictation();
    else void startDictation();
  };

  const toggleLanguage = () =>
    setSpeechLang((l) => (l === "zh-CN" ? "en-US" : "zh-CN"));

  return {
    speechSupported,
    voiceStatus,
    voiceMessage,
    interimText,
    speechLang,
    isListening,
    stopDictation,
    toggleLanguage,
    buttonHandlers: {
      onPointerDown,
      onPointerUp,
      onPointerCancel,
      onLostPointerCapture,
      onClick,
    },
  };
}
