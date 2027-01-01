import type { CardSnapshotPayload } from "../contracts/card";

/**
 * Only the published Python lessons use this two-section format. Preserve
 * complete instructions for user cards and older or targeted one-off prompts.
 */
export function independentCodingPrompt(payload: CardSnapshotPayload): string {
  const prompt = payload.prompt_markdown;
  if (payload.domain !== "python_basics" || !payload.card_id.startsWith("pycourse.")) {
    return prompt;
  }
  const lesson = prompt.search(/^## Syntax Quick Reference[ \t]*\r?$/m);
  const task = prompt.search(/^## Task[ \t]*\r?$/m);
  return lesson >= 0 && task > lesson ? prompt.slice(task) : prompt;
}
