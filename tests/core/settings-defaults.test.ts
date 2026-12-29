import { describe, expect, it } from "vitest";
import { AppSettingsRecordSchema } from "@/core/contracts";
import { resolveLaunchAssistLevel } from "@/components/coding/editor-preferences";
import { createDefaultSettings } from "@/infrastructure/db/repositories/settings-repository";
import { createInitializedDb } from "@/infrastructure/db/client";
import { createRepositoryBundle } from "@/infrastructure/db/repositories";
import { appSettings } from "@/infrastructure/db/schema";

describe("settings defaults and launch assist resolution", () => {
  it("omits assistLevel while saved settings are loading unless the user picked one explicitly", () => {
    expect(
      resolveLaunchAssistLevel({
        useSavedAssistDefault: true,
        settingsLoaded: false,
        userPickedAssist: false,
        selectedAssist: "L2",
      }),
    ).toBeUndefined();

    expect(
      resolveLaunchAssistLevel({
        useSavedAssistDefault: true,
        settingsLoaded: false,
        userPickedAssist: true,
        selectedAssist: "L1",
      }),
    ).toBe("L1");

    expect(
      resolveLaunchAssistLevel({
        useSavedAssistDefault: true,
        settingsLoaded: true,
        userPickedAssist: false,
        selectedAssist: "L3",
      }),
    ).toBe("L3");

    expect(
      resolveLaunchAssistLevel({
        useSavedAssistDefault: false,
        settingsLoaded: false,
        userPickedAssist: false,
        selectedAssist: "L2",
      }),
    ).toBe("L2");
  });

  it("aligns vimEnabled default to false across schema, repository, and SQLite DDL while preserving explicit true", async () => {
    const nowIso = "2026-12-29T00:00:00.000Z";
    expect(AppSettingsRecordSchema.parse({ updatedAt: nowIso }).vimEnabled).toBe(false);
    expect(createDefaultSettings(nowIso).vimEnabled).toBe(false);

    const handle = await createInitializedDb(":memory:");
    try {
      const repos = createRepositoryBundle(handle.db);
      expect((await repos.settings.get()).vimEnabled).toBe(false);

      // Verify raw SQLite DDL column default when vim_enabled is omitted on INSERT
      await handle.db.insert(appSettings).values({
        id: "default",
        updatedAt: nowIso,
      });
      expect((await repos.settings.get()).vimEnabled).toBe(false);

      // Explicitly saved vimEnabled: true persists and reads back as true
      const current = await repos.settings.get();
      await repos.settings.save({ ...current, vimEnabled: true, updatedAt: nowIso });
      expect((await repos.settings.get()).vimEnabled).toBe(true);
    } finally {
      handle.close();
    }
  });
});
