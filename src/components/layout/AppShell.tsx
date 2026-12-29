"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  History,
  Languages,
  LayoutDashboard,
  Settings,
  Terminal,
} from "lucide-react";
import type { PrivacyPolicy } from "@/core/contracts";
import type { AssistantStatus, SettingsApiResponse } from "@/core/assistant-status";
import { apiGet } from "@/components/lib/api-client";
import { LocaleProvider, useLocale, type TranslationKey } from "@/components/lib/i18n";
import { AssistantStatusBadge, PrivacyBadge } from "@/components/ui/Badges";

const DEFAULT_OFFLINE_STATUS: AssistantStatus = {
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
  const { toggleLocale, t } = useLocale();
  const [privacyPolicy, setPrivacyPolicy] = useState<PrivacyPolicy>("local_only");
  const [assistantStatus, setAssistantStatus] = useState<AssistantStatus>(DEFAULT_OFFLINE_STATUS);
  const gPressedRef = useRef<number | null>(null);

  const refreshPrivacyPolicy = useCallback(async () => {
    try {
      const settings = await apiGet<Partial<SettingsApiResponse>>("/api/settings");
      if (settings?.privacyPolicy) {
        setPrivacyPolicy(settings.privacyPolicy);
      }
      if (settings?.assistantStatus) {
        setAssistantStatus(settings.assistantStatus);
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
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const now = Date.now();
      const key = e.key.toLowerCase();
      if (gPressedRef.current && now - gPressedRef.current < 900) {
        const match = NAV_ITEMS.find((item) => item.chord === key);
        if (match) {
          e.preventDefault();
          gPressedRef.current = null;
          router.push(match.href);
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
  }, [router]);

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
      <div className="flex min-h-screen flex-col bg-canvas text-fg-primary">
        <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center justify-between border-b border-border-subtle bg-surface/95 px-4 backdrop-blur">
          <div className="flex items-center gap-2 xl:gap-6 min-w-0">
            <Link
              href="/"
              className="flex items-center gap-2 font-mono text-sm font-semibold tracking-tight text-fg-primary hover:text-accent-hover transition-colors shrink-0"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-md border border-accent/40 bg-accent/15 text-accent-hover">
                <Terminal className="h-3.5 w-3.5" />
              </span>
              <span>bagu</span>
            </Link>

            <nav className="flex items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const { href, labelKey, icon: Icon, chord } = item;
                const active = isActive(item);
                const label = t(labelKey);
                return (
                  <Link
                    key={href}
                    href={href}
                    title={`${label} (g ${chord})`}
                    className={`flex items-center gap-1.5 rounded-md px-1 xl:px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? "bg-elevated text-fg-primary border border-border-strong"
                        : "text-fg-secondary border border-transparent hover:bg-hover/60 hover:text-fg-primary"
                    }`}
                  >
                    <Icon
                      className={`hidden xl:block h-3.5 w-3.5 shrink-0 ${
                        active ? "text-accent-hover" : "text-fg-muted"
                      }`}
                    />
                    <span className="hidden sm:inline">{label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0 pl-2">
            <span className="hidden xl:inline-flex items-center gap-1 text-xs text-fg-muted font-mono">
              <span className="kbd">g</span>
              <span>+</span>
              <span className="kbd">l</span>
              <span>{t("nav.shortcutHint")}</span>
            </span>
            <Link href="/settings" title="Configure assistant model & connection">
              <AssistantStatusBadge status={assistantStatus} />
            </Link>
            <button
              type="button"
              onClick={toggleLocale}
              title={t("locale.toggleTitle")}
              aria-label={t("locale.toggleTitle")}
              className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-elevated px-2 py-1 text-xs font-medium text-fg-secondary hover:border-border-strong hover:text-fg-primary transition-colors"
            >
              <Languages className="h-3 w-3 shrink-0" />
              <span>{t("locale.toggle")}</span>
            </button>
            <Link href="/settings" title="Configure privacy policy & models">
              <PrivacyBadge policy={privacyPolicy} compact />
            </Link>
          </div>
        </header>

        <main className="flex flex-1 flex-col min-h-0">{children}</main>
      </div>
    </PrivacyContext.Provider>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <LocaleProvider>
      <AppShellInner>{children}</AppShellInner>
    </LocaleProvider>
  );
}
