import { CodingArenaView } from "@/components/coding/CodingArenaView";

export default async function CodingSessionPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  return <CodingArenaView key={sessionId} sessionId={sessionId} variant="coding" />;
}
