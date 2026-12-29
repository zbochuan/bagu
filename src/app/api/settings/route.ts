import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppContainer } from "@/application";
import { resolveAssistantStatus } from "@/core/assistant-status";
import {
  AssistLevelSchema,
  PrivacyPolicySchema,
  ProviderConfigSchema,
  SessionModeSchema,
  StrictnessSchema,
} from "@/core/contracts";
import {
  deleteStoredApiKey,
  getProviderAuthMap,
  pruneProviderSecrets,
  setStoredApiKey,
} from "@/infrastructure/llm/api-key-store";
import {
  guardGet,
  guardMutating,
  handleApiError,
  parseJsonBody,
} from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

const UpdateSettingsBodySchema = z.object({
  privacyPolicy: PrivacyPolicySchema.optional(),
  defaultMode: SessionModeSchema.optional(),
  defaultStrictness: StrictnessSchema.optional(),
  defaultAssistLevel: AssistLevelSchema.optional(),
  retentionDays: z.number().int().positive().max(3650).optional(),
  activeProviderId: z.string().min(1).nullable().optional(),
  providers: z.array(ProviderConfigSchema).optional(),
  providerApiKeys: z.record(z.string().min(1), z.string().max(512).nullable()).optional(),
  vimEnabled: z.boolean().optional(),
});

function withStatus<T extends { activeProviderId: string | null; providers: z.infer<typeof ProviderConfigSchema>[]; privacyPolicy: z.infer<typeof PrivacyPolicySchema> }>(
  settings: T,
) {
  return {
    ...settings,
    providerAuth: getProviderAuthMap(settings.providers),
    assistantStatus: resolveAssistantStatus(settings),
  };
}

export async function GET(request: Request) {
  const denied = guardGet(request);
  if (denied) return denied;

  try {
    const { app } = await getAppContainer();
    const settings = await app.getSettings();
    return NextResponse.json(withStatus(settings));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  const denied = guardMutating(request);
  if (denied) return denied;

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return parsed.response;

  try {
    const { providerApiKeys, ...settingsPatch } = UpdateSettingsBodySchema.parse(parsed.data);
    const { app } = await getAppContainer();
    const updated = await app.updateSettings(settingsPatch);
    if (providerApiKeys) {
      const byId = new Map(updated.providers.map((p) => [p.providerId, p]));
      for (const [providerId, rawKey] of Object.entries(providerApiKeys)) {
        const provider = byId.get(providerId);
        if (!provider || rawKey === null || rawKey.trim() === "") {
          deleteStoredApiKey(providerId);
        } else {
          setStoredApiKey(providerId, provider.baseUrl, rawKey);
        }
      }
    }
    pruneProviderSecrets(updated.providers);
    return NextResponse.json(withStatus(updated));
  } catch (err) {
    return handleApiError(err);
  }
}
