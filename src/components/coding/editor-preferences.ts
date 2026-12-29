import type { AssistLevel } from "@/core/contracts";

export const EDITOR_ONBOARDING_STORAGE_KEY = "bagu.coding.editor_onboarding.v1";

export interface EditorOnboardingState {
  completed: true;
  vimEnabled: boolean;
  defaultAssistLevel: AssistLevel;
  completedAt: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const VALID_ASSIST_LEVELS = new Set<AssistLevel>(["L1", "L2", "L3"]);
const memoryFallback = new Map<string, string>();

const memoryStorageAdapter: StorageLike = {
  getItem: (key) => memoryFallback.get(key) ?? null,
  setItem: (key, value) => {
    memoryFallback.set(key, value);
  },
};

export function resetEditorPreferenceFallbackForTests(): void {
  memoryFallback.clear();
}

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  try {
    if (typeof window === "undefined") return null;
    const ls = window.localStorage;
    return ls ?? memoryStorageAdapter;
  } catch {
    return memoryStorageAdapter;
  }
}

export function readEditorOnboardingState(
  storage?: StorageLike | null,
): EditorOnboardingState | null {
  const target = resolveStorage(storage);
  if (!target) return null;
  try {
    const raw = target.getItem(EDITOR_ONBOARDING_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<EditorOnboardingState> | null;
    if (
      !parsed ||
      parsed.completed !== true ||
      typeof parsed.vimEnabled !== "boolean" ||
      typeof parsed.defaultAssistLevel !== "string" ||
      !VALID_ASSIST_LEVELS.has(parsed.defaultAssistLevel as AssistLevel)
    ) {
      return null;
    }
    return {
      completed: true,
      vimEnabled: parsed.vimEnabled,
      defaultAssistLevel: parsed.defaultAssistLevel as AssistLevel,
      completedAt:
        typeof parsed.completedAt === "string" ? parsed.completedAt : "",
    };
  } catch {
    return null;
  }
}

export function writeEditorOnboardingState(
  prefs: { vimEnabled: boolean; defaultAssistLevel: AssistLevel },
  storage?: StorageLike | null,
  nowIso: string = new Date().toISOString(),
): EditorOnboardingState {
  const state: EditorOnboardingState = {
    completed: true,
    vimEnabled: prefs.vimEnabled,
    defaultAssistLevel: prefs.defaultAssistLevel,
    completedAt: nowIso,
  };
  const target = resolveStorage(storage);
  if (target) {
    try {
      target.setItem(EDITOR_ONBOARDING_STORAGE_KEY, JSON.stringify(state));
    } catch {
      if (storage === undefined) {
        memoryStorageAdapter.setItem(
          EDITOR_ONBOARDING_STORAGE_KEY,
          JSON.stringify(state),
        );
      }
    }
  }
  return state;
}

export function shouldShowEditorOnboarding(
  state: EditorOnboardingState | null,
): boolean {
  return state === null;
}

/**
 * Prevent silently trapping first-time users in Vim Normal mode before they
 * complete the lightweight onboarding choice.
 */
export function resolveEffectiveVimEnabled(params: {
  onboardingState: EditorOnboardingState | null;
  onboardingHydrated: boolean;
  sessionVimEnabled: boolean;
}): boolean {
  if (!params.onboardingHydrated) {
    return false;
  }
  if (!params.onboardingState) {
    return false;
  }
  return params.sessionVimEnabled;
}

export const ALIGNMENT_STORAGE_PREFIX = "bagu.coding.alignment.v1:";

export interface PreCodingAlignment {
  shapeChain: string;
  timeComplexity: string;
  spaceComplexity: string;
  edgeCases: string;
}

export const EMPTY_ALIGNMENT: PreCodingAlignment = {
  shapeChain: "",
  timeComplexity: "",
  spaceComplexity: "",
  edgeCases: "",
};

export function readAlignment(
  sessionId: string,
  storage?: StorageLike | null,
): PreCodingAlignment {
  const target = resolveStorage(storage);
  if (!target) return EMPTY_ALIGNMENT;
  try {
    const raw = target.getItem(ALIGNMENT_STORAGE_PREFIX + sessionId);
    if (!raw) return EMPTY_ALIGNMENT;
    const parsed = JSON.parse(raw) as Partial<PreCodingAlignment>;
    return {
      shapeChain: typeof parsed.shapeChain === "string" ? parsed.shapeChain : "",
      timeComplexity:
        typeof parsed.timeComplexity === "string" ? parsed.timeComplexity : "",
      spaceComplexity:
        typeof parsed.spaceComplexity === "string" ? parsed.spaceComplexity : "",
      edgeCases: typeof parsed.edgeCases === "string" ? parsed.edgeCases : "",
    };
  } catch {
    return EMPTY_ALIGNMENT;
  }
}

export function writeAlignment(
  sessionId: string,
  alignment: PreCodingAlignment,
  storage?: StorageLike | null,
): void {
  const target = resolveStorage(storage);
  if (!target) return;
  try {
    target.setItem(
      ALIGNMENT_STORAGE_PREFIX + sessionId,
      JSON.stringify(alignment),
    );
  } catch {
    if (storage === undefined) {
      memoryStorageAdapter.setItem(
        ALIGNMENT_STORAGE_PREFIX + sessionId,
        JSON.stringify(alignment),
      );
    }
  }
}

export function hasAlignmentContent(alignment: PreCodingAlignment): boolean {
  return Boolean(
    alignment.shapeChain.trim() ||
      alignment.timeComplexity.trim() ||
      alignment.spaceComplexity.trim() ||
      alignment.edgeCases.trim(),
  );
}

/**
 * Omit `assistLevel` while `/api/settings` is still loading so the server uses
 * the persisted default instead of overriding it with a hardcoded fallback.
 */
export function resolveLaunchAssistLevel(params: {
  useSavedAssistDefault: boolean;
  settingsLoaded: boolean;
  userPickedAssist: boolean;
  selectedAssist: AssistLevel;
}): AssistLevel | undefined {
  if (params.useSavedAssistDefault && !params.settingsLoaded && !params.userPickedAssist) {
    return undefined;
  }
  return params.selectedAssist;
}
