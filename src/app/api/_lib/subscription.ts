import type { Subscription, Connection } from "@/core/subscriptions";
import { beginLogin, connection } from "@/infrastructure/llm/subscription-login";
import { guardGet, guardMutating } from "./http";

function reply(data: Connection) {
  return Response.json(data, { headers: { "Cache-Control": "no-store" } });
}

export function subscriptionRoute(kind: Subscription) {
  return {
    GET: async (request: Request) => guardGet(request) ?? reply(await connection(kind)),
    POST: async (request: Request) => guardMutating(request) ?? reply(await beginLogin(kind)),
  };
}
