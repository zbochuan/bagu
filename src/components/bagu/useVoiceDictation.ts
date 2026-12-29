"use client";
// @see doc/subsystems/web-arenas.md

import { useCallback, useEffect, useRef, useState } from "react";
import {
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

export function useVoiceDictation({
  disabled,
  onFinalTranscript,
}: UseVoiceDictationOptions) {
  const [speechSupported, setSpeechSupported] = useState<boolean | null>(null);
  const [voiceStatus, setVoiceStatus] = useState<VoiceDictationStatus>("idle");
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);
  const [interimText, setInterimText] = useState("");
  const [speechLang, setSpeechLang] = useState<"zh-CN" | "en-US">("en-US");

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const pointerDownAtRef = useRef<number | null>(null);
  const startedByDownRef = useRef(false);
  const onFinalRef = useRef(onFinalTranscript);
  onFinalRef.current = onFinalTranscript;

  useEffect(() => {
    const support = detectSpeechRecognition();
    setSpeechSupported(support.supported);
    setSpeechLang(resolveDefaultSpeechLang());
    if (!support.supported) {
      setVoiceStatus("unsupported");
      setVoiceMessage(support.fallbackMessage);
    }
  }, []);

  const stopDictation = useCallback((abort = false) => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    setInterimText("");
    if (!rec) return;
    try {
      if (abort) rec.abort();
      else rec.stop();
    } catch {
      // ignore already-stopped recognition errors
    }
  }, []);

  useEffect(() => {
    if (disabled) stopDictation(true);
  }, [disabled, stopDictation]);

  useEffect(() => () => stopDictation(true), [stopDictation]);

  const startDictation = useCallback(() => {
    const support = detectSpeechRecognition();
    if (!support.supported || !support.ctor) {
      setSpeechSupported(false);
      setVoiceStatus("unsupported");
      setVoiceMessage(support.fallbackMessage);
      return;
    }
    stopDictation(true);
    try {
      const recognition = new support.ctor();
      recognition.lang = speechLang;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.onresult = (event) => {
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
        const feedback = resolveSpeechErrorState(event.error);
        setVoiceStatus(feedback.status);
        setVoiceMessage(feedback.message);
        setInterimText("");
        recognitionRef.current = null;
      };
      recognition.onend = () => {
        recognitionRef.current = null;
        setInterimText("");
        setVoiceStatus((prev) => (prev === "listening" ? "idle" : prev));
      };
      recognitionRef.current = recognition;
      setVoiceStatus("listening");
      setVoiceMessage(null);
      setInterimText("");
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setVoiceStatus("error");
      setVoiceMessage(
        "Could not start microphone dictation. Continue typing or use Bullet Schema.",
      );
    }
  }, [speechLang, stopDictation]);

  const isListening = voiceStatus === "listening";

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || disabled || speechSupported === false) return;
    pointerDownAtRef.current = Date.now();
    if (!isListening) {
      startedByDownRef.current = true;
      startDictation();
    } else {
      startedByDownRef.current = false;
    }
  };

  const onPointerUp = () => {
    if (pointerDownAtRef.current === null) return;
    const heldMs = Date.now() - pointerDownAtRef.current;
    pointerDownAtRef.current = null;
    if (heldMs >= 250 || !startedByDownRef.current) {
      stopDictation();
    }
  };

  const onPointerCancel = () => {
    pointerDownAtRef.current = null;
    stopDictation();
  };

  const onPointerLeave = () => {
    if (
      pointerDownAtRef.current !== null &&
      Date.now() - pointerDownAtRef.current >= 250
    ) {
      pointerDownAtRef.current = null;
      stopDictation();
    }
  };

  const onClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    // Handle keyboard Enter/Space activation cleanly
    if (e.detail !== 0 || disabled || speechSupported === false) return;
    if (isListening) stopDictation();
    else startDictation();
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
      onPointerLeave,
      onClick,
    },
  };
}
