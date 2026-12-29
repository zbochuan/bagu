// @see doc/subsystems/web-arenas.md

export interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly 0: { readonly transcript: string };
}

export interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: ArrayLike<SpeechRecognitionResultLike>;
}

export interface SpeechRecognitionErrorEventLike {
  readonly error: string;
  readonly message?: string;
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export interface SpeechSupportInfo {
  supported: boolean;
  ctor: SpeechRecognitionCtor | null;
  fallbackMessage: string | null;
}

export type VoiceDictationStatus =
  | "idle"
  | "listening"
  | "unsupported"
  | "error";

export interface VoiceErrorFeedback {
  status: VoiceDictationStatus;
  message: string | null;
}

export const LOCAL_FIRST_VOICE_NOTICE =
  "Local-first: uses browser SpeechRecognition only; bagu never uploads audio to third-party servers. Review dictated text before submitting.";

/**
 * Safely detects Web Speech API support without crashing during SSR or in
 * browsers that omit SpeechRecognition / webkitSpeechRecognition.
 */
export function detectSpeechRecognition(target?: unknown): SpeechSupportInfo {
  const scope =
    target !== undefined
      ? (target as Record<string, unknown> | null)
      : typeof window !== "undefined"
        ? (window as unknown as Record<string, unknown>)
        : null;

  if (!scope) {
    return {
      supported: false,
      ctor: null,
      fallbackMessage:
        "Voice dictation is unavailable in this environment. Use Bullet Schema or typing instead.",
    };
  }

  const candidate = scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
  if (typeof candidate === "function") {
    return {
      supported: true,
      ctor: candidate as SpeechRecognitionCtor,
      fallbackMessage: null,
    };
  }

  return {
    supported: false,
    ctor: null,
    fallbackMessage:
      "Browser does not support Web Speech API dictation — use Bullet Schema or type directly.",
  };
}

/**
 * Maps Web Speech API error codes into clear, actionable local-first UI states.
 */
export function resolveSpeechErrorState(errorCode: string): VoiceErrorFeedback {
  switch (errorCode) {
    case "not-allowed":
    case "service-not-allowed":
      return {
        status: "error",
        message: "Microphone permission denied. Enable mic access in browser settings or type instead.",
      };
    case "audio-capture":
      return {
        status: "error",
        message: "No microphone detected. Check your audio input device or switch to Bullet Schema.",
      };
    case "no-speech":
      return {
        status: "idle",
        message: "No speech detected — hold to speak again when ready.",
      };
    case "network":
      return {
        status: "error",
        message: "Browser speech service unreachable offline. bagu keeps your text local — continue typing.",
      };
    case "aborted":
      return {
        status: "idle",
        message: null,
      };
    default:
      return {
        status: "error",
        message: `Voice dictation stopped (${errorCode}). You can keep editing manually.`,
      };
  }
}

/**
 * Appends a dictated transcript chunk onto existing input text with clean spacing.
 */
export function appendDictatedTranscript(existing: string, dictated: string): string {
  const chunk = dictated.trim();
  if (!chunk) return existing;
  if (!existing.trim()) return chunk;
  const separator = /[\s\n]$/.test(existing) ? "" : " ";
  return `${existing}${separator}${chunk}`;
}

export function resolveDefaultSpeechLang(browserLang?: string): "zh-CN" | "en-US" {
  const raw =
    browserLang ??
    (typeof navigator !== "undefined" ? navigator.language : "en-US");
  return raw.toLowerCase().startsWith("zh") ? "zh-CN" : "en-US";
}
