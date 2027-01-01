"use client";

import { useState } from "react";
import { rememberOrigin } from "../lib/practice-origin";
import Link from "next/link";
import { Play } from "lucide-react";
import type { CardRecord, SessionMode } from "@/core/contracts";
import {
  cardTypeRoute,
  formatCardTypeLabel,
  formatShortDate,
  type CommandCenterData,
} from "@/components/lib/ui-types";
import { useLocale } from "@/components/lib/i18n";

export function StarterCardPanel({
  featured,
  active,
  busy,
  onStart,
}: {
  featured: CardRecord;
  active: CommandCenterData["activeSession"];
  busy: boolean;
  onStart: (mode: SessionMode) => void;
}) {
  const { locale, t } = useLocale();
  const zh = locale === "zh";
  const [mode, setMode] = useState<SessionMode>("practice");
  return (
    <section className="feature">
      <svg className="feature-art" aria-hidden="true" viewBox="0 0 190 160" fill="none">
        {[3, 2, 1, 0].map((layer) => (
          <g key={layer} transform={"translate(0 " + layer * 16 + ")"}>
            <path
              d="M15 56 95 12 175 56 95 100Z"
              stroke={layer ? "#756da8" : "#b9adff"}
              strokeWidth="1.5"
              fill={layer ? "#25243e" : "#423c71"}
            />
            <path d="M15 56v6l80 44 80-44v-6L95 100Z" stroke="#9186d7" fill="#302d54" />
          </g>
        ))}
        <path
          d="m82 46-23 6 10 13m38 1 23-6-10-13m-14-8L83 74"
          stroke="#e6e1ff"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <p>{active ? (zh ? "上次练习" : "Continue learning") : zh ? "推荐起点" : "Start here"}</p>
      <h2>{featured.title}</h2>
      <div className="text-fg-secondary text-[13px]">
        {featured.domain === "python_basics" ? "Python 2h Course" : formatCardTypeLabel(featured.type)}
        {active ? " · " + formatShortDate(active.session.updatedAt) : " · " + featured.timeBudgetMin + " min"}
      </div>
      {active ? (
        <Link onClick={()=>rememberOrigin(active.session.id,"/")} className="action bg-accent primary" href={cardTypeRoute(featured.type, active.session.id)}>
          <Play size={15} />
          {zh ? "继续练习" : "Continue"}
        </Link>
      ) : (
        <div className="mt-5 flex gap-3">
          <button className="action bg-accent primary" disabled={busy} onClick={() => onStart(mode)}>
            <Play size={15} />
            {t("cc.launchStarter")}
          </button>
          <select
            aria-label="Starter mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as SessionMode)}
          >
            <option value="practice">Practice</option>
            <option value="learning">Learning</option>
          </select>
        </div>
      )}
    </section>
  );
}
