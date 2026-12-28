import { streamLines } from "@/core/stream-lines";

export async function readAssistantStream(body: ReadableStream<Uint8Array>, native: boolean,
  onText: (delta: string) => void) {
  let content = "";
  for await (const line of streamLines(body)) {
    if (!native && !line.startsWith("data:")) continue;
    const data = native ? line : line.slice(5).trim();
    if (data === "[DONE]") return content;
    if (!data) continue;
    const event = JSON.parse(data);
    if (event.error) break;
    const choice = event.choices?.[0];
    const text = native ? event.message?.content : choice?.delta?.content;
    if (typeof text === "string" && text) {
      content += text;
      onText(text);
    }
    if (native ? event.done : choice?.finish_reason === "stop") return content;
  }
  throw new Error("Incomplete assistant stream");
}
