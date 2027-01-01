"use client";
// @see doc/subsystems/web-arenas.md

import React, { useMemo, useState } from "react";
import { Loader2, Pin, Trash2 } from "lucide-react";
import type { PersonalTakeawayRecord } from "@/core/contracts";
import { apiDelete, apiPost } from "@/components/lib/api-client";
import { useLocale } from "@/components/lib/i18n";

export interface PersonalTakeawayInputProps {
  cardId: string;
  sessionId: string | null;
  skillIds: string[];
  preferredSkillId?: string | null;
  takeaways: PersonalTakeawayRecord[];
  onChanged?: () => void;
}

export function PersonalTakeawayInput({
  cardId,
  sessionId,
  skillIds,
  preferredSkillId = null,
  takeaways,
  onChanged,
}: PersonalTakeawayInputProps) {
  const zh = useLocale().locale === "zh";
  const uniqueSkills = useMemo(() => {
    const set = new Set<string>(skillIds);
    if (preferredSkillId) set.add(preferredSkillId);
    return [...set];
  }, [skillIds, preferredSkillId]);

  const [selectedSkillId, setSelectedSkillId] = useState<string>(
    preferredSkillId ?? uniqueSkills[0] ?? "",
  );
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    const trimmed = note.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    setError(null);
    try {
      await apiPost<{ takeaway: PersonalTakeawayRecord }>("/api/takeaways", {
        cardId,
        skillId: selectedSkillId || null,
        sessionId,
        note: trimmed,
      });
      setNote("");
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save takeaway");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (deletingId !== null) return;
    setDeletingId(id);
    setError(null);
    try {
      await apiDelete(`/api/takeaways?id=${encodeURIComponent(id)}`);
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete takeaway");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="@container rounded-lg border border-border-subtle bg-canvas/60 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Pin className="h-3.5 w-3.5 text-accent-cyan" />
          <h4 className="font-mono text-xs uppercase tracking-wider text-fg-muted">
            {zh ? "个人笔记（可选）" : "Personal Takeaway (Optional)"}
          </h4>
        </div>
        <span className="font-mono text-xs text-fg-muted">
          {note.length}/280
        </span>
      </div>

      <p className="text-xs text-fg-secondary">
        {zh ? "写下下次要提醒自己的一件事。" : "What would you remind yourself next time?"}
      </p>

      <div className="flex flex-wrap gap-2">
        <input
          type="text"
          aria-label={zh ? "个人笔记" : "Personal takeaway"}
          disabled={saving}
          maxLength={280}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void handleSave();
            }
          }}
          placeholder={zh ? "下次记得…" : "Next time, remember…"}
          className="basis-full @xl:flex-1 min-w-0 rounded border border-border-subtle bg-surface px-2.5 py-1.5 text-xs text-fg-primary placeholder:text-fg-muted focus:border-accent-focus focus:outline-none"
        />

        {uniqueSkills.length > 0 ? (
          <select
            aria-label={zh ? "关联技能" : "Associate takeaway with skill"}
            disabled={saving}
            value={selectedSkillId}
            onChange={(e) => setSelectedSkillId(e.target.value)}
            className="min-w-0 flex-1 @xl:max-w-[180px] rounded border border-border-subtle bg-surface px-2 py-1.5 font-mono text-xs text-accent-cyan focus:border-accent-focus focus:outline-none"
          >
            <option value="">{zh ? "整道题" : "Whole card"}</option>
            {uniqueSkills.map((sid) => (
              <option key={sid} value={sid}>
                {sid}
              </option>
            ))}
          </select>
        ) : null}

        <button
          type="button"
          disabled={saving || !note.trim()}
          onClick={() => void handleSave()}
          className="inline-flex items-center justify-center gap-1 rounded border border-accent/40 bg-accent/15 px-3 py-1.5 text-xs font-medium text-accent-hover hover:bg-accent/25 disabled:opacity-50 shrink-0"
        >
          {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
          {zh ? "保存" : "Save"}
        </button>
      </div>

      {error ? <p className="text-xs text-fail">{error}</p> : null}

      {takeaways.length > 0 ? (
        <ul className="space-y-1.5 pt-1 border-t border-border-subtle">
          {takeaways.map((t) => (
            <li
              key={t.id}
              className="flex items-start justify-between gap-2 rounded border border-border-subtle bg-surface/80 px-2.5 py-1.5 text-xs"
            >
              <div className="min-w-0 space-y-0.5 [overflow-wrap:anywhere]">
                <p className="text-fg-primary leading-snug break-words">{t.note}</p>
                {t.skillId ? (
                  <span className="inline-block font-mono text-xs text-accent-cyan">
                    {t.skillId}
                  </span>
                ) : (
                  <span className="inline-block font-mono text-xs text-fg-muted">
                    {t.cardId}
                  </span>
                )}
              </div>
              <button
                type="button"
                aria-label="Delete takeaway"
                disabled={deletingId === t.id}
                onClick={() => void handleDelete(t.id)}
                className="shrink-0 rounded p-1 text-fg-muted hover:text-fail disabled:opacity-50"
                title="Remove note"
              >
                {deletingId === t.id ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Trash2 className="h-3 w-3" />
                )}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
