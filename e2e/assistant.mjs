#!/usr/bin/env node
// Synthetic, deliberately slow Claude Code replies. Never contact a provider in Playwright.
import { setTimeout as delay } from "node:timers/promises";
const args = process.argv.slice(2);
const emit = event => console.log(JSON.stringify(event));
if (args.join(" ") === "--restricted auth status --json") {
  emit({ loggedIn: true, authMethod: "claude.ai", apiProvider: "firstParty" });
} else if (args.includes("--print")) {
  let input = "";
  for await (const chunk of process.stdin) input += chunk;
  if (args.includes("--json-schema")) {
    await delay(500);
    emit({ type: "result", subtype: "success", structured_output: {
      assessments: [], interview_feedback: {
        correctness: "OK", independence: "OK", reasoning: "OK", expression: "OK",
      },
    } });
  } else {
    const question = input.includes("coding question directly");
    const first = question ? "Use two different indices." :
      input.includes("Requested hint tier") ? "Look for a complement." : "What about duplicates?";
    const rest = question ? " The values can be equal." : " Think about indices.";
    for (const text of [first, rest]) {
      emit({ type: "stream_event", event: {
        type: "content_block_delta", delta: { type: "text_delta", text },
      } });
      await delay(550);
    }
    emit({ type: "result", subtype: "success", result: first + rest });
  }
} else {
  process.exitCode = 1;
}
