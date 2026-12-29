// @see doc/subsystems/content-and-cards.md
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppContainer } from "@/application";
import {
  QuickIntakeCardInputSchema,
  parseExtractedCandidatesJson,
} from "@/core/content/intake";
import { cards as cardsTable } from "@/infrastructure/db/schema";
import { isLoopbackHost } from "@/core/privacy";
import { isSubscription } from "@/core/subscriptions";
import type { ProviderConfig } from "@/core/contracts";
import {
  deleteIntakeFileSafe,
  saveQuickIntakeCard,
  syncContentDirectory,
} from "@/infrastructure/content";
import { configuredClient } from "@/infrastructure/llm/configured-client";
import {
  guardGet,
  guardMutating,
  handleApiError,
  parseJsonBody,
} from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

const IntakePostSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("extract"),
      rawNotes: z
        .string()
        .trim()
        .min(10, "Paste at least 10 characters of interview notes.")
        .max(20_000, "Notes exceed the 20,000 character limit."),
    })
    .strict(),
  z
    .object({
      action: z.literal("save"),
      cards: z
        .array(QuickIntakeCardInputSchema)
        .min(1, "Provide at least one card to save.")
        .max(10, "Save at most 10 cards per request."),
    })
    .strict(),
]);

function resolveActiveProvider(settings: {
  activeProviderId: string | null;
  providers: ProviderConfig[];
  privacyPolicy: string;
}): {
  provider: ProviderConfig | undefined;
  aiAvailable: boolean;
  reason: string | null;
} {
  const provider = settings.activeProviderId
    ? settings.providers.find((p) => p.providerId === settings.activeProviderId)
    : settings.providers.find((p) => p.optedIn);

  if (!provider) {
    return {
      provider: undefined,
      aiAvailable: false,
      reason: "No active AI provider configured. Use offline 3-field intake or configure a provider in Settings.",
    };
  }
  if (!provider.optedIn) {
    return {
      provider,
      aiAvailable: false,
      reason: `Provider "${provider.displayName}" is not opted in. Enable it in Settings to extract notes with AI.`,
    };
  }
  const local = !isSubscription(provider.kind) && isLoopbackHost(provider.baseUrl);
  if (!local && settings.privacyPolicy === "local_only") {
    return {
      provider,
      aiAvailable: false,
      reason: "Privacy policy is set to On this device (local_only). Switch policy or use a local Ollama provider for AI extraction.",
    };
  }
  return { provider, aiAvailable: true, reason: null };
}

const EXTRACTION_SYSTEM_PROMPT = `You extract technical AI interview study cards ("bagu" theory cards) from raw interview notes.
Return ONLY a valid JSON object matching this shape (no extra prose):
{
  "cards": [
    {
      "question": "Concise interview question title (<= 120 chars)",
      "keyCriteria": ["Core scoring point 1", "Core scoring point 2", "Core scoring point 3"],
      "referenceNotes": "Short concise reference talking points (optional)",
      "domain": "transformers|inference|systems|training|rag|general",
      "difficulty": "easy|medium|hard",
      "timeBudgetMin": 15,
      "tags": ["tag1", "tag2"]
    }
  ]
}
Extract 1 to 6 high-signal distinct questions. Preserve the user's language (Chinese or English) for questions, criteria, and notes.`;

export async function GET(request: Request) {
  const denied = guardGet(request);
  if (denied) return denied;

  try {
    const { app } = await getAppContainer();
    const settings = await app.getSettings();
    const status = resolveActiveProvider(settings);
    return NextResponse.json({
      aiAvailable: status.aiAvailable,
      providerName: status.provider?.displayName ?? null,
      providerKind: status.provider?.kind ?? null,
      privacyPolicy: settings.privacyPolicy,
      reason: status.reason,
    });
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
    const body = IntakePostSchema.parse(parsed.data);
    const { app, dbHandle } = await getAppContainer();

    if (body.action === "extract") {
      const settings = await app.getSettings();
      const status = resolveActiveProvider(settings);
      if (!status.aiAvailable || !status.provider) {
        return NextResponse.json({
          ok: false,
          usedFallback: true,
          reason: status.reason ?? "AI provider unavailable.",
          candidates: [],
        });
      }

      const client = configuredClient(status.provider);
      const res = await client.send({
        role: "planner",
        effectivePolicy: settings.privacyPolicy,
        workspacePolicy: settings.privacyPolicy,
        jsonMode: true,
        temperature: 0.2,
        messages: [
          { role: "system", content: EXTRACTION_SYSTEM_PROMPT },
          { role: "user", content: body.rawNotes },
        ],
        signal: request.signal,
      });

      if (!res.ok) {
        return NextResponse.json({
          ok: false,
          usedFallback: true,
          reason: res.reason,
          candidates: [],
        });
      }

      const candidates = parseExtractedCandidatesJson(res.content);
      if (candidates.length === 0) {
        return NextResponse.json({
          ok: false,
          usedFallback: true,
          reason: "AI returned notes that could not be parsed into valid cards. Try editing or use the 3-field form.",
          candidates: [],
        });
      }

      return NextResponse.json({
        ok: true,
        usedFallback: false,
        providerName: status.provider.displayName,
        model: res.model,
        candidates,
      });
    }

    // action === "save"
    const existingSlugRows = await dbHandle.db
      .select({ slug: cardsTable.slug })
      .from(cardsTable);
    const reservedSlugs = new Set(existingSlugRows.map((r) => r.slug.toLowerCase()));

    const writtenPaths: string[] = [];
    const created: Array<{ cardId: string; slug: string; contentPath: string }> = [];
    let committed = false;

    try {
      for (const cardInput of body.cards) {
        const saved = saveQuickIntakeCard(cardInput, { reservedSlugs });
        if (!saved.ok) {
          const statusCode =
            saved.code === "CONFLICT" ? 409 : saved.code === "IO_ERROR" ? 500 : 400;
          return NextResponse.json(
            { error: saved.error, code: saved.code },
            { status: statusCode },
          );
        }
        reservedSlugs.add(saved.card.slug.toLowerCase());
        writtenPaths.push(saved.card.absolutePath);
        created.push({
          cardId: saved.card.cardId,
          slug: saved.card.slug,
          contentPath: saved.card.contentPath,
        });
      }

      const syncReport = await syncContentDirectory(dbHandle.db);
      if (!syncReport.ok) {
        return NextResponse.json(
          {
            error: "Card file validation or content sync failed.",
            code: "SYNC_FAILED",
            errors: syncReport.errors,
          },
          { status: 409 },
        );
      }

      committed = true;
      return NextResponse.json(
        { ok: true, created, syncReport },
        { status: 201 },
      );
    } finally {
      if (!committed) {
        for (const p of writtenPaths) deleteIntakeFileSafe(p);
      }
    }
  } catch (err) {
    return handleApiError(err);
  }
}
