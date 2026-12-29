import { eq } from "drizzle-orm";
import type {
  AppSettingsRecord,
  AssistLevel,
  PrivacyPolicy,
  ProviderConfig,
  SessionMode,
  Strictness,
  SyncMetaRecord,
} from "@/core/contracts";
import type { SettingsRepository, SyncMetaRepository } from "@/core/ports";
import { appSettings, syncMeta } from "../schema";
import { parseJson, type DbExecutor } from "./utils";

const DEFAULT_SETTINGS_ID = "default";

export function createDefaultSettings(nowIso = new Date().toISOString()): AppSettingsRecord {
  return {
    privacyPolicy: "local_only",
    defaultMode: "practice",
    defaultStrictness: "standard",
    defaultAssistLevel: "L2",
    retentionDays: 180,
    activeProviderId: null,
    providers: [],
    vimEnabled: false,
    updatedAt: nowIso,
  };
}

export class DrizzleSettingsRepository implements SettingsRepository {
  constructor(private readonly db: DbExecutor) {}

  async get(): Promise<AppSettingsRecord> {
    const rows = await this.db
      .select()
      .from(appSettings)
      .where(eq(appSettings.id, DEFAULT_SETTINGS_ID))
      .limit(1);
    const row = rows[0];
    if (!row) {
      return createDefaultSettings();
    }
    return {
      privacyPolicy: row.privacyPolicy as PrivacyPolicy,
      defaultMode: row.defaultMode as SessionMode,
      defaultStrictness: row.defaultStrictness as Strictness,
      defaultAssistLevel: row.defaultAssistLevel as AssistLevel,
      retentionDays: row.retentionDays,
      activeProviderId: row.activeProviderId ?? null,
      providers: parseJson<ProviderConfig[]>(row.providersJson, []),
      vimEnabled: Boolean(row.vimEnabled),
      updatedAt: row.updatedAt,
    };
  }

  async save(settings: AppSettingsRecord): Promise<void> {
    await this.db
      .insert(appSettings)
      .values({
        id: DEFAULT_SETTINGS_ID,
        privacyPolicy: settings.privacyPolicy,
        defaultMode: settings.defaultMode,
        defaultStrictness: settings.defaultStrictness,
        defaultAssistLevel: settings.defaultAssistLevel,
        retentionDays: settings.retentionDays,
        activeProviderId: settings.activeProviderId,
        providersJson: JSON.stringify(settings.providers),
        vimEnabled: settings.vimEnabled,
        updatedAt: settings.updatedAt,
      })
      .onConflictDoUpdate({
        target: appSettings.id,
        set: {
          privacyPolicy: settings.privacyPolicy,
          defaultMode: settings.defaultMode,
          defaultStrictness: settings.defaultStrictness,
          defaultAssistLevel: settings.defaultAssistLevel,
          retentionDays: settings.retentionDays,
          activeProviderId: settings.activeProviderId,
          providersJson: JSON.stringify(settings.providers),
          vimEnabled: settings.vimEnabled,
          updatedAt: settings.updatedAt,
        },
      });
  }
}

export class DrizzleSyncMetaRepository implements SyncMetaRepository {
  constructor(private readonly db: DbExecutor) {}

  async get(key: string): Promise<SyncMetaRecord | null> {
    const rows = await this.db
      .select()
      .from(syncMeta)
      .where(eq(syncMeta.key, key))
      .limit(1);
    const row = rows[0];
    if (!row) return null;
    return {
      key: row.key,
      value: row.value,
      updatedAt: row.updatedAt,
    };
  }

  async set(key: string, value: string, updatedAt: string): Promise<void> {
    await this.db
      .insert(syncMeta)
      .values({ key, value, updatedAt })
      .onConflictDoUpdate({
        target: syncMeta.key,
        set: { value, updatedAt },
      });
  }
}
