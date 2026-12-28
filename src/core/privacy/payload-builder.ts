import type { LlmRole, PrivacyPolicy } from "../contracts/common";
import type { PayloadPreview, RedactionFinding } from "../contracts/llm";
import { isLoopbackHost, resolveEffectivePrivacyPolicy } from "./policy";
import {
  mergeFindings,
  redactText,
  type RedactionOptions,
} from "./redaction";

export interface PayloadSection {
  name: string;
  content: string;
  /**
   * "core" sections represent the current prompt, rubric, selected code/answer,
   * and current-attempt test results. Permitted in cloud_minimal, cloud_full, local_only.
   *
   * "history" sections represent approved history summaries, prior messages,
   * confirmed gap summaries, or extra diagnostics. EXCLUDED in cloud_minimal!
   */
  tier: "core" | "history";
}

export interface PayloadBuildInput {
  role: LlmRole;
  workspacePolicy: PrivacyPolicy;
  sessionPolicy?: PrivacyPolicy | null;
  sourcePolicy?: PrivacyPolicy | null;
  destination: string;
  isLocalEndpoint: boolean;
  systemPrompt: string;
  sections: PayloadSection[];
  tokenBudget?: number;
  sourceRestricted?: boolean;
  redactionOptions?: RedactionOptions;
}

export interface PayloadBuildResult {
  preview: PayloadPreview;
  systemPrompt: string;
  userPrompt: string;
  redactions: RedactionFinding[];
}

export const DEFAULT_TOKEN_BUDGET = 6000;
const CHARS_PER_TOKEN = 4;

export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

function truncateToCharBudget(text: string, maxChars: number): string {
  if (maxChars <= 0) return "";
  if (text.length <= maxChars) return text;
  const marker = "\n...[truncated to fit token budget]";
  if (maxChars <= marker.length) {
    return text.slice(0, maxChars);
  }
  return `${text.slice(0, maxChars - marker.length)}${marker}`;
}

function makeBlockedPreview(params: {
  role: LlmRole;
  policyApplied: PrivacyPolicy;
  destination: string;
  excludedSections: string[];
  redactions: RedactionFinding[];
  blockReason: string;
}): PayloadBuildResult {
  return {
    preview: {
      role: params.role,
      policyApplied: params.policyApplied,
      destination: params.destination,
      includedSections: [],
      excludedSections: params.excludedSections,
      redactions: params.redactions,
      estimatedTokens: 0,
      sanitizedPayload: "",
      blocked: true,
      blockReason: params.blockReason,
    },
    systemPrompt: "",
    userPrompt: "",
    redactions: params.redactions,
  };
}

/**
 * Builds a policy-compliant, redacted outbound payload and its user-inspectable
 * PayloadPreview. Enforces:
 * 1. Policy lattice: min(workspace, session, source).
 * 2. local_only blocks any non-loopback destination.
 * 3. cloud_minimal includes ONLY "core" sections and strictly excludes "history".
 * 4. cloud_full includes "core" + budgeted "history" within tokenBudget.
 * 5. Fail-closed redaction: blocks dispatch on restricted sources, unredacted
 *    markers, or redaction filter exceptions.
 */
export function buildOutboundPayload(
  input: PayloadBuildInput,
): PayloadBuildResult {
  const policyApplied = resolveEffectivePrivacyPolicy(
    input.workspacePolicy,
    input.sessionPolicy,
    input.sourcePolicy,
  );
  const allSectionNames = input.sections.map((s) => s.name);
  const tokenBudget = input.tokenBudget ?? DEFAULT_TOKEN_BUDGET;
  const maxChars = Math.max(0, tokenBudget * CHARS_PER_TOKEN);

  if (input.sourceRestricted) {
    return makeBlockedPreview({
      role: input.role,
      policyApplied,
      destination: input.destination,
      excludedSections: allSectionNames,
      redactions: [],
      blockReason: "Source is marked restricted; outbound dispatch blocked.",
    });
  }

  // Enforce local_only strictly against non-loopback hosts
  const destinationIsLoopback =
    input.isLocalEndpoint &&
    (input.destination.startsWith("manual://") ||
      isLoopbackHost(input.destination));

  if (policyApplied === "local_only" && !destinationIsLoopback) {
    return makeBlockedPreview({
      role: input.role,
      policyApplied,
      destination: input.destination,
      excludedSections: allSectionNames,
      redactions: [],
      blockReason:
        "Privacy policy local_only blocks all non-loopback model endpoints.",
    });
  }

  // Always redact system prompt first (fail closed on error)
  const sysRedacted = redactText(input.systemPrompt, input.redactionOptions);
  if (!sysRedacted.ok) {
    return makeBlockedPreview({
      role: input.role,
      policyApplied,
      destination: input.destination,
      excludedSections: allSectionNames,
      redactions: sysRedacted.findings,
      blockReason: sysRedacted.error,
    });
  }

  const includedSections: string[] = [];
  const excludedSections: string[] = [];
  const renderedParts: string[] = [];
  const findingLists: RedactionFinding[][] = [sysRedacted.findings];

  let remainingChars = Math.max(0, maxChars - sysRedacted.text.length);
  const allowHistory =
    policyApplied === "cloud_full" || policyApplied === "local_only";

  // Pass 1: core sections (always eligible)
  for (const section of input.sections) {
    if (section.tier !== "core") continue;
    if (!section.content.trim()) {
      excludedSections.push(section.name);
      continue;
    }

    const redacted = redactText(section.content, input.redactionOptions);
    if (!redacted.ok) {
      return makeBlockedPreview({
        role: input.role,
        policyApplied,
        destination: input.destination,
        excludedSections: allSectionNames,
        redactions: mergeFindings(...findingLists, redacted.findings),
        blockReason: redacted.error,
      });
    }
    findingLists.push(redacted.findings);

    const block = `## ${section.name}\n${redacted.text}`;
    renderedParts.push(block);
    includedSections.push(section.name);
    remainingChars = Math.max(0, remainingChars - block.length - 2);
  }

  // Pass 2: history sections (EXCLUDED in cloud_minimal; budgeted otherwise)
  for (const section of input.sections) {
    if (section.tier !== "history") continue;

    if (!allowHistory) {
      excludedSections.push(section.name);
      continue;
    }

    if (!section.content.trim()) {
      excludedSections.push(section.name);
      continue;
    }

    const redacted = redactText(section.content, input.redactionOptions);
    if (!redacted.ok) {
      return makeBlockedPreview({
        role: input.role,
        policyApplied,
        destination: input.destination,
        excludedSections: allSectionNames,
        redactions: mergeFindings(...findingLists, redacted.findings),
        blockReason: redacted.error,
      });
    }
    findingLists.push(redacted.findings);

    const header = `## ${section.name}\n`;
    if (remainingChars <= header.length + 16) {
      excludedSections.push(`${section.name} (budget)`);
      continue;
    }

    const fitted = truncateToCharBudget(
      redacted.text,
      remainingChars - header.length,
    );
    const block = `${header}${fitted}`;
    renderedParts.push(block);
    includedSections.push(section.name);
    remainingChars = Math.max(0, remainingChars - block.length - 2);
  }

  const userPrompt = renderedParts.join("\n\n");
  const combinedPreview = `${sysRedacted.text}\n\n---\n\n${userPrompt}`.trim();
  const redactions = mergeFindings(...findingLists);

  return {
    preview: {
      role: input.role,
      policyApplied,
      destination: input.destination,
      includedSections,
      excludedSections,
      redactions,
      estimatedTokens: estimateTokens(combinedPreview),
      sanitizedPayload: combinedPreview,
      blocked: false,
      blockReason: null,
    },
    systemPrompt: sysRedacted.text,
    userPrompt,
    redactions,
  };
}
