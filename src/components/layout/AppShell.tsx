"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { PracticeNavigation } from "@/components/lib/practice-navigation";
import { usePathname, useRouter } from "next/navigation";
import { BookOpen, History, Languages, LayoutDashboard, Settings, AudioLines } from "lucide-react";
import { Options } from "@/components/ui/Options";
import type { PrivacyPolicy } from "@/core/contracts";
import type { AssistantStatus, SettingsApiResponse } from "@/core/assistant-status";
import type { RestoreResult } from "@/components/settings/BackupPanel";
import { apiGet } from "@/components/lib/api-client";
import { LocaleProvider, useLocale, type TranslationKey } from "@/components/lib/i18n";
import { AssistantStatusBadge, PrivacyBadge } from "@/components/ui/Badges";

export const DEFAULT_OFFLINE_STATUS: AssistantStatus = {
  mode: "offline",
  activeProviderId: null,
  providerName: null,
  kind: null,
  model: null,
  privacyPolicy: "local_only",
  reason: "No model configured. Using offline hints and manual debrief.",
};

interface PrivacyContextValue {
  privacyPolicy: PrivacyPolicy;
  setPrivacyPolicy: (policy: PrivacyPolicy) => void;
  assistantStatus: AssistantStatus;
  setAssistantStatus: (status: AssistantStatus) => void;
  refreshPrivacyPolicy: () => Promise<void>;
}

const PrivacyContext = createContext<PrivacyContextValue>({
  privacyPolicy: "local_only",
  setPrivacyPolicy: () => {},
  assistantStatus: DEFAULT_OFFLINE_STATUS,
  setAssistantStatus: () => {},
  refreshPrivacyPolicy: async () => {},
});

export function usePrivacyPolicy() {
  return useContext(PrivacyContext);
}

type PendingRestore = Promise<RestoreResult> | null;
export const RestoreContext = createContext<[PendingRestore, (pending: PendingRestore) => void]>([null, () => {}]);
type PendingSave = Promise<void> | null;
export const SettingsSaveContext = createContext<[PendingSave, (pending: PendingSave) => void]>([null, () => {}]);

const NAV_ITEMS: ReadonlyArray<{
  href: string;
  labelKey: TranslationKey;
  icon: typeof LayoutDashboard;
  chord: string;
  matchPrefixes?: ReadonlyArray<string>;
}> = [
  { href: "/", labelKey: "nav.today", icon: LayoutDashboard, chord: "t" },
  {
    href: "/library",
    labelKey: "nav.library",
    icon: BookOpen,
    chord: "l",
    matchPrefixes: ["/library", "/coding", "/drills", "/bagu"],
  },
  {
    href: "/review",
    labelKey: "nav.review",
    icon: History,
    chord: "r",
    matchPrefixes: ["/review", "/history"],
  },
  { href: "/settings", labelKey: "nav.settings", icon: Settings, chord: "s" },
];

function AppShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const guard = useRef<(() => Promise<boolean>) | null>(null);
  const navigate = useCallback(async (href: string) => {
    if (!guard.current || await guard.current()) router.push(href);
  }, [router]);
  const beforeNavigation = (href: string) => (event: { preventDefault(): void }) => {
    if (!guard.current) return;
    event.preventDefault();
    void navigate(href);
  };
  const { toggleLocale, t } = useLocale();
  const [privacyPolicy, setPrivacyPolicy] = useState<PrivacyPolicy>("local_only");
  const [assistantStatus, setStatus] = useState<AssistantStatus>(DEFAULT_OFFLINE_STATUS);
  const statusVersion = useRef(0);
  const setAssistantStatus = useCallback((status: AssistantStatus) => {
    // A settings save or restore supersedes an older workspace status request.
    statusVersion.current++;
    setStatus(status);
  }, []);
  const gPressedRef = useRef<number | null>(null);

  const refreshPrivacyPolicy = useCallback(async () => {
    const version = ++statusVersion.current;
    try {
      const settings = await apiGet<Partial<SettingsApiResponse>>("/api/settings");
      if (version !== statusVersion.current) return;
      if (settings?.privacyPolicy) {
        setPrivacyPolicy(settings.privacyPolicy);
      }
      if (settings?.assistantStatus) {
        setStatus(settings.assistantStatus);
      }
    } catch {
      // Keep fail-safe default "local_only" & offline status
    }
  }, []);

  useEffect(() => {
    void refreshPrivacyPolicy();
  }, [refreshPrivacyPolicy]);

  // Keyboard-first navigation chords: g + (t|l|r|s)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        !target ||
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable ||
        target.closest(".cm-editor")
      ) {
        return;
      }
      if (document.querySelector("dialog[open]")) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const now = Date.now();
      const key = e.key.toLowerCase();
      if (gPressedRef.current && now - gPressedRef.current < 900) {
        const match = NAV_ITEMS.find((item) => item.chord === key);
        if (match) {
          e.preventDefault();
          gPressedRef.current = null;
          void navigate(match.href);
        } else {
          gPressedRef.current = null;
        }
        return;
      }
      if (key === "g") {
        gPressedRef.current = now;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate]);

  const isActive = (item: (typeof NAV_ITEMS)[number]) => {
    if (item.href === "/") return pathname === "/";
    const prefixes = item.matchPrefixes ?? [item.href];
    return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  };

  return (
    <PrivacyContext.Provider
      value={{
        privacyPolicy,
        setPrivacyPolicy,
        assistantStatus,
        setAssistantStatus,
        refreshPrivacyPolicy,
      }}
    >
      <div className={`workspace ${/^\/(coding|drills|bagu)\//.test(pathname) ? "arena" : ""}`}>
        <aside className="rail">
          <Link href="/" onNavigate={beforeNavigation("/")} className="wordmark" aria-label="bagu">
            <svg
              width="30"
              height="30"
              viewBox="0 0 30 30"
              fill="none"
              stroke="currentColor"
              strokeWidth="4"
              strokeLinecap="round"
            >
              <path d="M5 4v21M12 10v15M19 10a7.5 7.5 0 0 1 0 15" />
            </svg>
            <span>bagu</span>
          </Link>
          <nav>
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const label = t(item.labelKey);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onNavigate={beforeNavigation(item.href)}
                  aria-current={isActive(item) ? "page" : undefined}
                  aria-label={label}
                  title={label + " (g " + item.chord + ")"}
                >
                  <Icon size={18} />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
          <button
            className="locale-button"
            onClick={toggleLocale}
            title={t("locale.toggleTitle")}
            aria-label={t("locale.toggleTitle")}
          >
            <Languages size={17} />
            <span>{t("locale.toggle")}</span>
          </button>
          <Options
            label="Workspace status and shortcuts"
            trigger={
              <>
                <AudioLines size={17} />
                <span>Workspace</span>
                {assistantStatus.mode === "offline" && (
                  <i title={assistantStatus.reason ?? "Offline"} aria-label="Offline" />
                )}
              </>
            }
          >
            <Link href="/settings" onNavigate={beforeNavigation("/settings")}>
              <AssistantStatusBadge status={assistantStatus} />
            </Link>
            <Link href="/settings" onNavigate={beforeNavigation("/settings")}>
              <PrivacyBadge policy={privacyPolicy} compact />
            </Link>
            {NAV_ITEMS.map((item) => (
              <Link key={item.href} href={item.href} onNavigate={beforeNavigation(item.href)}>
                {t(item.labelKey)} <kbd>g {item.chord}</kbd>
              </Link>
            ))}
          </Options>
        </aside>
        <main className="min-w-0 flex flex-col"><PracticeNavigation.Provider value={guard}>{children}</PracticeNavigation.Provider></main>
      </div>
    </PrivacyContext.Provider>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const restore = useState<PendingRestore>(null);
  const save = useState<PendingSave>(null);
  return (
    <LocaleProvider>
      <RestoreContext.Provider value={restore}>
        <SettingsSaveContext.Provider value={save}>
          <AppShellInner>{children}</AppShellInner>
        </SettingsSaveContext.Provider>
      </RestoreContext.Provider>
    </LocaleProvider>
  );
}
